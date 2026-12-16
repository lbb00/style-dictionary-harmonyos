import assert from 'node:assert/strict'
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, relative, resolve, sep } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import JSON5 from 'json5'
import {
  assertRequiredConstants,
  assertRequiredResources,
  getGeneratedFile,
} from '../examples/harmony-token-demo/style-dictionary.config.mjs'

test('demo generation rejects empty Style Dictionary output', () => {
  assert.throws(
    () => getGeneratedFile('dark', { destination: 'element/float.json', output: undefined }),
    /did not produce dark\/element\/float\.json/,
  )
})

test('demo validation rejects removal of a resource or constant used by the app', () => {
  const outputs = new Map([
    ['examples/harmony-token-demo/entry/src/main/resources/base/element/color.json', JSON.stringify({ color: [
      { name: 'color_surface' },
      { name: 'color_text' },
    ] })],
    ['examples/harmony-token-demo/entry/src/main/ets/generated/Tokens.ets', 'export const LABEL_TITLE: string = "title"\n'],
  ])
  assert.throws(
    () => assertRequiredResources(outputs, 'base', 'color', ['color_brand', 'color_surface', 'color_text']),
    /Missing base HarmonyOS color resources: color_brand/,
  )
  assert.throws(
    () => assertRequiredConstants(outputs, ['COLOR_BRAND', 'LABEL_TITLE']),
    /Missing ArkTS constants used by the demo: COLOR_BRAND/,
  )
})

test('demo project modelVersion matches between Hvigor and the project package', async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const example = resolve(root, 'examples/harmony-token-demo')
  const [hvigor, projectPackage] = await Promise.all([
    readFile(resolve(example, 'hvigor/hvigor-config.json5'), 'utf8').then(JSON5.parse),
    readFile(resolve(example, 'oh-package.json5'), 'utf8').then(JSON5.parse),
  ])

  assert.equal(typeof hvigor.modelVersion, 'string')
  assert.equal(projectPackage.modelVersion, hvigor.modelVersion)
})

test('demo CLI rejects a removed page token after regenerating all outputs', async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const fixtureRoot = await mkdtemp(resolve(tmpdir(), 'harmony-demo-verify-'))
  const example = resolve(root, 'examples/harmony-token-demo')
  const fixtureExample = resolve(fixtureRoot, 'examples/harmony-token-demo')
  try {
    await cp(example, fixtureExample, {
      recursive: true,
      filter: path => !relative(example, path).split(sep).some(part => part === '.hvigor' || part === 'build' || part === 'node_modules'),
    })
    await cp(resolve(root, 'index.js'), resolve(fixtureRoot, 'index.js'))
    await symlink(resolve(root, 'node_modules'), resolve(fixtureRoot, 'node_modules'), 'dir')

    const tokenPath = resolve(fixtureExample, 'tokens/base.json')
    const tokens = JSON.parse(await readFile(tokenPath, 'utf8'))
    delete tokens.color.brand
    await writeFile(tokenPath, `${JSON.stringify(tokens, null, 2)}\n`)

    const generate = spawnSync(process.execPath, ['examples/harmony-token-demo/scripts/generate.mjs'], {
      cwd: fixtureRoot,
      encoding: 'utf8',
    })
    assert.equal(generate.status, 0, generate.stderr)

    const verify = spawnSync(process.execPath, ['examples/harmony-token-demo/scripts/verify-generated.mjs'], {
      cwd: fixtureRoot,
      encoding: 'utf8',
    })
    assert.equal(verify.status, 1, verify.stderr)
    assert.match(verify.stderr, /Missing base HarmonyOS color resources: color_brand/)
    assert.doesNotMatch(verify.stderr, /生成结果与仓库文件不一致/)
  } finally {
    await rm(fixtureRoot, { recursive: true, force: true })
  }
})

test('demo CLI validates modelVersion and accepts JSON5 project configuration', async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const fixtureRoot = await mkdtemp(resolve(tmpdir(), 'harmony-demo-config-'))
  const example = resolve(root, 'examples/harmony-token-demo')
  const fixtureExample = resolve(fixtureRoot, 'examples/harmony-token-demo')
  try {
    await cp(example, fixtureExample, {
      recursive: true,
      filter: path => !relative(example, path).split(sep).some(part => part === '.hvigor' || part === 'build' || part === 'node_modules'),
    })
    await cp(resolve(root, 'index.js'), resolve(fixtureRoot, 'index.js'))
    await symlink(resolve(root, 'node_modules'), resolve(fixtureRoot, 'node_modules'), 'dir')

    const packagePath = resolve(fixtureExample, 'oh-package.json5')
    const hvigorPath = resolve(fixtureExample, 'hvigor/hvigor-config.json5')
    const packageSource = await readFile(packagePath, 'utf8')
    const hvigorSource = await readFile(hvigorPath, 'utf8')
    const verify = () => spawnSync(process.execPath, ['examples/harmony-token-demo/scripts/verify-generated.mjs'], {
      cwd: fixtureRoot,
      encoding: 'utf8',
    })

    await writeFile(packagePath, packageSource.replace(/\s*"modelVersion": "[^"]+",\n/, '\n'))
    const missing = verify()
    assert.equal(missing.status, 1, missing.stderr)
    assert.match(missing.stderr, /modelVersion/)

    await writeFile(packagePath, packageSource.replace('"modelVersion": "6.0.0"', '"modelVersion": "6.1.0"'))
    const inconsistent = verify()
    assert.equal(inconsistent.status, 1, inconsistent.stderr)
    assert.match(inconsistent.stderr, /modelVersion/)

    const packageJson5 = `// Project-level JSON5 configuration\n${packageSource.replace(/\n}\s*$/, ',\n}')}`
    const hvigorJson5 = `// Hvigor JSON5 configuration\n${hvigorSource.replace(/"nodeOptions": \{\}\n}/, '"nodeOptions": {},\n}')}`
    assert.match(packageJson5, /"dependencies": \{\},\n}\s*$/)
    assert.match(hvigorJson5, /"nodeOptions": \{\},\n}\s*$/)
    await writeFile(packagePath, packageJson5)
    await writeFile(hvigorPath, hvigorJson5)
    const validJson5 = verify()
    assert.equal(validJson5.status, 0, validJson5.stderr)
  } finally {
    await rm(fixtureRoot, { recursive: true, force: true })
  }
})

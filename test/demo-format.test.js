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
  findMismatchedColorConstants,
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

async function createDemoFixture(prefix) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const fixtureRoot = await mkdtemp(resolve(tmpdir(), prefix))
  const example = resolve(root, 'examples/harmony-token-demo')
  const fixtureExample = resolve(fixtureRoot, 'examples/harmony-token-demo')
  try {
    await cp(example, fixtureExample, {
      recursive: true,
      filter: path => !relative(example, path).split(sep).some(part => part === '.hvigor' || part === 'build' || part === 'node_modules'),
    })
    await cp(resolve(root, 'index.js'), resolve(fixtureRoot, 'index.js'))
    await writeFile(resolve(fixtureRoot, 'package.json'), '{\n  "type": "module"\n}\n')
    await symlink(resolve(root, 'node_modules'), resolve(fixtureRoot, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
    return { fixtureRoot, fixtureExample }
  } catch (error) {
    await rm(fixtureRoot, { recursive: true, force: true })
    throw error
  }
}

test('demo CLI rejects a removed page token after regenerating all outputs', async () => {
  const { fixtureRoot, fixtureExample } = await createDemoFixture('harmony-demo-verify-')
  try {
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
  const { fixtureRoot, fixtureExample } = await createDemoFixture('harmony-demo-config-')
  try {
    const packagePath = resolve(fixtureExample, 'oh-package.json5')
    const hvigorPath = resolve(fixtureExample, 'hvigor/hvigor-config.json5')
    const projectPackage = JSON5.parse(await readFile(packagePath, 'utf8'))
    const hvigorConfig = JSON5.parse(await readFile(hvigorPath, 'utf8'))
    const verify = () => spawnSync(process.execPath, ['examples/harmony-token-demo/scripts/verify-generated.mjs'], {
      cwd: fixtureRoot,
      encoding: 'utf8',
    })

    const missingPackage = { ...projectPackage }
    delete missingPackage.modelVersion
    await writeFile(packagePath, `${JSON.stringify(missingPackage, null, 2)}\n`)
    const missing = verify()
    assert.equal(missing.status, 1, missing.stderr)
    assert.match(missing.stderr, /modelVersion/)

    const mismatchedVersion = `${hvigorConfig.modelVersion}-other`
    await writeFile(packagePath, `${JSON.stringify({ ...projectPackage, modelVersion: mismatchedVersion }, null, 2)}\n`)
    const inconsistent = verify()
    assert.equal(inconsistent.status, 1, inconsistent.stderr)
    assert.match(inconsistent.stderr, /modelVersion/)

    await writeFile(packagePath, `// Project-level JSON5 configuration\n{\n  name: "harmony-token-demo",\n  modelVersion: "${hvigorConfig.modelVersion}",\n}\n`)
    await writeFile(hvigorPath, `// Hvigor JSON5 configuration\n{\n  modelVersion: "${hvigorConfig.modelVersion}",\n  dependencies: {},\n}\n`)
    const validJson5 = verify()
    assert.equal(validJson5.status, 0, validJson5.stderr)
  } finally {
    await rm(fixtureRoot, { recursive: true, force: true })
  }
})

test('demo CLI verifies color tokens outside the color.* prefix and detects mismatches', async () => {
  const { fixtureRoot, fixtureExample } = await createDemoFixture('harmony-demo-semantic-color-')
  try {
    const tokenPath = resolve(fixtureExample, 'tokens/base.json')
    const tokens = JSON.parse(await readFile(tokenPath, 'utf8'))
    tokens.semantic = { accent: { $type: 'color', $value: '#123456' } }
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
    assert.equal(verify.status, 0, verify.stderr)

    const colorJson = await readFile(resolve(fixtureExample, 'entry/src/main/resources/base/element/color.json'), 'utf8')
    const matchedOutputs = new Map([
      ['examples/harmony-token-demo/entry/src/main/resources/base/element/color.json', colorJson],
      ['examples/harmony-token-demo/entry/src/main/ets/generated/Tokens.ets', await readFile(resolve(fixtureExample, 'entry/src/main/ets/generated/Tokens.ets'), 'utf8')],
    ])
    assert.deepEqual(findMismatchedColorConstants(matchedOutputs), [])

    const mismatchedOutputs = new Map([
      ['examples/harmony-token-demo/entry/src/main/resources/base/element/color.json', JSON.stringify({
        color: [{ name: 'semantic_accent', value: '#ff123456' }],
      })],
      ['examples/harmony-token-demo/entry/src/main/ets/generated/Tokens.ets', 'export const SEMANTIC_ACCENT: string = "#123456"\n'],
    ])
    assert.deepEqual(findMismatchedColorConstants(mismatchedOutputs), ['SEMANTIC_ACCENT'])
  } finally {
    await rm(fixtureRoot, { recursive: true, force: true })
  }
})

test('demo CLI leaves existing generated files untouched when a later theme fails to format', async () => {
  const { fixtureRoot, fixtureExample } = await createDemoFixture('harmony-demo-atomic-')
  try {
    const generatedPaths = [
      'entry/src/main/resources/base/element/color.json',
      'entry/src/main/resources/base/element/float.json',
      'entry/src/main/resources/base/element/string.json',
      'entry/src/main/ets/generated/Tokens.ets',
      'entry/src/main/resources/dark/element/color.json',
      'entry/src/main/resources/dark/element/float.json',
      'entry/src/main/resources/dark/element/string.json',
    ]
    const before = await Promise.all(generatedPaths.map(path => readFile(resolve(fixtureExample, path), 'utf8')))

    const basePath = resolve(fixtureExample, 'tokens/base.json')
    const baseTokens = JSON.parse(await readFile(basePath, 'utf8'))
    baseTokens.color.brand.$value = '#112233'
    await writeFile(basePath, `${JSON.stringify(baseTokens, null, 2)}\n`)

    const darkPath = resolve(fixtureExample, 'tokens/dark.json')
    const darkTokens = JSON.parse(await readFile(darkPath, 'utf8'))
    darkTokens.space.page.$value = { value: 24, unit: 'rem' }
    await writeFile(darkPath, `${JSON.stringify(darkTokens, null, 2)}\n`)

    const generate = spawnSync(process.execPath, ['examples/harmony-token-demo/scripts/generate.mjs'], {
      cwd: fixtureRoot,
      encoding: 'utf8',
    })
    assert.equal(generate.status, 1, generate.stderr)
    assert.match(generate.stderr, /Invalid dimension for space_page: 24rem/)

    const after = await Promise.all(generatedPaths.map(path => readFile(resolve(fixtureExample, path), 'utf8')))
    assert.deepEqual(after, before)
  } finally {
    await rm(fixtureRoot, { recursive: true, force: true })
  }
})

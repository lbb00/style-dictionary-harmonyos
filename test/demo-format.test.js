import assert from 'node:assert/strict'
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, relative, resolve, sep } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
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

test('demo CLI rejects a removed page token after regenerating all outputs', async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const fixtureRoot = await mkdtemp(resolve(tmpdir(), 'harmony-demo-verify-'))
  const example = resolve(root, 'examples/harmony-token-demo')
  const fixtureExample = resolve(fixtureRoot, 'examples/harmony-token-demo')
  try {
    await cp(example, fixtureExample, {
      recursive: true,
      filter: path => !relative(example, path).split(sep).some(part => part === '.hvigor' || part === 'node_modules'),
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

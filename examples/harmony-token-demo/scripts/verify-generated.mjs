import { readFile, readdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import JSON5 from 'json5'
import { assertRequiredConstants, assertRequiredResources, formatTheme } from '../style-dictionary.config.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
let failed = false
const expected = new Map()
const [hvigorConfig, projectPackage] = await Promise.all([
  readFile(resolve(root, 'examples/harmony-token-demo/hvigor/hvigor-config.json5'), 'utf8').then(JSON5.parse),
  readFile(resolve(root, 'examples/harmony-token-demo/oh-package.json5'), 'utf8').then(JSON5.parse),
])
if (typeof hvigorConfig.modelVersion !== 'string' || projectPackage.modelVersion !== hvigorConfig.modelVersion) {
  failed = true
  process.stderr.write('工程配置中的 modelVersion 缺失或不一致：请检查 hvigor/hvigor-config.json5 和 oh-package.json5。\n')
}
for (const theme of ['base', 'dark']) {
  for (const file of await formatTheme(theme)) {
    expected.set(file.path, file.output)
    const path = resolve(root, file.path)
    let actual
    try {
      actual = await readFile(path, 'utf8')
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    if (actual !== file.output) {
      failed = true
      process.stderr.write(`生成结果与仓库文件不一致：${file.path}\n请运行 pnpm demo:generate 并检查变更。\n`)
    } else {
      process.stdout.write(`一致 ${file.path}\n`)
    }
  }
}
for (const theme of ['base', 'dark']) {
  assertRequiredResources(expected, theme, 'color', ['color_brand', 'color_surface', 'color_text'])
  assertRequiredResources(expected, theme, 'float', ['space_card', 'space_page'])
  assertRequiredResources(expected, theme, 'string', [
    'label_title',
    'label_description',
    'label_module_description',
    'label_ability_description',
    'label_ability_label',
  ])
}
assertRequiredConstants(expected, ['COLOR_BRAND', 'LABEL_TITLE'])
for (const directory of [
  'entry/src/main/resources/base/element',
  'entry/src/main/resources/dark/element',
  'entry/src/main/ets/generated',
]) {
  const path = resolve(root, 'examples/harmony-token-demo', directory)
  const actual = await readdir(path, { withFileTypes: true })
  const expectedNames = new Set([...expected.keys()]
    .filter(file => file.startsWith(`examples/harmony-token-demo/${directory}/`))
    .map(file => file.slice(`examples/harmony-token-demo/${directory}/`.length)))
  for (const entry of actual) {
    if (!entry.isFile() || !expectedNames.has(entry.name)) {
      failed = true
      process.stderr.write(`存在未由生成脚本维护的文件：${directory}/${entry.name}\n`)
    }
  }
  for (const name of expectedNames) {
    if (!actual.some(entry => entry.isFile() && entry.name === name)) {
      failed = true
      process.stderr.write(`缺少生成文件：${directory}/${name}\n`)
    }
  }
}
if (failed) process.exitCode = 1

const resourceColors = JSON.parse(expected.get('examples/harmony-token-demo/entry/src/main/resources/base/element/color.json')).color
const arkts = expected.get('examples/harmony-token-demo/entry/src/main/ets/generated/Tokens.ets')
const constants = new Map([...arkts.matchAll(/export const (COLOR_[A-Z0-9_]+): string = "([^"]+)"/g)]
  .map(([, name, value]) => [name, value]))
for (const color of resourceColors) {
  const constantName = `COLOR_${color.name.slice('color_'.length).toUpperCase()}`
  if (constants.get(constantName) !== color.value) {
    failed = true
    process.stderr.write(`ArkTS 常量和鸿蒙颜色资源不一致：${constantName}\n`)
  }
}
if (failed) process.exitCode = 1

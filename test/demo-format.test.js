import assert from 'node:assert/strict'
import { test } from 'node:test'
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

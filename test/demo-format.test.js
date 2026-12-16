import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getGeneratedFile } from '../examples/harmony-token-demo/style-dictionary.config.mjs'

test('demo generation rejects empty Style Dictionary output', () => {
  assert.throws(
    () => getGeneratedFile('dark', { destination: 'element/float.json', output: undefined }),
    /did not produce dark\/element\/float\.json/,
  )
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import StyleDictionary from 'style-dictionary'
import { outputReferencesFilter, outputReferencesTransformed } from 'style-dictionary/utils'
import { arktsFormat } from '../index.js'

test('formats transformed tokens through Style Dictionary', async () => {
  const sd = new StyleDictionary({
    tokens: { color: { primary: { $type: 'color', $value: '#123456' } }, size: { small: { $type: 'number', $value: 4 } }, label: { $type: 'string', $value: "it's\nready" } },
    hooks: { formats: { arkts: arktsFormat } },
    platforms: { harmony: { transforms: ['name/constant'], files: [{ destination: 'Tokens.ets', format: 'arkts' }] } },
  })
  const [file] = await sd.formatPlatform('harmony')
  assert.match(file.output, /export const COLOR_PRIMARY: string = "#123456"/)
  assert.match(file.output, /export const SIZE_SMALL: number = 4/)
  assert.match(file.output, /export const LABEL: string = "it's\\nready"/)
})

test('rejects values or names that cannot be emitted safely', async () => {
  const dictionary = { allTokens: [{ name: 'BAD-NAME', $value: 1 }] }
  assert.throws(() => arktsFormat({ dictionary }), /identifier/)
  assert.throws(() => arktsFormat({ dictionary: { allTokens: [{ name: 'GOOD', $value: { x: 1 } }] } }), /Unsupported/)
})

test('emits HarmonyOS color and float resources from DTCG tokens', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  const sd = new StyleDictionary({
    tokens: { color: { accent: { $type: 'color', $value: '#11223380' } }, size: { gap: { $type: 'dimension', $value: { value: 8, unit: 'px' } } } },
    hooks: { formats: { harmony: harmonyResourceFormat } },
    platforms: { harmony: {
      transforms: ['name/snake', 'color/hex8'],
      files: [
        { destination: 'color.json', format: 'harmony', filter: { $type: 'color' }, options: { resourceType: 'color' } },
        { destination: 'float.json', format: 'harmony', filter: { $type: 'dimension' }, options: { resourceType: 'float', dimensionUnit: 'vp' } },
      ],
    } },
  })
  const files = await sd.formatPlatform('harmony')
  assert.deepEqual(JSON.parse(files[0].output), { color: [{ name: 'color_accent', value: '#80112233' }] })
  assert.deepEqual(JSON.parse(files[1].output), { float: [{ name: 'size_gap', value: '8vp' }] })
})

test('rejects ambiguous dimensions and resource names', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'size-gap', $value: '12px' }] }, options: { resourceType: 'float' } }), /resource name/i)
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'size_gap', $value: '1rem' }] }, options: { resourceType: 'float' } }), /dimension/i)
})

test('preserves transformed aliases, strings and independent theme files', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  const filesFor = async (hex) => {
    const sd = new StyleDictionary({
      log: { verbosity: 'silent' },
      tokens: { color: { base: { $type: 'color', $value: hex }, alias: { $type: 'color', $value: '{color.base}' } }, text: { title: { $type: 'string', $value: 'Hello "world"' } } },
      hooks: { formats: { harmony: harmonyResourceFormat } },
      platforms: { harmony: { transforms: ['name/snake', 'color/hex8'], files: [
        { destination: 'color.json', format: 'harmony', filter: { $type: 'color' }, options: { resourceType: 'color' } },
        { destination: 'string.json', format: 'harmony', filter: { $type: 'string' }, options: { resourceType: 'string' } },
      ] } },
    })
    return sd.formatPlatform('harmony')
  }
  const base = await filesFor('#123456')
  const dark = await filesFor('#abcdef')
  assert.deepEqual(JSON.parse(base[0].output).color.map((x) => x.value), ['#ff123456', '#ff123456'])
  assert.deepEqual(JSON.parse(dark[0].output).color.map((x) => x.value), ['#ffabcdef', '#ffabcdef'])
  assert.equal(JSON.parse(base[1].output).string[0].value, 'Hello "world"')
})

test('checks duplicate names, invalid colors and missing resource type', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  const token = { name: 'color_primary', $value: '#12345678' }
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [token, token] }, options: { resourceType: 'color' } }), /Duplicate/)
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ ...token, $value: 'oklch(1 0 0)' }] }, options: { resourceType: 'color' } }), /Invalid color/)
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [] }, options: {} }), /resourceType/)
})

test('formats supported scalar and array element resources', async () => {
  const { harmonyResourceFormat: format } = await import('../index.js')
  const render = (resourceType, value) => JSON.parse(format({ dictionary: { allTokens: [{ name: 'test', value }] }, options: { resourceType } }))[resourceType][0].value
  assert.equal(render('boolean', true), true)
  assert.equal(render('integer', -2147483648), -2147483648)
  assert.deepEqual(render('intarray', [1, -2]), [1, -2])
  assert.deepEqual(render('strarray', ['one', 'two']), [{ value: 'one' }, { value: 'two' }])
  assert.deepEqual(render('plural', { one: '%d item', other: '%d items' }), [{ quantity: 'one', value: '%d item' }, { quantity: 'other', value: '%d items' }])
})

test('rejects out-of-range numbers, malformed arrays and plural data', async () => {
  const { harmonyResourceFormat: format } = await import('../index.js')
  const render = (resourceType, value) => format({ dictionary: { allTokens: [{ name: 'test', value }] }, options: { resourceType } })
  assert.throws(() => render('integer', 2147483648), /integer/i)
  assert.throws(() => render('intarray', [0, 1.5]), /integer/i)
  assert.throws(() => render('strarray', ['one', 2]), /string/i)
  assert.throws(() => render('plural', { one: 'one' }), /other/i)
  assert.throws(() => render('boolean', 'true'), /boolean/i)
})

test('formats Style Dictionary legacy tokens after transforms', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  const sd = new StyleDictionary({ log: { verbosity: 'silent' }, tokens: { color: { primary: { type: 'color', value: '#12345680' } } }, hooks: { formats: { harmony: harmonyResourceFormat } }, platforms: { harmony: { transforms: ['name/snake', 'color/hex8'], files: [{ destination: 'colors.json', format: 'harmony', options: { resourceType: 'color' } }] } } })
  const [file] = await sd.formatPlatform('harmony')
  assert.equal(JSON.parse(file.output).color[0].value, '#80123456')
})

test('validates dimensions and rejects unsupported reference output', async () => {
  const { harmonyResourceFormat: format } = await import('../index.js')
  const render = (value, options = {}) => format({ dictionary: { allTokens: [{ name: 'gap', value }] }, options: { resourceType: 'float', ...options } })
  assert.equal(JSON.parse(render('12.5fp')).float[0].value, '12.5fp')
  assert.equal(JSON.parse(render({ value: 7, unit: 'px' })).float[0].value, '7px')
  assert.throws(() => render('1e100vp'), /dimension/i)
  assert.throws(() => render('2vp', { dimensionUnit: 'rem' }), /dimensionUnit/)
  assert.throws(() => render('2vp', { outputReferences: true }), /outputReferences/)
})

test('supports Style Dictionary outputReferences predicates that resolve to false', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  const usesDtcgValues = []
  const sd = new StyleDictionary({
    log: { verbosity: 'silent' },
    tokens: { text: { base: { $type: 'string', $value: 'resolved value' }, alias: { $type: 'string', $value: '{text.base}' } } },
    hooks: { formats: { harmony: harmonyResourceFormat } },
    platforms: { harmony: { transforms: ['name/snake'], files: [{ destination: 'strings.json', format: 'harmony', options: { resourceType: 'string', outputReferences: (_token, options) => { usesDtcgValues.push(options.usesDtcg); return false } } }] } },
  })
  const [file] = await sd.formatPlatform('harmony')
  assert.deepEqual(JSON.parse(file.output), { string: [{ name: 'text_base', value: 'resolved value' }, { name: 'text_alias', value: 'resolved value' }] })
  assert.deepEqual(usesDtcgValues, [true])
})

test('rejects Style Dictionary outputReferences predicates that preserve references', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  for (const outputReferences of [true, () => true]) {
    const sd = new StyleDictionary({
      log: { verbosity: 'silent' },
      tokens: { text: { base: { $type: 'string', $value: 'resolved value' }, alias: { $type: 'string', $value: '{text.base}' } } },
      hooks: { formats: { harmony: harmonyResourceFormat } },
      platforms: { harmony: { transforms: ['name/snake'], files: [{ destination: 'strings.json', format: 'harmony', options: { resourceType: 'string', outputReferences } }] } },
    })
    await assert.rejects(sd.formatPlatform('harmony'), /outputReferences is not supported/)
  }
})

test('rejects empty HarmonyOS resource arrays', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  for (const resourceType of ['intarray', 'strarray']) {
    assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'empty', value: [] }] }, options: { resourceType } }), /empty|invalid/i)
  }
})

test('rejects sparse HarmonyOS resource arrays', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  const arrays = [Array(1), [, 1], [1, , 2], [, 'one'], ['one', , 'two']]
  for (const resourceType of ['intarray', 'strarray']) {
    for (const value of arrays) {
      assert.throws(
        () => harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'sparse', value }] }, options: { resourceType } }),
        /invalid (integer|string) array/i,
      )
    }
  }
})

test('rejects strings that HarmonyOS parses as resource references', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  const cases = [
    ['string', '$string:no_such_resource'],
    ['string', '$ohos:string:system_name'],
    ['string', '$integer:missing'],
    ['string', '$$string:foo'],
    ['strarray', ['$string:no_such_resource']],
    ['strarray', ['$ohos:string:system_name']],
    ['strarray', ['$integer:missing']],
    ['strarray', ['$$string:foo']],
    ['plural', { other: '$string:no_such_resource' }],
    ['plural', { other: '$ohos:string:system_name' }],
    ['plural', { other: '$integer:missing' }],
    ['plural', { other: '$foo:bar' }],
  ]
  for (const [resourceType, value] of cases) {
    assert.throws(
      () => harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'literal', value }] }, options: { resourceType } }),
      /cannot be emitted as literal text/i,
    )
  }
  assert.equal(JSON.parse(harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'literal', value: '$hello' }] }, options: { resourceType: 'string' } })).string[0].value, '$hello')
  assert.deepEqual(JSON.parse(harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'literal', value: ['$hello'] }] }, options: { resourceType: 'strarray' } })).strarray[0].value, [{ value: '$hello' }])
  assert.deepEqual(JSON.parse(harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'literal', value: { other: '$hello' } }] }, options: { resourceType: 'plural' } })).plural[0].value, [{ quantity: 'other', value: '$hello' }])
  assert.deepEqual(JSON.parse(harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'literal', value: { other: '$$string:foo' } }] }, options: { resourceType: 'plural' } })).plural[0].value, [{ quantity: 'other', value: '$$string:foo' }])
})

test('enforces HarmonyOS string and record byte limits', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  const name = 'boundary' // 6 + 8 = 14 bytes overhead -> max payload 65521 bytes
  assert.doesNotThrow(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name, value: 'a'.repeat(65521) }] }, options: { resourceType: 'string' } }))
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name, value: 'a'.repeat(65522) }] }, options: { resourceType: 'string' } }), /65535 bytes/i)

  const multibyteBoundary = '你'.repeat(21840) // 65520 bytes; 6 + 8 + 65520 = 65534 <= 65535
  assert.doesNotThrow(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name, value: multibyteBoundary }] }, options: { resourceType: 'string' } }))
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name, value: `${multibyteBoundary}你` }] }, options: { resourceType: 'string' } }), /65535 bytes/i)

  // plural: 6 + 8 ('boundary') + 6 + 5 ('other') = 25 bytes overhead -> max text 65510 bytes
  assert.doesNotThrow(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name, value: { other: 'a'.repeat(65510) } }] }, options: { resourceType: 'plural' } }))
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name, value: { other: 'a'.repeat(65511) } }] }, options: { resourceType: 'plural' } }), /65535 bytes/i)

  // intarray: 6 + 8 ('boundary') + sum(String(n).length + 3) <= 65535 -> max 4680 items of -2147483648 (14 bytes each)
  assert.doesNotThrow(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name, value: Array(4680).fill(-2147483648) }] }, options: { resourceType: 'intarray' } }))
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name, value: Array(4681).fill(-2147483648) }] }, options: { resourceType: 'intarray' } }), /65535 bytes/i)
})

test('enforces the serialized HarmonyOS string-array record size limit', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  const name = 'array_limit' // 6 + 11 = 17 bytes overhead -> max payload 65518 bytes
  const render = (value) => harmonyResourceFormat({ dictionary: { allTokens: [{ name, value }] }, options: { resourceType: 'strarray' } })
  assert.doesNotThrow(() => render(['a'.repeat(65515)]))
  assert.throws(() => render(['a'.repeat(65516)]), /string array.*65535 bytes/i)
  assert.doesNotThrow(() => render(['a'.repeat(32756), 'a'.repeat(32756)]))
  assert.throws(() => render(['a'.repeat(32757), 'a'.repeat(32756)]), /string array.*65535 bytes/i)
  assert.doesNotThrow(() => render(['你'.repeat(21836), '', '']))
  assert.throws(() => render(['你'.repeat(21837), '', '']), /string array.*65535 bytes/i)
})

test('allows platform outputReferences helpers when tokens contain no references', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  for (const outputReferences of [true, outputReferencesFilter, outputReferencesTransformed]) {
    const sd = new StyleDictionary({
      log: { verbosity: 'silent' },
      tokens: {
        text: { plain: { $type: 'string', $value: 'plain' } },
        num: { count: { $type: 'number', $value: 3 } },
      },
      hooks: { formats: { harmony: harmonyResourceFormat, arkts: arktsFormat } },
      platforms: {
        harmony: {
          transforms: ['name/snake'],
          files: [{ destination: 'strings.json', format: 'harmony', filter: { $type: 'string' }, options: { resourceType: 'string', outputReferences } }],
        },
        arkts: {
          transforms: ['name/constant'],
          files: [{ destination: 'Tokens.ets', format: 'arkts', options: { outputReferences } }],
        },
      },
    })
    const [harmonyFile] = await sd.formatPlatform('harmony')
    const [arktsFile] = await sd.formatPlatform('arkts')
    assert.deepEqual(JSON.parse(harmonyFile.output), { string: [{ name: 'text_plain', value: 'plain' }] })
    assert.match(arktsFile.output, /export const TEXT_PLAIN: string = "plain"/)
  }
})

test('rejects outputReferences in arktsFormat when references would be preserved', async () => {
  const sd = new StyleDictionary({
    log: { verbosity: 'silent' },
    tokens: { text: { base: { $type: 'string', $value: 'resolved' }, alias: { $type: 'string', $value: '{text.base}' } } },
    hooks: { formats: { arkts: arktsFormat } },
    platforms: {
      harmony: {
        transforms: ['name/constant'],
        files: [{ destination: 'Tokens.ets', format: 'arkts', options: { outputReferences: outputReferencesFilter } }],
      },
    },
  })
  await assert.rejects(sd.formatPlatform('harmony'), /outputReferences is not supported/)
})

test('rejects missing or non-string names, strict-mode bindings, and missing options', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  assert.throws(() => arktsFormat({ dictionary: { allTokens: [{ value: 'x' }] } }), /identifier/)
  assert.throws(() => arktsFormat({ dictionary: { allTokens: [{ name: ['ab'], value: 'x' }] } }), /identifier/)
  assert.throws(() => arktsFormat({ dictionary: { allTokens: [{ name: 'eval', value: 1 }] } }), /identifier/)
  assert.throws(() => arktsFormat({ dictionary: { allTokens: [{ name: 'arguments', value: 1 }] } }), /identifier/)
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ value: '#123456' }] }, options: { resourceType: 'color' } }), /resource name/i)
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name: ['ab'], value: '#123456' }] }, options: { resourceType: 'color' } }), /resource name/i)
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [] } }), /Unsupported resourceType/)
})

test('respects options.usesDtcg when both value and $value are present', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  const dictionary = { allTokens: [{ name: 'PRIMARY', value: '#111111', $value: '#222222' }] }
  assert.match(arktsFormat({ dictionary, options: { usesDtcg: false } }), /"#111111"/)
  assert.match(arktsFormat({ dictionary, options: { usesDtcg: true } }), /"#222222"/)
  assert.equal(JSON.parse(harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'primary', value: '#111111', $value: '#222222' }] }, options: { resourceType: 'color', usesDtcg: false } })).color[0].value, '#111111')
  assert.equal(JSON.parse(harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'primary', value: '#111111', $value: '#222222' }] }, options: { resourceType: 'color', usesDtcg: true } })).color[0].value, '#222222')
})

test('handles float objects, scientific notation, unitless numbers, and float32 bounds safely', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  const render = (value, options = {}) => harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'metric', value }] }, options: { resourceType: 'float', ...options } })
  assert.equal(JSON.parse(render({ value: 1e-7, unit: 'px' }, { dimensionUnit: 'vp' })).float[0].value, '0.0000001vp')
  assert.equal(JSON.parse(render('1e5vp')).float[0].value, '100000vp')
  assert.equal(JSON.parse(render('1e+21vp')).float[0].value, '1000000000000000000000vp')
  assert.equal(JSON.parse(render('.5fp')).float[0].value, '0.5fp')
  assert.equal(JSON.parse(render('8.vp')).float[0].value, '8vp')
  assert.equal(JSON.parse(render('007vp')).float[0].value, '7vp')
  assert.equal(JSON.parse(render('-0px')).float[0].value, '-0px')
  assert.equal(JSON.parse(render('0.00px')).float[0].value, '0px')
  assert.equal(JSON.parse(render(1e-7)).float[0].value, '0.0000001')
  assert.equal(JSON.parse(render(0.5, { dimensionUnit: 'vp' })).float[0].value, '0.5')
  assert.equal(JSON.parse(render('0.5', { dimensionUnit: 'vp' })).float[0].value, '0.5')
  assert.throws(() => render({ value: [8], unit: 'px' }), /dimension/i)
  assert.throws(() => render({ value: '', unit: '8px' }), /dimension/i)
  assert.throws(() => render({ value: '8px', unit: '' }), /dimension/i)
  assert.throws(() => render({ value: 8, unit: 'rem' }), /dimension/i)
  assert.throws(() => render(NaN), /dimension/i)
  assert.throws(() => render('340282366920938463463374607431768211456vp'), /dimension/i)
})

test('rejects NUL bytes and lone surrogates in HarmonyOS string resources', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  for (const bad of ['a\u0000b', '\ud800']) {
    assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name: 's', value: bad }] }, options: { resourceType: 'string' } }), /literal text|NUL|surrogate/i)
    assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'sa', value: [bad] }] }, options: { resourceType: 'strarray' } }), /literal text|NUL|surrogate/i)
    assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'pl', value: { other: bad } }] }, options: { resourceType: 'plural' } }), /literal text|NUL|surrogate/i)
  }
})

test('preserves negative zero in arktsFormat and supports require() of package', () => {
  const output = arktsFormat({ dictionary: { allTokens: [{ name: 'NEG_ZERO', value: -0 }] } })
  assert.match(output, /export const NEG_ZERO: number = -0/)
  const [major, minor] = process.versions.node.split('.').map(Number)
  if (major > 22 || (major === 22 && minor >= 12)) {
    const require = createRequire(import.meta.url)
    const mod = require('style-dictionary-harmonyos')
    assert.equal(typeof mod.arktsFormat, 'function')
    assert.equal(typeof mod.harmonyResourceFormat, 'function')
  }
})

test('documents and guards 8-digit hex color transforms across both formats', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  const sdArkts = new StyleDictionary({
    log: { verbosity: 'silent' },
    tokens: { color: { accent: { $type: 'color', $value: '#12345680' } } },
    hooks: { formats: { arkts: arktsFormat } },
    platforms: { harmony: { transforms: ['name/constant', 'color/hex8android'], files: [{ destination: 'Tokens.ets', format: 'arkts' }] } },
  })
  const [arktsFile] = await sdArkts.formatPlatform('harmony')
  assert.match(arktsFile.output, /export const COLOR_ACCENT: string = "#80123456"/)

  const sdBad = new StyleDictionary({
    log: { verbosity: 'silent' },
    tokens: { color: { accent: { $type: 'color', $value: '#12345680' } } },
    hooks: { formats: { harmony: harmonyResourceFormat } },
    platforms: { harmony: { transforms: ['name/snake', 'color/hex8android'], files: [{ destination: 'color.json', format: 'harmony', options: { resourceType: 'color' } }] } },
  })
  await assert.rejects(sdBad.formatPlatform('harmony'), /color\/hex8android/)
})

test('rejects empty HarmonyOS resource files, float32 underflow, and missing-original outputReferences helpers cleanly', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [] }, options: { resourceType: 'color' } }), /empty/i)
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'tiny', value: '1e-50px' }] }, options: { resourceType: 'float' } }), /dimension/i)
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name: 's', value: 'x' }] }, options: { resourceType: 'string', outputReferences: outputReferencesFilter } }), /outputReferences is not supported/)
  const noHeader = arktsFormat({ dictionary: { allTokens: [{ name: 'A', value: 1 }] }, options: { showFileHeader: false } })
  assert.equal(noHeader, 'export const A: number = 1\n')
})

test('rejects sparse or malformed dictionary.allTokens, deep float underflow, and unsupported fileHeader', async () => {
  const { harmonyResourceFormat } = await import('../index.js')
  assert.throws(() => arktsFormat({ dictionary: {} }), /allTokens/i)
  assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: 'bad' }, options: { resourceType: 'string' } }), /allTokens/i)
  for (const sparse of [Array(1), [{ name: 'a', value: 'x' }, , { name: 'b', value: 'y' }]]) {
    assert.throws(() => arktsFormat({ dictionary: { allTokens: sparse } }), /token|identifier/i)
    assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: sparse }, options: { resourceType: 'string' } }), /token|resource name/i)
  }

  for (const underflow of ['1e-999px', '-1e-999vp', '0.0001e-999fp']) {
    assert.throws(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'tiny', value: underflow }] }, options: { resourceType: 'float' } }), /dimension/i)
  }
  for (const validZero of ['0px', '0.00vp', '-0px', '0e5px']) {
    assert.doesNotThrow(() => harmonyResourceFormat({ dictionary: { allTokens: [{ name: 'zero', value: validZero }] }, options: { resourceType: 'float' } }))
  }

  assert.throws(() => arktsFormat({ dictionary: { allTokens: [{ name: 'A', value: 1 }] }, options: { fileHeader: () => ['Copyright'] } }), /fileHeader is not supported/i)
  assert.throws(() => arktsFormat({ dictionary: { allTokens: [{ name: 'A', value: 1 }] }, options: { fileHeader: 'custom' } }), /fileHeader is not supported/i)
})

test('rejects ArkTS struct keyword, escapes U+2028/U+2029, and ignores platform fileHeader when showFileHeader is false', async () => {
  assert.throws(() => arktsFormat({ dictionary: { allTokens: [{ name: 'struct', value: 1 }] } }), /identifier/)
  const sepOut = arktsFormat({ dictionary: { allTokens: [{ name: 'SEP', value: 'a\u2028b\u2029c' }] } })
  assert.ok(!sepOut.includes('\u2028') && !sepOut.includes('\u2029'))
  assert.match(sepOut, /"a\\u2028b\\u2029c"/)

  const sd = new StyleDictionary({
    log: { verbosity: 'silent' },
    tokens: { size: { gap: { $type: 'number', $value: 4 } } },
    hooks: { formats: { arkts: arktsFormat } },
    platforms: {
      harmony: {
        transforms: ['name/constant'],
        options: { fileHeader: () => ['Shared header'] },
        files: [{ destination: 'Tokens.ets', format: 'arkts', options: { showFileHeader: false } }],
      },
    },
  })
  const [file] = await sd.formatPlatform('harmony')
  assert.equal(file.output, 'export const SIZE_GAP: number = 4\n')
})

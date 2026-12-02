import { usesReferences } from 'style-dictionary/utils'

const reserved = new Set(['break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'interface', 'let', 'new', 'null', 'return', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield', 'implements', 'package', 'private', 'protected', 'public', 'static', 'await', 'eval', 'arguments', 'struct'])
const utf8Encoder = new TextEncoder()
const dimensionUnits = ['px', 'vp', 'fp', 'lpx']
const floatPattern = /^(-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)(px|vp|fp|lpx)?$/

/**
 * @param {string} text
 * @returns {number}
 */
function utf8ByteLength(text) {
  return utf8Encoder.encode(text).length
}

/**
 * @param {import('style-dictionary/types').DesignToken} token
 * @param {boolean | undefined} usesDtcg
 * @returns {unknown}
 */
function resolveTokenValue(token, usesDtcg) {
  if (typeof usesDtcg === 'boolean') return usesDtcg ? token.$value : token.value
  return token.$value ?? token.value
}

/**
 * @param {import('style-dictionary/types').Dictionary} dictionary
 * @returns {import('style-dictionary/types').TransformedToken[]}
 */
function readTokens(dictionary) {
  const allTokens = dictionary?.allTokens
  if (!Array.isArray(allTokens)) {
    throw new Error('dictionary.allTokens must be an array')
  }
  const tokens = []
  for (let index = 0; index < allTokens.length; index++) {
    if (!Object.hasOwn(allTokens, index) || allTokens[index] === null || typeof allTokens[index] !== 'object') {
      throw new Error(`Invalid token at dictionary.allTokens[${index}]`)
    }
    tokens.push(allTokens[index])
  }
  return tokens
}

/**
 * @param {import('style-dictionary/types').Dictionary} dictionary
 * @param {import('style-dictionary/types').TransformedToken[]} tokens
 * @param {Record<string, any>} options
 */
function assertSupportedOutputReferences(dictionary, tokens, options) {
  const usesDtcg = options.usesDtcg
  const outputReferences = options.outputReferences
  if (!outputReferences) return
  if (typeof outputReferences !== 'function' && typeof outputReferences !== 'boolean') {
    throw new Error('outputReferences is not supported; references are resolved')
  }
  const hasPreservedReference = tokens.some((token) => {
    if (token.original === undefined) return true
    if (!usesReferences(resolveTokenValue(token.original, usesDtcg))) return false
    return typeof outputReferences === 'function' ? outputReferences(token, { dictionary, usesDtcg }) : outputReferences
  })
  if (hasPreservedReference) {
    throw new Error('outputReferences is not supported; references are resolved')
  }
}

/**
 * @param {string} name
 * @param {number} payloadBytes
 * @param {string} label
 */
function assertRecordByteLimit(name, payloadBytes, label) {
  if (6 + utf8ByteLength(name) + payloadBytes > 65535) {
    throw new Error(`${label} for ${name} exceeds the HarmonyOS limit of 65535 bytes`)
  }
}

/**
 * @param {string} name
 * @param {string} value
 * @param {string} resourceType
 */
function assertLiteralText(name, value, resourceType) {
  if (value.includes('\u0000')) throw new Error(`String value for ${name} contains NUL byte and cannot be emitted safely`)
  if (!value.isWellFormed()) throw new Error(`String value for ${name} contains lone UTF-16 surrogates and cannot be emitted safely`)
  const referencePrefix = resourceType === 'plural' ? /^\$[A-Za-z_][A-Za-z0-9_]*:/ : /^\$[^:]*:/
  if (referencePrefix.test(value)) throw new Error(`String value for ${name} begins with HarmonyOS resource reference syntax and cannot be emitted as literal text`)
}

/**
 * @param {string} rawNumber
 * @returns {string}
 */
function formatPlainDecimal(rawNumber) {
  const negative = rawNumber.startsWith('-')
  const unsigned = negative ? rawNumber.slice(1) : rawNumber
  const [mantissa, expPart] = unsigned.split(/[eE]/)
  const exp = expPart ? Number(expPart) : 0
  const [intPart = '', fracPart = ''] = mantissa.split('.')
  const combined = intPart + fracPart
  const firstNonZero = combined.search(/[1-9]/)
  if (firstNonZero === -1) return negative ? '-0' : '0'
  const digits = combined.slice(firstNonZero)
  const decimalPos = intPart.length - firstNonZero + exp
  let plain
  if (decimalPos <= 0) {
    plain = `0.${'0'.repeat(-decimalPos)}${digits.replace(/0+$/, '')}`
  } else if (decimalPos >= digits.length) {
    plain = `${digits}${'0'.repeat(decimalPos - digits.length)}`
  } else {
    const frac = digits.slice(decimalPos).replace(/0+$/, '')
    plain = frac ? `${digits.slice(0, decimalPos)}.${frac}` : digits.slice(0, decimalPos)
  }
  return negative ? `-${plain}` : plain
}

/**
 * @param {string} name
 * @param {unknown} value
 * @param {string | undefined} dimensionUnit
 * @returns {string}
 */
function formatFloatValue(name, value, dimensionUnit) {
  let raw
  if (typeof value === 'object' && value !== null && ('value' in value || 'unit' in value)) {
    const dim = /** @type {{ value?: unknown, unit?: unknown }} */ (value)
    if (typeof dim.value !== 'number' || !Number.isFinite(dim.value) || typeof dim.unit !== 'string' || !dimensionUnits.includes(dim.unit)) {
      throw new Error(`Invalid dimension for ${name}: ${String(dim.value)}${String(dim.unit)}`)
    }
    raw = `${Object.is(dim.value, -0) ? '-0' : String(dim.value)}${dim.unit}`
  } else if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isFinite(Math.fround(value)) || (value !== 0 && Math.fround(value) === 0)) {
      throw new Error(`Invalid dimension for ${name}: ${String(value)}`)
    }
    return formatPlainDecimal(Object.is(value, -0) ? '-0' : String(value))
  } else if (typeof value === 'string') {
    raw = value
  } else {
    throw new Error(`Invalid dimension for ${name}: ${String(value)}`)
  }

  const match = floatPattern.exec(raw)
  if (!match) throw new Error(`Invalid dimension for ${name}: ${raw}`)
  const num = Number(match[1])
  const mantissa = match[1].split(/[eE]/)[0]
  const underflowedToZero = num === 0 && /[1-9]/.test(mantissa)
  if (!Number.isFinite(num) || !Number.isFinite(Math.fround(num)) || (num !== 0 && Math.fround(num) === 0) || underflowedToZero) {
    throw new Error(`Invalid dimension for ${name}: ${raw}`)
  }
  const unit = match[2] === 'px' && dimensionUnit !== undefined ? dimensionUnit : (match[2] ?? '')
  return `${formatPlainDecimal(match[1])}${unit}`
}

/** @param {import('style-dictionary/types').FormatFnArguments} args */
export function arktsFormat({ dictionary, options = {} }) {
  const safeOptions = options !== null && typeof options === 'object' ? options : {}
  if (safeOptions.showFileHeader !== false && safeOptions.fileHeader !== undefined) {
    throw new Error('fileHeader is not supported by arktsFormat; use showFileHeader: false to omit the default header')
  }
  const tokens = readTokens(dictionary)
  assertSupportedOutputReferences(dictionary, tokens, safeOptions)
  const names = new Set()
  const lines = safeOptions.showFileHeader === false ? [] : ['// Generated by Style Dictionary. Do not edit.', '']
  for (const token of tokens) {
    const name = token?.name
    if (typeof name !== 'string' || !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name) || reserved.has(name)) {
      throw new Error(`Invalid ArkTS identifier: ${String(name)}`)
    }
    if (names.has(name)) throw new Error(`Duplicate ArkTS identifier: ${name}`)
    names.add(name)
    const value = resolveTokenValue(token, safeOptions.usesDtcg)
    const type = typeof value
    if (type !== 'string' && type !== 'number' && type !== 'boolean') {
      throw new Error(`Unsupported token value for ${name}: ${type}`)
    }
    if (type === 'number' && !Number.isFinite(value)) throw new Error(`Unsupported token value for ${name}: non-finite number`)
    const literal = type === 'number' && Object.is(value, -0)
      ? '-0'
      : JSON.stringify(value).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
    lines.push(`export const ${name}: ${type} = ${literal}`)
  }
  return `${lines.join('\n')}\n`
}

/**
 * Emit a HarmonyOS element resource file. Filter tokens by resource type in the file configuration.
 * @param {import('style-dictionary/types').FormatFnArguments} args
 */
export function harmonyResourceFormat({ dictionary, options = {}, platform }) {
  const safeOptions = options !== null && typeof options === 'object' ? options : {}
  const type = safeOptions.resourceType
  if (!['color', 'float', 'string', 'boolean', 'integer', 'intarray', 'strarray', 'plural'].includes(type)) {
    throw new Error(`Unsupported resourceType: ${String(type)}`)
  }
  const tokens = readTokens(dictionary)
  assertSupportedOutputReferences(dictionary, tokens, safeOptions)
  if (safeOptions.dimensionUnit !== undefined && !dimensionUnits.includes(safeOptions.dimensionUnit)) {
    throw new Error(`Invalid dimensionUnit: ${String(safeOptions.dimensionUnit)}`)
  }
  if (type === 'color' && Array.isArray(platform?.transforms) && platform.transforms.some(t => t === 'color/hex8android' || (typeof t === 'object' && t !== null && t.name === 'color/hex8android'))) {
    throw new Error('color/hex8android emits #AARRGGBB; use color/hex8 with harmonyResourceFormat')
  }
  if (tokens.length === 0) {
    throw new Error(`Cannot emit empty HarmonyOS ${type} resource file`)
  }
  const names = new Set()
  const entries = tokens.map((token) => {
    const name = token?.name
    if (typeof name !== 'string' || !/^[A-Za-z0-9_]+$/.test(name)) throw new Error(`Invalid HarmonyOS resource name: ${String(name)}`)
    if (names.has(name)) throw new Error(`Duplicate HarmonyOS resource name: ${name}`)
    names.add(name)
    const value = resolveTokenValue(token, safeOptions.usesDtcg)
    if (type === 'color') {
      if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(value)) throw new Error(`Invalid color for ${name}; use color/hex8 to transform colors`)
      const colorValue = value.length === 9 ? `#${value.slice(7, 9)}${value.slice(1, 7)}` : value
      assertRecordByteLimit(name, utf8ByteLength(colorValue), 'Color value')
      return { name, value: colorValue }
    }
    const integer = (/** @type {unknown} */ n) => typeof n === 'number' && Number.isInteger(n) && n >= -2147483648 && n <= 2147483647
    if (type === 'boolean') {
      if (typeof value !== 'boolean') throw new Error(`Invalid boolean for ${name}`)
      assertRecordByteLimit(name, utf8ByteLength(String(value)), 'Boolean value')
      return { name, value }
    }
    if (type === 'integer') {
      if (!integer(value)) throw new Error(`Invalid integer for ${name}`)
      const normalized = Object.is(value, -0) ? 0 : value
      assertRecordByteLimit(name, utf8ByteLength(String(normalized)), 'Integer value')
      return { name, value: normalized }
    }
    if (type === 'intarray') {
      if (!Array.isArray(value) || value.length === 0 || !Array.from(value).every(integer)) throw new Error(`Invalid integer array for ${name}`)
      const normalized = value.map(n => (Object.is(n, -0) ? 0 : n))
      const payloadBytes = normalized.reduce((total, n) => total + String(n).length + 3, 0)
      assertRecordByteLimit(name, payloadBytes, 'Integer array')
      return { name, value: normalized }
    }
    if (type === 'strarray') {
      if (!Array.isArray(value) || value.length === 0 || !Array.from(value).every(item => typeof item === 'string')) throw new Error(`Invalid string array for ${name}`)
      value.forEach(item => assertLiteralText(name, item, type))
      const payloadBytes = value.reduce((total, item) => total + utf8ByteLength(item) + 3, 0)
      assertRecordByteLimit(name, payloadBytes, 'String array')
      return { name, value: value.map(item => ({ value: item })) }
    }
    if (type === 'plural') {
      if (typeof value !== 'object' || value === null || Array.isArray(value) || !Object.hasOwn(value, 'other')) throw new Error(`Plural ${name} must contain other`)
      const quantities = Object.entries(value)
      if (quantities.some(([quantity, text]) => !['zero', 'one', 'two', 'few', 'many', 'other'].includes(quantity) || typeof text !== 'string')) throw new Error(`Invalid plural for ${name}`)
      quantities.forEach(([, text]) => assertLiteralText(name, text, type))
      const payloadBytes = quantities.reduce((total, [quantity, text]) => total + utf8ByteLength(quantity) + utf8ByteLength(text) + 6, 0)
      assertRecordByteLimit(name, payloadBytes, 'Plural resource')
      return { name, value: quantities.map(([quantity, text]) => ({ quantity, value: text })) }
    }
    if (type === 'string') {
      if (typeof value !== 'string') throw new Error(`Invalid string for ${name}`)
      assertLiteralText(name, value, type)
      assertRecordByteLimit(name, utf8ByteLength(value), 'String value')
      return { name, value }
    }
    const floatValue = formatFloatValue(name, value, safeOptions.dimensionUnit)
    assertRecordByteLimit(name, utf8ByteLength(floatValue), 'Float value')
    return { name, value: floatValue }
  })
  return `${JSON.stringify({ [type]: entries }, null, 2)}\n`
}

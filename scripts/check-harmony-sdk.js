import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { arktsFormat, harmonyResourceFormat } from '../index.js'

const { RESTOOL, ES2ABC } = process.env
if (!RESTOOL || !ES2ABC) throw new Error('Set RESTOOL and ES2ABC to Harmony SDK executable paths')
const root = mkdtempSync(join(tmpdir(), 'harmony-sdk-check-'))

const RES_TYPE_IDS = {
  integer: 8,
  string: 9,
  strarray: 10,
  intarray: 11,
  boolean: 12,
  color: 14,
  plural: 17,
  float: 18,
}

function runRestool(dir, elementsPayload) {
  const elements = join(dir, 'resources/base/element')
  mkdirSync(elements, { recursive: true })
  mkdirSync(join(dir, 'out'), { recursive: true })
  writeFileSync(join(dir, 'module.json'), JSON.stringify({ module: { name: 'entry', type: 'entry', deviceTypes: ['default'], deliveryWithInstall: true, installationFree: false } }))
  for (const [type, json] of Object.entries(elementsPayload)) {
    writeFileSync(join(elements, `${type}.json`), json)
  }
  return execFileSync(RESTOOL, ['-i', '.', '-p', 'com.example.tokenstest', '-o', 'out', '-r', 'ResourceTable.txt'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

function decodeComposedItems(payload) {
  if (payload.length === 0 || payload[payload.length - 1] !== 0) {
    throw new Error('Malformed composed payload: missing trailing NUL byte')
  }
  const items = []
  let pos = 0
  while (pos < payload.length - 1) {
    if (pos + 2 > payload.length - 1) {
      throw new Error(`Malformed composed payload: truncated item length at ${pos}`)
    }
    const len = payload.readUInt16LE(pos)
    pos += 2
    if (pos + len + 1 > payload.length - 1) {
      throw new Error(`Malformed composed payload: truncated item body at ${pos}`)
    }
    if (payload[pos + len] !== 0) {
      throw new Error(`Malformed composed payload: missing item NUL terminator at ${pos + len}`)
    }
    items.push(payload.subarray(pos, pos + len).toString('utf8'))
    pos += len + 1
  }
  if (pos !== payload.length - 1) {
    throw new Error(`Malformed composed payload: unconsumed bytes (${pos} !== ${payload.length - 1})`)
  }
  return items
}

function parseResourcesIndex(indexBuffer) {
  const idssOffset = indexBuffer.indexOf(Buffer.from('IDSS'))
  if (idssOffset === -1) throw new Error('Missing IDSS section in resources.index')
  const count = indexBuffer.readUInt32LE(idssOffset + 4)
  const records = new Map()
  for (let index = 0; index < count; index++) {
    const id = indexBuffer.readUInt32LE(idssOffset + 8 + index * 8)
    const offset = indexBuffer.readUInt32LE(idssOffset + 12 + index * 8)
    const recordSize = indexBuffer.readUInt32LE(offset)
    const resType = indexBuffer.readUInt32LE(offset + 4)
    const recordId = indexBuffer.readUInt32LE(offset + 8)
    if (recordId !== id) throw new Error(`Record ID mismatch at offset ${offset}`)
    const payloadLen = indexBuffer.readUInt16LE(offset + 12)
    const payloadStart = offset + 14
    const nameLenPos = payloadStart + payloadLen
    const nameLen = indexBuffer.readUInt16LE(nameLenPos)
    const nameEnd = nameLenPos + 2 + nameLen
    if (nameEnd > offset + 4 + recordSize || nameLen === 0 || indexBuffer[nameEnd - 1] !== 0) {
      throw new Error(`Malformed or truncated record for id ${id}`)
    }
    const payload = indexBuffer.subarray(payloadStart, nameLenPos)
    const name = indexBuffer.subarray(nameLenPos + 2, nameEnd - 1).toString('utf8')
    records.set(name, { id, resType, payload })
  }
  return records
}

function parseResourceTable(tableText) {
  const entries = new Map()
  for (const line of tableText.split(/\r?\n/)) {
    const match = /^(color|float|string|boolean|integer|intarray|strarray|plural)\s+([A-Za-z0-9_]+)\s+(0x[0-9a-fA-F]+)$/.exec(line.trim())
    if (match) entries.set(match[2], { type: match[1], id: Number.parseInt(match[3], 16) })
  }
  return entries
}

function verifyDecodedRecord(name, expected, record) {
  if (record.resType !== RES_TYPE_IDS[expected.type]) {
    throw new Error(`Type code mismatch for ${name}: got ${record.resType}, expected ${RES_TYPE_IDS[expected.type]} (${expected.type})`)
  }
  if (expected.type === 'strarray') {
    const actual = decodeComposedItems(record.payload)
    const expectedItems = expected.value.map(item => item.value)
    if (JSON.stringify(actual) !== JSON.stringify(expectedItems)) {
      throw new Error(`Decoded strarray mismatch for ${name}: ${JSON.stringify(actual)}`)
    }
  } else if (expected.type === 'intarray') {
    const actual = decodeComposedItems(record.payload)
    const expectedItems = expected.value.map(String)
    if (JSON.stringify(actual) !== JSON.stringify(expectedItems)) {
      throw new Error(`Decoded intarray mismatch for ${name}: ${JSON.stringify(actual)}`)
    }
  } else if (expected.type === 'plural') {
    const actual = decodeComposedItems(record.payload)
    const expectedItems = expected.value.flatMap(item => [item.quantity, item.value])
    if (JSON.stringify(actual) !== JSON.stringify(expectedItems)) {
      throw new Error(`Decoded plural mismatch for ${name}: ${JSON.stringify(actual)}`)
    }
  } else {
    if (record.payload.length === 0 || record.payload[record.payload.length - 1] !== 0) {
      throw new Error(`Missing trailing NUL byte in scalar ${expected.type} ${name}`)
    }
    const scalar = record.payload.subarray(0, record.payload.length - 1).toString('utf8')
    if (scalar !== String(expected.value)) {
      throw new Error(`Decoded ${expected.type} mismatch for ${name}: got ${scalar}, expected ${String(expected.value)}`)
    }
  }
}

function measureEmptyIndexSize() {
  const baseDir = mkdtempSync(join(root, 'baseline-'))
  try {
    runRestool(baseDir, { boolean: JSON.stringify({ boolean: [{ name: 't', value: true }] }) })
    return readFileSync(join(baseDir, 'out/resources.index')).length - 11
  } finally {
    rmSync(baseDir, { recursive: true, force: true })
  }
}

function probeRecordPresence(emptyIndexSize, label, type, name, value, shouldBePresent, expectedErrorPattern, minExtraBytes = 1) {
  const probeDir = mkdtempSync(join(root, 'probe-'))
  try {
    let present = false
    let errorMessage = ''
    try {
      runRestool(probeDir, { [type]: JSON.stringify({ [type]: [{ name, value }] }, null, 2) })
      const indexBytes = readFileSync(join(probeDir, 'out/resources.index'))
      const records = parseResourcesIndex(indexBytes)
      const record = records.get(name)
      present = record !== undefined && record.resType === RES_TYPE_IDS[type] && indexBytes.length >= emptyIndexSize + minExtraBytes
    } catch (err) {
      present = false
      errorMessage = `${err?.stderr ?? ''}${err?.stdout ?? ''}${err?.message ?? ''}`
    }
    if (present !== shouldBePresent) {
      throw new Error(`SDK probe ${label}: expected ${shouldBePresent ? 'present in resources.index' : 'rejected or absent'} but got ${present ? 'present' : 'absent'}`)
    }
    if (!shouldBePresent && expectedErrorPattern && !expectedErrorPattern.test(errorMessage)) {
      throw new Error(`SDK probe ${label}: expected error matching ${expectedErrorPattern}, got ${errorMessage}`)
    }
  } finally {
    rmSync(probeDir, { recursive: true, force: true })
  }
}

try {
  // Negative self-checks for the binary resources.index decoder itself.
  assert.throws(() => decodeComposedItems(Buffer.from([1, 0, 97, 255])), /missing trailing NUL|missing item NUL/i)
  assert.throws(() => decodeComposedItems(Buffer.from([1, 0, 97, 0, 1, 0])), /truncated/i)
  assert.throws(() => verifyDecodedRecord('tampered', { type: 'string', value: 'hi' }, { resType: RES_TYPE_IDS.color, payload: Buffer.from('hi\0') }), /Type code mismatch/)

  const emptyIndexSize = measureEmptyIndexSize()
  const values = {
    color: ['#000000', '#ffffff', '#00000000', '#ffffffff', '#12345678'],
    float: ['0px', '12.5vp', '-0.5fp', '2lpx', 0.5, '1e-7px', '1e+21vp', '.5fp', '8.vp', '-0px'],
    string: ['', 'Hello', 'x\ny', '$hello'],
    boolean: [true, false],
    integer: [-2147483648, 2147483647],
    intarray: [[-2147483648, 2147483647], [-1234567891]],
    strarray: [['', 'one', 'two'], ['$hello']],
    plural: [{ zero: 'none', one: 'one', two: 'two', few: 'few', many: 'many', other: 'other' }, { other: '$hello' }, { other: '$$string:foo' }],
  }
  const mainDir = join(root, 'main')
  const payload = {}
  const formattedEntries = new Map()
  for (const [type, items] of Object.entries(values)) {
    const dictionary = { allTokens: items.map((value, index) => ({ name: `test_${type}_${index}`, value })) }
    const json = harmonyResourceFormat({ dictionary, options: { resourceType: type } })
    payload[type] = json
    for (const entry of JSON.parse(json)[type]) {
      formattedEntries.set(entry.name, { type, value: entry.value })
    }
  }
  console.log(runRestool(mainDir, payload))
  const tableEntries = parseResourceTable(readFileSync(join(mainDir, 'ResourceTable.txt'), 'utf8'))
  const indexRecords = parseResourcesIndex(readFileSync(join(mainDir, 'out/resources.index')))

  for (const [name, expected] of formattedEntries.entries()) {
    const tableEntry = tableEntries.get(name)
    if (!tableEntry || tableEntry.type !== expected.type) {
      throw new Error(`Missing or mismatched ${expected.type} ${name} in ResourceTable.txt`)
    }
    const record = indexRecords.get(name)
    if (!record || record.id !== tableEntry.id) {
      throw new Error(`Missing or ID-mismatched ${expected.type} ${name} in resources.index`)
    }
    verifyDecodedRecord(name, expected, record)
  }

  probeRecordPresence(emptyIndexSize, 'string $string:name', 'string', 'ref_a', '$string:missing', false, /not defined|don't be defined|only refer/i)
  probeRecordPresence(emptyIndexSize, 'string $ohos:string:name', 'string', 'ref_b', '$ohos:string:missing', false, /not defined|don't be defined|only refer/i)
  probeRecordPresence(emptyIndexSize, 'string $integer:name', 'string', 'ref_c', '$integer:missing', false, /only refer|invalid resource reference/i)
  probeRecordPresence(emptyIndexSize, 'string $5: off', 'string', 'ref_d', '$5: off', false, /only refer|invalid resource reference/i)
  probeRecordPresence(emptyIndexSize, 'string $USD: 10', 'string', 'ref_e', '$USD: 10', false, /only refer|invalid resource reference/i)
  probeRecordPresence(emptyIndexSize, 'string $$string:foo', 'string', 'ref_f', '$$string:foo', false, /only refer|invalid resource reference/i)
  probeRecordPresence(emptyIndexSize, 'strarray $string:name', 'strarray', 'arr_a', [{ value: '$string:missing' }], false, /not defined|don't be defined|only refer/i)
  probeRecordPresence(emptyIndexSize, 'strarray $$string:foo', 'strarray', 'arr_b', [{ value: '$$string:foo' }], false, /only refer|invalid resource reference/i)
  probeRecordPresence(emptyIndexSize, 'plural $string:name', 'plural', 'pl_a', [{ quantity: 'other', value: '$string:missing' }], false, /not defined|don't be defined/i)
  probeRecordPresence(emptyIndexSize, 'plural $ohos:string:name', 'plural', 'pl_b', [{ quantity: 'other', value: '$ohos:string:missing' }], false, /not defined|don't be defined/i)
  probeRecordPresence(emptyIndexSize, 'plural $foo:bar', 'plural', 'pl_c', [{ quantity: 'other', value: '$foo:bar' }], false, /invalid/i)
  probeRecordPresence(emptyIndexSize, 'plural $5: off', 'plural', 'pl_e', [{ quantity: 'other', value: '$5: off' }], true, undefined, 10)
  probeRecordPresence(emptyIndexSize, 'plural $a-b:c', 'plural', 'pl_d', [{ quantity: 'other', value: '$a-b:c' }], true, undefined, 10)

  probeRecordPresence(emptyIndexSize, 'string record 65535 bytes', 'string', 't', 'a'.repeat(65528), true, undefined, 65535)
  probeRecordPresence(emptyIndexSize, 'string record 65536 bytes (dropped)', 'string', 't', 'a'.repeat(65529), false)
  probeRecordPresence(emptyIndexSize, 'strarray 1x65525', 'strarray', 't', [{ value: 'a'.repeat(65525) }], true, undefined, 65535)
  probeRecordPresence(emptyIndexSize, 'strarray 1x65526 (dropped)', 'strarray', 't', [{ value: 'a'.repeat(65526) }], false)
  probeRecordPresence(emptyIndexSize, 'strarray 2x(32761,32761)', 'strarray', 't', [{ value: 'a'.repeat(32761) }, { value: 'a'.repeat(32761) }], true, undefined, 65535)
  probeRecordPresence(emptyIndexSize, 'strarray 2x(32762,32761) (dropped)', 'strarray', 't', [{ value: 'a'.repeat(32762) }, { value: 'a'.repeat(32761) }], false)
  probeRecordPresence(emptyIndexSize, 'strarray 3x multibyte ok', 'strarray', 't', [{ value: '你'.repeat(21839) }, { value: '' }, { value: '' }], true, undefined, 65533)
  probeRecordPresence(emptyIndexSize, 'strarray 3x multibyte over', 'strarray', 't', [{ value: '你'.repeat(21840) }, { value: '' }, { value: '' }], false)
  probeRecordPresence(emptyIndexSize, 'plural record 65535 bytes', 'plural', 't', [{ quantity: 'other', value: 'a'.repeat(65517) }], true, undefined, 65535)
  probeRecordPresence(emptyIndexSize, 'plural record 65536 bytes (dropped)', 'plural', 't', [{ quantity: 'other', value: 'a'.repeat(65518) }], false)
  probeRecordPresence(emptyIndexSize, 'intarray 16382x(0)', 'intarray', 't', Array(16382).fill(0), true, undefined, 65535)
  probeRecordPresence(emptyIndexSize, 'intarray 16383x(0) (dropped)', 'intarray', 't', Array(16383).fill(0), false)
  probeRecordPresence(emptyIndexSize, 'intarray 4680x(-2147483648)', 'intarray', 't', Array(4680).fill(-2147483648), true, undefined, 65527)
  probeRecordPresence(emptyIndexSize, 'intarray 4681x(-2147483648) (dropped)', 'intarray', 't', Array(4681).fill(-2147483648), false)

  const arkts = arktsFormat({
    dictionary: {
      allTokens: [
        { name: 'COLOR', value: '#ff112233' },
        { name: 'SPACING', value: 8 },
        { name: 'NEG_ZERO', value: -0 },
        { name: 'LINE_SEP', value: 'a\u2028b\u2029c' },
        { name: 'ENABLED', value: true },
      ],
    },
  })
  writeFileSync(join(root, 'Tokens.ets'), arkts)
  console.log(execFileSync(ES2ABC, ['--module', '--extension', 'ts', '--output', 'Tokens.abc', 'Tokens.ets'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }))
  if (readFileSync(join(root, 'Tokens.abc')).length === 0) throw new Error('Empty Ark bytecode')
  console.log('Compiled and decoded all eight resource types, boundary probes, and constants with restool and es2abc')
} finally {
  rmSync(root, { recursive: true, force: true })
}

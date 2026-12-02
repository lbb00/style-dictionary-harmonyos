import type { FormatFn, FormatFnArguments } from 'style-dictionary/types'
import {
  arktsFormat,
  harmonyResourceFormat,
  type ArktsFormatOptions,
  type HarmonyResourceFormatOptions,
} from 'style-dictionary-harmonyos'

type IsAny<T> = 0 extends 1 & T ? true : false

const asArktsFormat: FormatFn = arktsFormat
const asHarmonyFormat: FormatFn = harmonyResourceFormat
const arktsParamNotAny: IsAny<Parameters<typeof arktsFormat>[0]> = false
const arktsReturnNotAny: IsAny<ReturnType<typeof arktsFormat>> = false
const harmonyParamNotAny: IsAny<Parameters<typeof harmonyResourceFormat>[0]> = false
const harmonyReturnNotAny: IsAny<ReturnType<typeof harmonyResourceFormat>> = false

const validArktsOptions = { showFileHeader: false } satisfies ArktsFormatOptions
const validArktsNoHeaderWithShared = { showFileHeader: false, fileHeader: () => ['Shared header'] } satisfies ArktsFormatOptions
const validResourceOptions = { resourceType: 'float', dimensionUnit: 'vp' } satisfies HarmonyResourceFormatOptions

export function checkTypes(args: FormatFnArguments, dynamicShowHeader: boolean): [string, string, string, string, string, string] {
  const arktsOut: string = arktsFormat(args)
  const harmonyOut: string = harmonyResourceFormat(args)
  const directArkts = arktsFormat({
    dictionary: { allTokens: [{ name: 'PRIMARY', value: '#112233' }] },
    options: validArktsOptions,
  })
  const directArktsShared = arktsFormat({
    dictionary: { allTokens: [{ name: 'A', value: 1 }] },
    options: validArktsNoHeaderWithShared,
  })
  const directArktsDynamic = arktsFormat({
    dictionary: { allTokens: [{ name: 'B', value: 2 }] },
    options: { showFileHeader: dynamicShowHeader },
  })
  const directHarmony = harmonyResourceFormat({
    dictionary: { allTokens: [{ name: 'gap', value: '8px' }] },
    options: validResourceOptions,
  })
  void asArktsFormat
  void asHarmonyFormat
  void arktsParamNotAny
  void arktsReturnNotAny
  void harmonyParamNotAny
  void harmonyReturnNotAny
  return [arktsOut, harmonyOut, directArkts, directArktsShared, directArktsDynamic, directHarmony]
}

export function checkNegativeTypes(): void {
  // @ts-expect-error invalid resourceType must be rejected on direct calls
  harmonyResourceFormat({ dictionary: { allTokens: [] }, options: { resourceType: 123 } })
  // @ts-expect-error unsupported dimensionUnit must be rejected on direct calls
  harmonyResourceFormat({ dictionary: { allTokens: [] }, options: { resourceType: 'float', dimensionUnit: 'rem' } })
  // @ts-expect-error fileHeader is not supported on arktsFormat unless showFileHeader is false
  arktsFormat({ dictionary: { allTokens: [] }, options: { fileHeader: () => ['Header'] } })
  // @ts-expect-error fileHeader is not supported when showFileHeader is true
  arktsFormat({ dictionary: { allTokens: [] }, options: { showFileHeader: true, fileHeader: () => ['Header'] } })
}

import type { FormatFnArguments, LocalOptions, OutputReferences, PlatformConfig, TransformedToken } from 'style-dictionary/types'

export type HarmonyResourceType =
  | 'color'
  | 'float'
  | 'string'
  | 'boolean'
  | 'integer'
  | 'intarray'
  | 'strarray'
  | 'plural'

export type HarmonyDimensionUnit = 'px' | 'vp' | 'fp' | 'lpx'

export type ArktsFormatOptions =
  | {
      usesDtcg?: boolean
      showFileHeader: false
      outputReferences?: OutputReferences
      fileHeader?: LocalOptions['fileHeader']
    }
  | {
      usesDtcg?: boolean
      showFileHeader?: boolean
      outputReferences?: OutputReferences
      fileHeader?: never
    }

export interface HarmonyResourceFormatOptions {
  resourceType: HarmonyResourceType
  dimensionUnit?: HarmonyDimensionUnit
  usesDtcg?: boolean
  outputReferences?: OutputReferences
}

export type FormatTokenInput = Pick<TransformedToken, 'name'> & Partial<Omit<TransformedToken, 'name'>>

export interface DirectFormatDictionary {
  allTokens: readonly FormatTokenInput[]
}

export interface ArktsDirectFormatArguments {
  dictionary: DirectFormatDictionary
  options?: ArktsFormatOptions
}

export interface HarmonyResourceDirectFormatArguments {
  dictionary: DirectFormatDictionary
  options: HarmonyResourceFormatOptions
  platform?: PlatformConfig
}

/** Emit scalar Style Dictionary values as named ArkTS constants. */
export declare function arktsFormat(args: FormatFnArguments): string
export declare function arktsFormat(args: ArktsDirectFormatArguments): string

/** Emit HarmonyOS color, float, string, boolean, integer, array, or plural resources; select with options.resourceType. */
export declare function harmonyResourceFormat(args: FormatFnArguments): string
export declare function harmonyResourceFormat(args: HarmonyResourceDirectFormatArguments): string

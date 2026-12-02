# style-dictionary-harmonyos

[![CI](https://github.com/lbb00/style-dictionary-harmonyos/actions/workflows/ci.yml/badge.svg)](https://github.com/lbb00/style-dictionary-harmonyos/actions/workflows/ci.yml) [![npm version](https://img.shields.io/npm/v/style-dictionary-harmonyos)](https://www.npmjs.com/package/style-dictionary-harmonyos) [![npm downloads](https://img.shields.io/npm/dm/style-dictionary-harmonyos)](https://www.npmjs.com/package/style-dictionary-harmonyos) [![node](https://img.shields.io/node/v/style-dictionary-harmonyos)](https://nodejs.org) [![style dictionary](https://img.shields.io/badge/style--dictionary-5.x-blue)](https://styledictionary.com) [![license](https://img.shields.io/npm/l/style-dictionary-harmonyos)](./LICENSE)

English | [简体中文](https://github.com/lbb00/style-dictionary-harmonyos/blob/main/docs/README.zh-CN.md)

Style Dictionary formats for HarmonyOS element resources and ArkTS constants. Requires Node.js 22 or newer (22.12+ for CommonJS `require()`) and Style Dictionary 5.x (tested with 5.5.5).

## Installation

```sh
npm install --save-dev style-dictionary style-dictionary-harmonyos
```

## HarmonyOS resources

Register `harmonyResourceFormat` and create one file per resource type. Filter each file to contain only tokens of the appropriate type. The paths are relative to your application's `resources` directory.

```js
import StyleDictionary from 'style-dictionary'
import { harmonyResourceFormat } from 'style-dictionary-harmonyos'

const sd = new StyleDictionary({
  source: ['tokens/**/*.json'],
  hooks: { formats: { 'harmony/resources': harmonyResourceFormat } },
  platforms: {
    harmony: {
      transforms: ['name/snake', 'color/hex8'],
      buildPath: 'entry/src/main/resources/',
      files: [
        { destination: 'base/element/color.json', format: 'harmony/resources', filter: { $type: 'color' }, options: { resourceType: 'color' } },
        { destination: 'base/element/float.json', format: 'harmony/resources', filter: { $type: 'dimension' }, options: { resourceType: 'float' } },
        { destination: 'base/element/string.json', format: 'harmony/resources', filter: { $type: 'string' }, options: { resourceType: 'string' } },
      ],
    },
  },
})
await sd.buildAllPlatforms()
```

The color format expects transformed `#RRGGBB` or `#RRGGBBAA` values and emits HarmonyOS `#AARRGGBB` for alpha colors. Use `color/hex8`, not `color/hex8android`, before `harmonyResourceFormat`; passing `color/hex8android` in `platform.transforms` is rejected to prevent double-swapping alpha bytes. Unsupported colors fail the build. Color-space conversion follows Style Dictionary's transform.

The examples above use DTCG `$type` filters; for legacy `type` tokens, use a filter function such as `(token) => (token.$type ?? token.type) === 'color'`. Empty token lists are rejected by `harmonyResourceFormat` (including when `emitEmptyFiles: true`) because `restool` fails on empty element arrays.

Float resources accept finite unitless numbers and dimensions in `px`, `vp`, `fp`, or `lpx`, including DTCG `{ value, unit }` dimensions, and normalize outputs to plain decimal notation without scientific notation or dangling decimal points. Their original unit is preserved. Set `dimensionUnit` to `vp`, `fp`, `px`, or `lpx` only when the source design explicitly treats its `px` values as that unit; this substitutes `px` without scaling and leaves unitless values unchanged. Note that `lpx` is compiled by `restool` and supported in ArkUI resource references, whereas OpenHarmony 5.0's C++ `resmgr` `ParseFloat` helper only parses `px`, `vp`, and `fp`. Convert `rem` or other units using a transform with a project-specific scale before formatting.

To support dark mode, build a second dictionary with the same token paths and dark values, targeting `dark/element/` instead of `base/element/`. Resolve theme selection in the token source or build configuration. Token references are resolved by Style Dictionary; `outputReferences` is not supported. The formatter does not interpret vendor-specific theme extensions.

## ArkTS constants

Register `arktsFormat` as a format and use it with the `name/constant` transform. For 8-digit hex colors consumed by ArkUI APIs (which expect `#AARRGGBB`), use `color/hex8android` (or `color/hex` for opaque-only `#RRGGBB` colors) instead of `color/hex8`. It emits synchronous named constants for string, finite number, and boolean values, and respects `options.showFileHeader === false` (custom `fileHeader` hooks are not supported). Apply value transforms before formatting other kinds of tokens. Invalid or duplicate identifiers and unsupported values fail the build.

## Scope and validation

The resource formatter supports color, float, string, boolean, integer, intarray, strarray, and plural resources. Set `resourceType` and filter the input tokens for each output file. Integer values must fit signed 32-bit range; arrays must be non-empty; plural values are objects keyed by CLDR quantity and require `other`. Arrays of strings become HarmonyOS string-array entries. The package does not implement composite typography, shadow, or gradient output. SDK validation uses restool to compile boundary samples of every supported resource type and es2abc to compile scalar constants in TypeScript mode. This does not replace ArkTS strict-mode application compilation or cover every supported value. The package does not write or publish artifacts outside the configured build path.

String values beginning with HarmonyOS resource-reference syntax, NUL bytes, or lone UTF-16 surrogates cannot be emitted as literal text and fail the build; ordinary text such as `$hello` is preserved. `restool` encodes each compiled resource record with a 16-bit size limit of 65,535 bytes (`6 + nameBytes + payloadBytes`), where `strarray` items add 3 bytes per item, `plural` entries add `6 + quantityBytes` bytes per entry, and `intarray` items are encoded as text with `String(n).length + 3` bytes per integer; records exceeding 65,535 bytes fail formatting because `restool` rejects oversized arrays or silently omits oversized records from `resources.index`. `scripts/check-harmony-sdk.js` verifies reference syntax, every compiled resource's ID, name, and decoded payload in `ResourceTable.txt` and `resources.index`, and record-size boundaries against `restool`.

## Harmony SDK validation

From a source checkout, run the SDK check with `TMPDIR` pointing to a writable temporary directory and `RESTOOL` and `ES2ABC` pointing to the Harmony SDK executables:

```sh
RESTOOL=/path/to/restool ES2ABC=/path/to/es2abc node scripts/check-harmony-sdk.js
```

The check compiles resources and verifies every entry's ID, name, and decoded value in `ResourceTable.txt` and `resources.index`. It also compiles the constants in TypeScript mode; strict ArkTS checks require an application build.

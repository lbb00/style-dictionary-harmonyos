# Style Dictionary formats for HarmonyOS

[简体中文](./README.md) | English

Generate HarmonyOS native `resources` element files and ArkTS constants from Style Dictionary design tokens. The resource files also work with OpenHarmony resource compilation.

Requires Node.js 22 or newer (22.12+ for CommonJS `require()`) and Style Dictionary 5.x (tested with 5.5.5).

## Install

```sh
npm install --save-dev style-dictionary style-dictionary-harmonyos
```

## Register the formats

```js
import StyleDictionary from 'style-dictionary'
import { harmonyResourceFormat, arktsFormat } from 'style-dictionary-harmonyos'

const sd = new StyleDictionary({
  hooks: {
    formats: {
      'harmony/resources': harmonyResourceFormat,
      'harmony/arkts': arktsFormat,
    },
  },
})
```

The two formats need different color transforms. Use `color/hex8` with `harmonyResourceFormat`, which moves alpha into HarmonyOS `#AARRGGBB` order itself; color files fail if `color/hex8android` is in `platform.transforms`. Use `color/hex8android` (or `color/hex` for opaque colors) with `arktsFormat`, because ArkUI APIs read 8-digit hex as `#AARRGGBB`.

The full documentation is in Chinese, in the [main README](./README.md). It covers platform configuration, the eight supported resource types and their limits, ArkTS output, and how to validate against the HarmonyOS SDK.

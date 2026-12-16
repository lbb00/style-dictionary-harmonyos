# Style Dictionary formats for HarmonyOS

[简体中文](./README.md) | English

Generate HarmonyOS native `resources` element files and ArkTS constants from Style Dictionary design tokens. The generated resource files can also be used in OpenHarmony projects.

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

Use `color/hex8` with `harmonyResourceFormat`; it converts alpha colors from `#RRGGBBAA` to HarmonyOS `#AARRGGBB`. Building `color` resources fails if `platform.transforms` contains `color/hex8android`. For `arktsFormat`, use `color/hex8android` (or `color/hex` for opaque colors), since ArkUI APIs interpret 8-digit hex as `#AARRGGBB`.

For setup details and limits, see the [Chinese README](./README.md).

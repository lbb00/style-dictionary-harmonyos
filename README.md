# 鸿蒙（HarmonyOS）Style Dictionary 格式插件

[![CI](https://github.com/lbb00/style-dictionary-harmonyos/actions/workflows/ci.yml/badge.svg)](https://github.com/lbb00/style-dictionary-harmonyos/actions/workflows/ci.yml) [![npm version](https://img.shields.io/npm/v/style-dictionary-harmonyos)](https://www.npmjs.com/package/style-dictionary-harmonyos) [![npm downloads](https://img.shields.io/npm/dm/style-dictionary-harmonyos)](https://www.npmjs.com/package/style-dictionary-harmonyos) [![Node.js](https://img.shields.io/node/v/style-dictionary-harmonyos)](https://nodejs.org) [![Style Dictionary](https://img.shields.io/badge/style--dictionary-5.x-blue)](https://styledictionary.com) [![license](https://img.shields.io/npm/l/style-dictionary-harmonyos)](./LICENSE)

简体中文 | [English](./README.en.md)

在 [Style Dictionary](https://styledictionary.com) 中使用本插件，可将设计 token 转换为鸿蒙（HarmonyOS）原生元素资源（`resources`）和 ArkTS 常量。生成的元素资源也可用于 OpenHarmony 项目。

需要 Node.js 22 及以上（用 CommonJS `require()` 引入需要 22.12+）和 Style Dictionary 5.x（已在 5.5.5 上测试）。

## 安装

```sh
npm install --save-dev style-dictionary style-dictionary-harmonyos
```

## 生成鸿蒙资源

注册 `harmonyResourceFormat`，每种资源类型配一个输出文件，用 `filter` 筛出对应类型的 token。下面的 `buildPath` 指向应用模块的 `resources` 目录，`destination` 相对于它。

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

示例按 DTCG 的 `$type` 过滤。token 如果还用旧版 `type` 字段，可以改成函数过滤器，例如 `(token) => (token.$type ?? token.type) === 'color'`。

过滤后一个 token 都没有的文件会报错，设置了 `emitEmptyFiles: true` 也一样，因为 `restool` 不接受空的元素数组。

### 颜色

`color` 资源的输入应为 transform 后的 `#RRGGBB` 或 `#RRGGBBAA`。插件会把透明通道移到开头，输出鸿蒙要求的 `#AARRGGBB`，因此应使用 `color/hex8`，不要使用 `color/hex8android`。后者输出的颜色已经是 `#AARRGGBB`；若它出现在 `platform.transforms` 中，生成 `color` 资源时会报错。其他格式的颜色也会导致构建失败。色彩空间转换请使用 Style Dictionary 提供的 transform。

### 尺寸

`float` 资源接受有限无单位数值，以及单位为 `px`、`vp`、`fp`、`lpx` 的尺寸，包括 DTCG 的 `{ value, unit }` 写法。数值输出为普通十进制，不用科学计数法，也不留末尾的小数点；单位默认保持原样。

只有当设计稿中的 `px` 数值实际代表 `vp`、`fp`、`px` 或 `lpx` 时，才设置 `dimensionUnit`。它只替换单位，不换算数值，也不影响无单位数字。`rem` 等其他单位需先用项目的 transform 按比例换算。

`lpx` 能被 `restool` 编译，也能在 ArkUI 的 `$r()` 资源引用里使用，但 OpenHarmony 5.0 C++ `resmgr` 的 `ParseFloat` 辅助函数只解析 `px`、`vp`、`fp`。

### 深色模式与引用

深色模式需单独构建一次：沿用相同的 token 路径，换成深色值，并输出到 `dark/element/` 而不是 `base/element/`。

Style Dictionary 会在输出前解析 token 引用。本插件不支持通过 `outputReferences` 保留引用，也不读取厂商自定义的主题扩展字段。

## 生成 ArkTS 常量

注册 `arktsFormat`，常量名用 `name/constant` transform 生成。每个 token 输出一行 `export const`，值支持 `string`、`boolean` 和有限数值；其他类型请先用 value transform 转换。标识符非法或重复、值类型不支持时，构建会报错。

颜色 transform 和资源格式相反：ArkUI 接口按 `#AARRGGBB` 解析 8 位十六进制颜色，这里要用 `color/hex8android`，不要用 `color/hex8`；颜色都不透明时也可以用 `color/hex`。

文件开头默认有一行生成说明，设置 `options.showFileHeader === false` 可以去掉。不能自定义这行内容；传入 `fileHeader` 时，如果没有同时关闭默认文件头，格式化会报错。

## 资源类型和限制

`harmonyResourceFormat` 支持八类鸿蒙资源：`color`、`float`、`string`、`boolean`、`integer`、`intarray`、`strarray`、`plural`。每个输出文件都要设置 `resourceType`，并只放入对应类型的 token。

- `integer` 必须在有符号 32 位整数范围内。
- `intarray`、`strarray` 不能为空，也不能有空槽（稀疏数组）。字符串数组输出为 `strarray` 条目。
- `plural` 必须是对象，键是 CLDR 复数类别，且必须包含 `other`。

本插件不生成复合字体排版、阴影或渐变资源，也不会在配置的构建路径之外写入或发布文件。

以下字符串无法作为字面文本输出，格式化时会报错：以鸿蒙资源引用语法开头的字符串、包含 NUL 字节（`\u0000`）或孤立 UTF-16 代理项的字符串。`$hello` 这类普通文本会原样保留。

`restool` 每条资源记录最长 65,535 字节，记录大小按 `6 + nameBytes + payloadBytes` 计算，其中：

- `strarray` 每项另加 3 字节；
- `plural` 每项另加 `6 + quantityBytes` 字节；
- `intarray` 按文本编码，每个整数占 `String(n).length + 3` 字节。

记录超长时，`restool` 可能拒绝编译，也可能以退出码 0 结束、却从 `resources.index` 里丢掉这条记录。格式化器会先检查记录大小，超限就报错。

## 用鸿蒙 SDK 验证

在源码目录运行下面的命令，`RESTOOL`、`ES2ABC` 指向 HarmonyOS SDK 里对应的可执行文件。脚本在系统临时目录下工作，需要时用 `TMPDIR` 指定一个可写目录。

```sh
RESTOOL=/path/to/restool ES2ABC=/path/to/es2abc node scripts/check-harmony-sdk.js
```

脚本会：

- 用 `restool` 编译八类资源的边界样例，逐条核对 `ResourceTable.txt` 和二进制 `resources.index` 里每条资源的 ID、名称和解码值；
- 实测资源引用语法和记录大小边界；
- `es2abc` 按 TypeScript 模式编译标量常量。ArkTS 严格模式在下方的完整示例应用里检查。

## 鸿蒙示例应用

[`examples/harmony-token-demo`](examples/harmony-token-demo/README.md) 是可在 DevEco Studio 打开的 HarmonyOS 应用，展示令牌生成的原生资源和 ArkTS 常量。修改令牌后，在仓库根目录运行 `pnpm demo:generate` 更新示例产物；`pnpm demo:verify` 会重新生成到内存并核对文件，CI 也会运行这项检查。

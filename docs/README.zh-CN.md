# style-dictionary-harmonyos

[![CI](https://github.com/lbb00/style-dictionary-harmonyos/actions/workflows/ci.yml/badge.svg)](https://github.com/lbb00/style-dictionary-harmonyos/actions/workflows/ci.yml) [![npm version](https://img.shields.io/npm/v/style-dictionary-harmonyos)](https://www.npmjs.com/package/style-dictionary-harmonyos) [![npm downloads](https://img.shields.io/npm/dm/style-dictionary-harmonyos)](https://www.npmjs.com/package/style-dictionary-harmonyos) [![node](https://img.shields.io/node/v/style-dictionary-harmonyos)](https://nodejs.org) [![style dictionary](https://img.shields.io/badge/style--dictionary-5.x-blue)](https://styledictionary.com) [![license](https://img.shields.io/npm/l/style-dictionary-harmonyos)](../LICENSE)

[English](../README.md) | 简体中文

面向 HarmonyOS 原生元素资源与 ArkTS 常量的 Style Dictionary 格式化插件。需要 Node.js 22 及以上版本（使用 CommonJS `require()` 需 22.12+）以及 Style Dictionary 5.x（已基于 5.5.5 测试）。

## 安装

```sh
npm install --save-dev style-dictionary style-dictionary-harmonyos
```

## HarmonyOS 资源格式

注册 `harmonyResourceFormat`，并为每种资源类型单独配置一个输出文件与对应的 token 过滤条件。输出路径相对于应用模块的 `resources` 目录。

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

颜色格式期望输入经过转换的 `#RRGGBB` 或 `#RRGGBBAA` 值，并在包含透明通道时输出 HarmonyOS 所需的 `#AARRGGBB`。配合 `harmonyResourceFormat` 时请使用 `color/hex8`，不要使用 `color/hex8android`；若在 `platform.transforms` 中传入 `color/hex8android`，格式化阶段会直接报错以防止透明通道字节被二次交换。不支持的颜色格式会导致构建失败；色彩空间转换遵循 Style Dictionary 自身的 transform。

上方示例使用 DTCG 的 `$type` 过滤条件；若使用旧版 `type` 字段，请改用函数过滤器，例如 `(token) => (token.$type ?? token.type) === 'color'`。由于 `restool` 不接受空元素数组，即使开启了 `emitEmptyFiles: true`，`harmonyResourceFormat` 也会拒绝空的 token 列表。

`float` 资源支持有限的无单位数字，以及单位为 `px`、`vp`、`fp`、`lpx` 的尺寸值（包括 DTCG 的 `{ value, unit }` 对象形式），输出会统一规范为不含科学计数法或悬空小数点的普通十进制形式，并默认保留原始单位。仅当源设计稿明确将其 `px` 数值按对应鸿蒙单位使用时，才设置 `dimensionUnit` 为 `vp`、`fp`、`px` 或 `lpx`；该选项仅替换 `px` 单位而不做数值换算，无单位数值保持不变。注意 `lpx` 可由 `restool` 编译并在 ArkUI `$r()` 资源引用中使用，但 OpenHarmony 5.0 C++ `resmgr` 的 `ParseFloat` 辅助函数仅支持 `px`、`vp`、`fp`。如需处理 `rem` 等其他单位，请在格式化前通过项目自定义比例的 transform 完成换算。

如需支持深色模式，请使用相同的 token 路径与深色值构建第二份词典，并将输出目录改为 `dark/element/`（而非 `base/element/`）。主题选择应在 token 数据源或构建配置层完成。Token 引用会由 Style Dictionary 解析为最终值，不支持通过 `outputReferences` 保留引用，本插件也不解析特定厂商的私有主题扩展字段。

## ArkTS 常量格式

注册 `arktsFormat` 并配合 `name/constant` 转换器使用。对于供 ArkUI 接口消费的 8 位十六进制颜色（ArkUI 按 `#AARRGGBB` 解析），请使用 `color/hex8android`（或仅包含不透明色时使用 `color/hex`），不要使用 `color/hex8`。该格式会同步输出 `string`、有限 `number` 与 `boolean` 常量声明，并支持通过 `options.showFileHeader === false` 关闭默认文件头（不支持自定义 `fileHeader`）。其他类型的 token 请在格式化前先经 value transform 转换。非法或重复的标识符以及不支持的值类型会导致构建失败。

## 支持范围与校验规则

`harmonyResourceFormat` 支持 `color`、`float`、`string`、`boolean`、`integer`、`intarray`、`strarray` 与 `plural` 八类资源。每个输出文件需显式配置 `resourceType` 并过滤对应 token。`integer` 须在有符号 32 位整数范围内；数组不能为空或稀疏数组；`plural` 须为以 CLDR 复数类别为键的对象且必须包含 `other`；字符串数组会输出为 HarmonyOS `strarray` 条目。本插件不生成复合字体排版、阴影或渐变等复合资源。SDK 验证使用 `restool` 编译全部八类资源的边界样例，并使用 `es2abc` 以 TypeScript 模式编译标量常量；该验证不能替代完整工程的 ArkTS 严格模式编译，也未穷举所有运行时取值。本插件不会向配置的构建路径之外写入或发布任何产物。

以 HarmonyOS 资源引用语法开头的字符串、包含 NUL 字节（`\u0000`）或孤立 UTF-16 代理项的字符串无法作为字面文本安全输出，会在构建时直接拒绝；`$hello` 等普通美元符号文本会原样保留。`restool` 编译的每条资源记录均受限于 16 位长度上限 **65,535 字节**（`6 + nameBytes + payloadBytes`），其中 `strarray` 每项额外占 3 字节、`plural` 每条额外占 `6 + quantityBytes` 字节、`intarray` 按文本编码每项占 `String(n).length + 3` 字节；由于超出上限时 `restool` 要么拒绝超大数组、要么退出码 0 却静默从 `resources.index` 中丢弃记录，格式化器会在构建阶段直接报错拦截。`scripts/check-harmony-sdk.js` 会使用 `restool` 实测校验引用语法、逐条核对 `ResourceTable.txt` 与二进制 `resources.index` 中每条资源的 ID/名称/解码值，并校验记录大小边界。

## Harmony SDK 验证

在源码目录下，将 `TMPDIR` 指向可写临时目录，并将 `RESTOOL` 和 `ES2ABC` 指向 HarmonyOS SDK 对应可执行文件后运行：

```sh
RESTOOL=/path/to/restool ES2ABC=/path/to/es2abc node scripts/check-harmony-sdk.js
```

该脚本会编译八类资源并逐条核对所有资源的 ID、名称与二进制解码值是否均准确写入 `ResourceTable.txt` 与 `resources.index`，同时以 TypeScript 模式通过 `es2abc` 编译常量文件；ArkTS 严格模式检查仍需通过完整应用构建完成。

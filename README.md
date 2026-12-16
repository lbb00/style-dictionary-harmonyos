# 鸿蒙（HarmonyOS）Style Dictionary 格式插件

[![CI](https://github.com/lbb00/style-dictionary-harmonyos/actions/workflows/ci.yml/badge.svg)](https://github.com/lbb00/style-dictionary-harmonyos/actions/workflows/ci.yml) [![npm version](https://img.shields.io/npm/v/style-dictionary-harmonyos)](https://www.npmjs.com/package/style-dictionary-harmonyos) [![npm downloads](https://img.shields.io/npm/dm/style-dictionary-harmonyos)](https://www.npmjs.com/package/style-dictionary-harmonyos) [![Node.js](https://img.shields.io/node/v/style-dictionary-harmonyos)](https://nodejs.org) [![Style Dictionary](https://img.shields.io/badge/style--dictionary-5.x-blue)](https://styledictionary.com) [![license](https://img.shields.io/npm/l/style-dictionary-harmonyos)](./LICENSE)

简体中文 | [English](./README.en.md)

本插件为 [Style Dictionary](https://styledictionary.com) 增加鸿蒙（HarmonyOS）输出格式，可将设计令牌（design tokens）转换为原生元素资源（`resources`）和 ArkTS 常量。OpenHarmony 项目也可使用其中的元素资源格式。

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

`color` 资源的输入应是 transform 之后的 `#RRGGBB` 或 `#RRGGBBAA`。带透明度的颜色会改写成鸿蒙要求的 `#AARRGGBB`，所以 `transforms` 里要用 `color/hex8`，不要用 `color/hex8android`：后者已经把透明通道放到了前面，再经本插件处理会被交换两次。生成 `color` 资源时，如果 `platform.transforms` 里有 `color/hex8android`，格式化阶段会直接报错。

其他写法的颜色值会让构建失败。色彩空间转换由 Style Dictionary 自带的 transform 负责。

### 尺寸

`float` 资源接受有限的无单位数字，以及单位为 `px`、`vp`、`fp`、`lpx` 的尺寸，包括 DTCG 的 `{ value, unit }` 写法。数值输出为普通十进制，不用科学计数法，也不留末尾的小数点；单位默认保持原样。

`dimensionUnit` 可设为 `vp`、`fp`、`px` 或 `lpx`，用于设计稿里的 `px` 本来就按某个鸿蒙单位使用的情况。它只替换 `px` 这个单位，不换算数值，也不影响无单位数字。`rem` 等其他单位需要先用项目自己的 transform 按比例换算。

`lpx` 能被 `restool` 编译，也能在 ArkUI 的 `$r()` 资源引用里使用，但 OpenHarmony 5.0 C++ `resmgr` 的 `ParseFloat` 辅助函数只解析 `px`、`vp`、`fp`。

### 深色模式与引用

深色模式需要再构建一次：token 路径不变，换成深色值，输出到 `dark/element/` 而不是 `base/element/`。选用哪套主题由 token 源文件或构建配置决定。

token 引用由 Style Dictionary 解析成最终值后再输出。本插件不支持用 `outputReferences` 保留引用，也不读取各厂商自定义的主题扩展字段。

## 生成 ArkTS 常量

注册 `arktsFormat`，名称用 `name/constant` transform 生成。每个 token 输出一行 `export const`，值只能是 `string`、有限的 `number` 或 `boolean`，其他类型请先用 value transform 转换。标识符非法或重复、值类型不支持，都会让构建失败。

颜色 transform 和资源格式相反：ArkUI 接口按 `#AARRGGBB` 解析 8 位十六进制颜色，这里要用 `color/hex8android`，不要用 `color/hex8`；颜色都不透明时也可以用 `color/hex`。

文件开头默认有一行生成说明，设置 `options.showFileHeader === false` 可以去掉。不能自定义这行内容；传入 `fileHeader` 时，如果没有同时关闭默认文件头，格式化会报错。

## 资源类型和限制

`harmonyResourceFormat` 支持八类鸿蒙资源：`color`、`float`、`string`、`boolean`、`integer`、`intarray`、`strarray`、`plural`。每个输出文件都要设置 `resourceType`，并只放入对应类型的 token。

- `integer` 必须在有符号 32 位整数范围内。
- `intarray`、`strarray` 不能为空，也不能有空槽（稀疏数组）。字符串数组输出为 `strarray` 条目。
- `plural` 必须是对象，键是 CLDR 复数类别，且必须包含 `other`。

本插件不生成复合字体排版、阴影或渐变资源，也不会在配置的构建路径之外写入或发布文件。

字符串以鸿蒙资源引用语法开头，或者含有 NUL 字节（`\u0000`）、孤立的 UTF-16 代理项时，无法按字面文本输出，构建会报错。`$hello` 这类普通文本原样保留。

`restool` 每条资源记录最长 65,535 字节，记录大小按 `6 + nameBytes + payloadBytes` 计算，其中：

- `strarray` 每项另加 3 字节；
- `plural` 每项另加 `6 + quantityBytes` 字节；
- `intarray` 按文本编码，每个整数占 `String(n).length + 3` 字节。

记录超长时，`restool` 要么拒绝这个数组，要么以退出码 0 结束、却从 `resources.index` 里丢掉这条记录。为此本插件在格式化阶段就会报错。

## 用鸿蒙 SDK 验证

在源码目录运行下面的命令，`RESTOOL`、`ES2ABC` 指向 HarmonyOS SDK 里对应的可执行文件。脚本在系统临时目录下工作，需要时用 `TMPDIR` 指定一个可写目录。

```sh
RESTOOL=/path/to/restool ES2ABC=/path/to/es2abc node scripts/check-harmony-sdk.js
```

脚本会：

- 用 `restool` 编译八类资源的边界样例，逐条核对 `ResourceTable.txt` 和二进制 `resources.index` 里每条资源的 ID、名称和解码值；
- 实测资源引用语法和记录大小边界；
- 用 `es2abc` 以 TypeScript 模式编译标量常量。

脚本没有覆盖所有取值，也不做 ArkTS 严格模式检查，后者仍需完整的应用构建。

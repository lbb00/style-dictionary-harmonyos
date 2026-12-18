# 鸿蒙令牌示例

这个 HarmonyOS 应用把 `tokens/` 中的设计令牌生成为系统资源 JSON 和 ArkTS 常量，并在页面中同时引用两种输出。`base` 与 `dark` 两套颜色用于展示鸿蒙资源限定目录。

## 生成与核对

在仓库根目录安装依赖并生成示例资源：

```sh
pnpm install --frozen-lockfile
pnpm demo:generate
pnpm demo:verify
```

`demo:generate` 更新 `entry/src/main/resources/` 和 `entry/src/main/ets/generated/Tokens.ets`。`demo:verify` 从令牌源重新格式化到内存，逐字比较这些文件，不会改写仓库内容；CI 会运行同一项检查。

## 构建与运行

使用安装了 HarmonyOS SDK（API 26+）的 DevEco Studio 打开本目录。首次安装到真机前，打开 `File > Project Structure > Signing Configs`，勾选 `Automatically generate signature`，再构建 `entry` 模块。

也可在终端切换到示例目录后运行 `hvigorw`（独立 Command Line Tools 会自动定位 SDK；使用 DevEco Studio 自带工具链时需同时配置 `DEVECO_SDK_HOME` 与自带 `JAVA_HOME`）：

```sh
cd examples/harmony-token-demo
hvigorw assembleHap --mode module -p product=default -p buildMode=debug --no-daemon
```

页面使用 `$r('app.color…')` 和 `$r('app.float…')` 读取鸿蒙资源，也直接导入生成的 ArkTS 常量。修改令牌后先生成资源，再构建应用。

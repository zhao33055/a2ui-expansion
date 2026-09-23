# A2UI Agent SDK（TypeScript）

> English: [README.md](./README.md)

`@a2ui/agent-sdk` 是
[`agent_sdks/python/a2ui_agent`](../../python/a2ui_agent/)
的 TypeScript 移植版。它是 A2UI 的 **agent 侧**：教 LLM 输出 A2UI JSON，然后把模型的响应解析、校验（并在校验失败时重试），最终产出一组干净的 A2UI envelope 供渲染器消费。

本 SDK **不负责渲染 UI** —— 那是渲染器包（`@a2ui/react`、`@a2ui/vue` 等）的工作。本 SDK 产出的是这些渲染器要摄入的协议消息。

## 它做什么

每一轮对话，SDK 驱动以下流水线：

```
加载 catalog → 生成 system prompt → 调用任意 LLM
           → 解析 <a2ui-json> 代码块 → JSON 修复
           → 校验（JSON Schema 2020-12 + 组件图完整性）
           →（失败时重试一次）→ 向渲染器输出 A2UI envelope
```

- **Prompt 生成**：把协议 + catalog 的 JSON schema 渲染成 LLM 可读的指令，
  使任意模型（无需微调、无需 tool-calling 约定）都能产出格式正确的 A2UI。
- **解析**：从模型自由文本输出中提取 `<a2ui-json> … </a2ui-json>` 代码块，
  修复常见的 JSON 瑕疵（尾随逗号、被截断的字符串、未闭合的容器），
  并把对话文本与 UI 载荷分离。
- **校验**：运行严格的校验内核（Ajv，JSON Schema Draft 2020-12）外加组件图
  完整性检查：悬空引用、缺失根节点、孤立组件、递归/深度限制。
- **流式**：把 LLM 原始 token 喂给增量解析器，在组件对象闭合时即输出部分
  surface，并对尚未流式到达的子组件注入 `loading_*` 占位符。

## 支持的协议版本

协议版本以字符串传入，内置了以下版本的 schema：

| 常量            | 值       |
| --------------- | -------- |
| `VERSION_0_8`   | `"0.8"`  |
| `VERSION_0_9`   | `"0.9"`  |
| `VERSION_0_9_1` | `"0.9.1"` |

线上（wire）层字符串（`WIRE_VERSION_0_9 = 'v0.9'` 等）是 server-to-client
消息内部使用的版本标识。

## 核心组件

| 目录                             | 提供内容                                                                                                               |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `src/schema/`                    | `A2uiCatalog` / `CatalogConfig`、`A2uiValidator` —— schema 加载、剪枝、校验内核                                         |
| `src/parser/`                    | `ResponsePart`、`BlockLexer`、`parseAndFix`（常见 LLM 输出瑕疵的载荷修复器）                                            |
| `src/inference_formats/direct_json/` | `DirectJsonFormat` + `DirectJsonPromptGenerator`、`DirectJsonParser` / `parseResponse`、流式 `createStreamParser`   |
| `src/basic_catalog/`             | `BasicCatalog` —— 内置的基础 A2UI 组件 catalog                                                                          |
| `src/prompt/`                    | `PromptGenerator` 抽象接口、`GeneratePromptOptions`                                                                     |
| `src/a2a/`                       | A2A 协议辅助（占位，后续阶段补充）                                                                                      |

## 安装

本包是 pnpm workspace 包。在 workspace 根目录：

```bash
pnpm install
pnpm --filter @a2ui/agent-sdk build
```

标准脚本：

```bash
pnpm build           # tsc --emitDeclarationOnly + rolldown（ESM/CJS 双格式）
pnpm test            # vitest（unit + conformance）
pnpm lint            # eslint（gts）
pnpm format:check    # prettier --check
pnpm test:conformance # vitest run --project conformance
```

## 使用方法

完整流程见 [`examples/minimal_agent/`](examples/minimal_agent/)，
可离线配合 mock LLM 运行（`node index.mjs --mock`）。

### 1. 初始化 format 与 catalog

```js
import {
  BasicCatalog,
  DirectJsonFormat,
  parseResponse,
  removeStrictValidation,
  VERSION_0_9,
} from '@a2ui/agent-sdk';

// 加载 v0.9 的内置基础 catalog。
const format = new DirectJsonFormat({
  version: VERSION_0_9,
  catalogs: [BasicCatalog.getConfig(VERSION_0_9, null)],
  schemaModifiers: [removeStrictValidation], // 放宽校验，容忍 LLM 输出
});
const catalog = format.getSelectedCatalog();
```

### 2. 生成 system prompt

```js
const systemPrompt = format.promptGenerator.generate({
  roleDescription: 'You are a helpful restaurant host.',
  uiDescription: 'Show a booking confirmation card.',
  includeSchema: true,
  includeExamples: false,
});
```

### 3. 调用 LLM，解析并校验

```js
// const response = await callLlm({ system: systemPrompt, user: query });

// 把响应解析为 A2UI 消息（自动修复常见 JSON 瑕疵）。
const messages = parseResponse(response).flatMap(part => part.a2uiJson ?? []);
catalog.validator.validate(messages); // 校验失败时抛出 A2uiValidationError

// `messages`（JSON 数组）即最终的 A2UI envelope → 交给渲染器。
```

若 `validate` 抛错，把错误信息附加给模型重新提问一次即可 —— 示例代码
（`index.mjs`）正是这样做的。

### 流式用法

对于逐 token 输出，把 chunk 喂给流式解析器。它与同步解析器输出等价
（相同输入、两种喂法 → 相同输出），能跨 chunk 边界缓存未闭合的
`<a2ui-json>` 块，并在组件变为可达时注入 `loading_*` 占位符：

```js
import {createStreamParser} from '@a2ui/agent-sdk';

const parser = createStreamParser(catalog); // 按 catalog.version 选择 v0.8/v0.9 处理

for await (const token of llm.stream({system: systemPrompt, user: query})) {
  const parts = parser.processChunk(token);
  for (const part of parts) {
    if (part.a2uiJson) {
      // 把 `part.a2uiJson`（部分或完整的 A2UI 消息）发给渲染器，
      // UI 随流式增量构建。
    } else if (part.text) {
      // 输出对话文本。
    }
  }
}
// 流结束后，再执行与上文相同的同步解析 + 校验，
// 得到最终去重后的 envelope。
```

若流中某个完整对象校验失败，`processChunk` 会抛出
`A2uiValidationError` / `A2uiParseError` / `A2uiRecursionError` ——
捕获后执行同样的重试逻辑。

### 自定义 catalog

`BasicCatalog` 加载的是**内置**基础 catalog。若要使用自己的组件 catalog，
从路径（或 `file://` URI）构建 `CatalogConfig`：

```js
import {CatalogConfig, DirectJsonFormat, removeStrictValidation} from '@a2ui/agent-sdk';

const myCatalog = CatalogConfig.fromPath('my-components', '/path/to/my-catalog.json');

const format = new DirectJsonFormat({
  version: '0.9',
  catalogs: [myCatalog],
  schemaModifiers: [removeStrictValidation],
});
```

若要把客户端能力中携带的 **inline** catalog 定义合并到基础 catalog 之上，
设置 `acceptsInlineCatalogs: true`，并用
`format.selectCatalog({supportedCatalogIds, inlineCatalogs})` 选择。

若要限制模型可输出的范围（同时缩小 prompt、收紧校验），传入白名单 ——
它会剪枝 catalog schema：

```js
const pruned = format.getSelectedCatalog(
  clientCapabilities,                 // {supportedCatalogIds, inlineCatalogs}
  ['Text', 'Column', 'Button'],       // allowedComponents
  ['createSurface', 'updateComponents'], // allowedMessages
);
```

## API 参考

### `DirectJsonFormat`

核心对象：协调 prompt 生成、解析和 catalog 选择/剪枝。

```ts
new DirectJsonFormat(options: DirectJsonFormatOptions)
```

| 选项                    | 类型                 | 说明                                                                  |
| ----------------------- | -------------------- | --------------------------------------------------------------------- |
| `version`               | `string`             | 协议版本：`'0.8'` / `'0.9'` / `'0.9.1'`。                             |
| `catalogs`              | `CatalogConfig[]`    | 要加载的 catalog 配置。                                               |
| `acceptsInlineCatalogs` | `boolean`            | 是否接受客户端的 inline catalog 定义（默认 `false`）。                |
| `schemaModifiers`       | `SchemaModifier[]`   | 对每个已加载 schema 的后续处理器（如 `removeStrictValidation`）。     |
| `experiments`           | `ReadonlySet<string>` | 启用的实验特性开关。                                                  |

属性：

- `promptGenerator: DirectJsonPromptGenerator` —— 惰性初始化的 prompt 生成器。
- `parser: DirectJsonParser` —— 绑定默认 catalog 的惰性解析器。
- `supportedCatalogIds: string[]`、`supportedCatalogsList: readonly A2uiCatalog[]`。

方法：

- `selectCatalog(clientUiCapabilities?)` —— 按客户端能力选择 catalog
  （inline catalog 会合并到选定的基础 catalog 上；找不到匹配时回退到
  第一个 agent 支持的 catalog）。
- `getSelectedCatalog(clientUiCapabilities?, allowedComponents?, allowedMessages?)` ——
  选择并剪枝：只保留指定组件/消息及其可达的 common types。
- `loadExamples(catalog, validate?)` —— 加载某个 catalog 的 few-shot 示例。

### `DirectJsonPromptGenerator`

`generate(options: GeneratePromptOptions): string` 组装 system prompt。
选项：

| 选项                   | 类型       | 说明                                                        |
| ---------------------- | ---------- | ----------------------------------------------------------- |
| `roleDescription`      | `string`   | **必填。** agent 角色 / 任务描述。                          |
| `workflowDescription`  | `string`   | 追加到默认工作流规则之后。                                  |
| `uiDescription`        | `string`   | UI 相关的补充指引。                                         |
| `clientUiCapabilities` | `object`   | `{supportedCatalogIds, inlineCatalogs}`，用于 catalog 选择。|
| `allowedComponents`    | `string[]` | 将 prompt 中的 catalog 剪枝到这些组件。                     |
| `allowedMessages`      | `string[]` | 将 s2c schema 剪枝到这些消息类型。                          |
| `includeSchema`        | `boolean`  | 是否嵌入 JSON schema（默认 `false`）。                      |
| `includeExamples`      | `boolean`  | 是否嵌入 few-shot 示例（默认 `false`）。                    |
| `validateExamples`     | `boolean`  | 先对示例做 catalog 校验。                                   |

### `A2uiCatalog` / `CatalogConfig`

`A2uiCatalog` 封装 server-to-client、common-types 和 catalog 三份 schema。
实例不可变；`withPruning` 返回新实例。

- `A2uiCatalog.fromConfig(config, version?)` / `A2uiCatalog.fromJsonFile(path, name?, version?)`
- `catalog.catalogId: string` —— catalog schema 中声明的 `catalogId`。
- `catalog.validator: A2uiValidator` —— 记忆化的校验器。
- `catalog.validate(a2uiJson, config?)` —— 校验的便捷入口。
- `catalog.withPruning(allowedComponents?, allowedMessages?)` —— 返回剪枝后的副本。
- `catalog.renderAsLlmInstructions(): string` —— 供 prompt 使用的 schema 块。
- `catalog.loadExamples(path, validate?): string` —— 供 prompt 使用的示例块。

`CatalogConfig`：

- `CatalogConfig.fromPath(name, catalogPath, examplesPath?, customCuttableKeys?)` ——
  从本地路径或 `file://` URI 加载 catalog。
- `BasicCatalog.getConfig(version, examplesPath?)` —— 内置基础 catalog
  （v0.8 / v0.9 / 0.9.1）；`BasicCatalog.getCatalogId(version)` 返回其 id。

### `A2uiValidator`

```ts
validator.validate(
  a2uiJson: Record<string, unknown> | unknown[],
  config: ValidationConfig = STRICT_VALIDATION,
): void
```

- schema 违规时抛 `A2uiValidationError`（携带结构化
  `details: {path, code, message}[]`）；图完整性违规抛
  `A2uiIntegrityError`；超出递归/深度限制抛 `A2uiRecursionError`。
- `ValidationConfig`：`allowDanglingReferences`、`allowMissingRoot`、
  `allowOrphanComponents`。增量更新载荷用 `RELAXED_VALIDATION`；
  最终载荷用默认的 `STRICT_VALIDATION`。

### 解析

- `parseResponse(content): ResponsePart[]` —— 把完整的（非流式）LLM 响应
  解析为 parts；每个 A2UI 块都会被修复并编译，但**不做** schema 校验。
- `unwrapResponse(content): ResponsePart[]` —— 仅做分词（得到原始块）。
- `DirectJsonParser` —— `Parser` 实现（即 `format.parser`）：`unwrap`、
  `compile`、`decompile`、`hasFormatContent`、`wrapDecomposedBlocks`。
- `parseAndFix(raw)` —— JSON 修复器（尾随逗号、未闭合字符串/括号）。

`ResponsePart` 字段：`text`（对话文本）、`a2uiRaw`（原始块字符串或 `null`）、
`a2uiJson`（`A2uiMessageValue[]` 或 `null`）、`isFinal`。

### 流式

- `createStreamParser(catalog, {disableValidation?})` —— 根据
  `catalog.version` 返回 `V08StreamParser` 或 `V09StreamParser`。
- `parser.processChunk(chunk: string): ResponsePart[]` —— 喂入一个
  token/chunk；返回新产出的 parts（文本和/或部分/完整的 A2UI 消息）。
  surface 一旦可渲染即被输出；缺失的子组件会被替换为 `loading_*`
  占位组件。

### 错误

所有错误均继承自 `A2uiError`，并携带 `details: A2uiErrorDetail[]`：

| 类                     | 抛出时机                                    |
| ---------------------- | ------------------------------------------- |
| `A2uiParseError`       | 无 A2UI 块 / 块未闭合 / 块为空 / JSON 无法修复 |
| `A2uiValidationError`  | 载荷违反 JSON schema                        |
| `A2uiCatalogError`     | catalog 加载 / 选择问题                     |
| `A2uiIntegrityError`   | 组件图完整性检查失败                        |
| `A2uiRecursionError`   | 自引用 / 循环引用 / 超过深度上限            |
| `A2uiCompileError`     | 编译/转换其他 UI 格式时出错                 |

`A2uiCompilationError` 额外携带 `rawContent`、`line`、`column`、
`helpMessage` 与 `partialResults`。

### Schema modifiers

- `removeStrictValidation(schema)` —— 移除 `additionalProperties: false` /
  `unevaluatedProperties: false`，使 schema 容忍额外字段；是 LLM 场景下
  推荐使用的 modifier。

### 已废弃

- `A2uiSchemaManager` —— `DirectJsonFormat` 的薄别名，请改用
  `DirectJsonFormat`。

## 一致性测试（Conformance）

`test/conformance/` 运行所有 A2UI agent SDK 共同评分的
[`conformance/agent/*.yaml`](../../conformance/agent/) 向量
（schema 校验、inference format、parser、streaming parser）。单独运行：

```bash
pnpm test:conformance
```

## 免责声明

示例代码仅供演示。请把任何不受你直接控制的 agent 视为不可信：
对所有输入数据做校验，并在上线前对渲染内容做严格沙箱隔离
（参见 [Python SDK 免责声明](../../python/a2ui_agent/README.md)）。

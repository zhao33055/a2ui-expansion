# A2UI Agent SDK (TypeScript)

> 中文: [README.zh-CN.md](./README.zh-CN.md)

`@a2ui/agent-sdk` is the TypeScript port of
[`agent_sdks/python/a2ui_agent`](../../python/a2ui_agent/). It is the **agent
side** of A2UI: it teaches an LLM to emit A2UI JSON, then parses, validates, and
(retries) the model's response into a clean list of A2UI envelopes a renderer can
consume.

It does **not** render UI — that's the job of the renderer packages
(`@a2ui/react`, `@a2ui/vue`, …). This SDK produces the protocol messages those
renderers ingest.

## What it does

For every conversation turn, the SDK drives this pipeline:

```
load catalog → generate system prompt → call any LLM
           → parse `<a2ui-json>` blocks → JSON fix-up
           → validate (JSON Schema 2020-12 + graph integrity)
           → (retry once on failure) → emit A2UI envelopes to the renderer
```

- **Prompt generation** renders the protocol + catalog JSON schemas as
  LLM-readable instructions, so any model (no fine-tuning, no tool-calling
  contract) can produce well-formed A2UI.
- **Parsing** extracts `<a2ui-json> … </a2ui-json>` blocks from free-form model
  output, heals common JSON slips (trailing commas, cut-off strings, unclosed
  containers), and splits conversational text from UI payloads.
- **Validation** runs a strict kernel (Ajv, JSON Schema Draft 2020-12) plus
  component-graph integrity checks: dangling references, missing root, orphan
  components, recursion/depth limits.
- **Streaming** feeds raw LLM tokens into an incremental parser that emits
  partial surfaces as components close, with `loading_*` placeholders for
  children not yet streamed in.

## Supported protocol versions

Protocol versions are passed as strings. Bundled schemas are available for:

| Constant        | Value   |
| --------------- | ------- |
| `VERSION_0_8`   | `"0.8"` |
| `VERSION_0_9`   | `"0.9"` |
| `VERSION_0_9_1` | `"0.9.1"` |

Wire-level strings (`WIRE_VERSION_0_9 = 'v0.9'`, …) are what appear inside
server-to-client messages.

## Core components

| Directory                            | What it provides                                                                                                             |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `src/schema/`                        | `A2uiCatalog` / `CatalogConfig`, `A2uiValidator` — schema loading, pruning, validation kernel                                 |
| `src/parser/`                        | `ResponsePart`, `BlockLexer`, `parseAndFix` (payload fixer for common LLM output slips)                                       |
| `src/inference_formats/direct_json/` | `DirectJsonFormat` + `DirectJsonPromptGenerator`, `DirectJsonParser` / `parseResponse`, and the streaming `createStreamParser` |
| `src/basic_catalog/`                 | `BasicCatalog` — the bundled basic A2UI component catalog                                                                    |
| `src/prompt/`                        | `PromptGenerator` abstract interface, `GeneratePromptOptions`                                                                 |
| `src/a2a/`                           | A2A protocol helpers (placeholder; populated in a later phase)                                                                |

## Install

This package is a pnpm workspace package. From the workspace root:

```bash
pnpm install
pnpm --filter @a2ui/agent-sdk build
```

Standard scripts:

```bash
pnpm build           # tsc --emitDeclarationOnly + rolldown (dual ESM/CJS)
pnpm test            # vitest (unit + conformance)
pnpm lint            # eslint (gts)
pnpm format:check    # prettier --check
pnpm test:conformance # vitest run --project conformance
```

**Bundled spec resources.** `BasicCatalog` and the inference format load the
bundled spec schemas (`specification/v0_*/json/*.json`, catalog definitions)
from the repository root. Inside the A2UI monorepo that is resolved by walking
up from this package; in a standalone checkout set `A2UI_REPO_ROOT` to the
A2UI repo root (the directory containing `specification/`) — or leave it unset
to use the local reference checkout this workspace builds against.

## Usage

The full flow lives in
[`examples/minimal_agent/`](examples/minimal_agent/) and runs offline with a mock
LLM (`node index.mjs --mock`).

### 1. Set up the format and catalog

```js
import {
  BasicCatalog,
  DirectJsonFormat,
  parseResponse,
  removeStrictValidation,
  VERSION_0_9,
} from '@a2ui/agent-sdk';

// Load the bundled basic catalog for v0.9.
const format = new DirectJsonFormat({
  version: VERSION_0_9,
  catalogs: [BasicCatalog.getConfig(VERSION_0_9, null)],
  schemaModifiers: [removeStrictValidation], // loosen for LLM-tolerant validation
});
const catalog = format.getSelectedCatalog();
```

### 2. Generate the system prompt

```js
const systemPrompt = format.promptGenerator.generate({
  roleDescription: 'You are a helpful restaurant host.',
  uiDescription: 'Show a booking confirmation card.',
  includeSchema: true,
  includeExamples: false,
});
```

### 3. Call the LLM, parse, and validate

```js
// const response = await callLlm({ system: systemPrompt, user: query });

// Parse the response into A2UI messages (fixes common JSON slips).
const messages = parseResponse(response).flatMap(part => part.a2uiJson ?? []);
catalog.validator.validate(messages); // throws A2uiValidationError if invalid

// `messages` (a JSON list) are the final A2UI envelopes → feed to a renderer.
```

If `validate` throws, re-prompt the model once with the error and retry — the
example does exactly this (`index.mjs`).

### Streaming

For token-by-token output, feed chunks to the streaming parser. It mirrors the
synchronous parser (same input, two ways of feeding → same output), buffers
unclosed `<a2ui-json>` blocks across chunk boundaries, and injects `loading_*`
placeholders as components become reachable:

```js
import {createStreamParser} from '@a2ui/agent-sdk';

const parser = createStreamParser(catalog); // catalog.version selects v0.8/v0.9

for await (const token of llm.stream({system: systemPrompt, user: query})) {
  const parts = parser.processChunk(token);
  for (const part of parts) {
    if (part.a2uiJson) {
      // Emit `part.a2uiJson` (partial or complete A2UI messages) to the
      // renderer as the UI builds up incrementally.
    } else if (part.text) {
      // Emit the conversational text.
    }
  }
}
// After the stream ends, run the same sync parse + validate as above to get
// the final, de-duplicated envelopes.
```

`processChunk` throws `A2uiValidationError` / `A2uiParseError` /
`A2uiRecursionError` if a complete object in the stream fails — catch it to
trigger the same retry.

### Custom catalog

`BasicCatalog` loads the **bundled** basic catalog. To use your own catalog
components, build a `CatalogConfig` from a path (or a `file://` URI):

```js
import {CatalogConfig, DirectJsonFormat, removeStrictValidation} from '@a2ui/agent-sdk';

const myCatalog = CatalogConfig.fromPath('my-components', '/path/to/my-catalog.json');

const format = new DirectJsonFormat({
  version: '0.9',
  catalogs: [myCatalog],
  schemaModifiers: [removeStrictValidation],
});
```

To merge **inline** catalog definitions (sent by the client in its
capabilities) on top of the basic catalog, set `acceptsInlineCatalogs: true`
and select with `format.selectCatalog({supportedCatalogIds, inlineCatalogs})`.

To restrict what the model may emit (shrinking the prompt and tightening
validation), pass allowlists — they prune the catalog schemas:

```js
const pruned = format.getSelectedCatalog(
  clientCapabilities,              // {supportedCatalogIds, inlineCatalogs}
  ['Text', 'Column', 'Button'],    // allowedComponents
  ['createSurface', 'updateComponents'], // allowedMessages
);
```

## API reference

### `DirectJsonFormat`

The central object: coordinates prompt generation, parsing, and catalog
selection/pruning.

```ts
new DirectJsonFormat(options: DirectJsonFormatOptions)
```

| Option                    | Type                 | Description                                                              |
| ------------------------- | -------------------- | ------------------------------------------------------------------------ |
| `version`                 | `string`             | Protocol version: `'0.8'` / `'0.9'` / `'0.9.1'`.                         |
| `catalogs`                | `CatalogConfig[]`    | Catalog configurations to load.                                          |
| `acceptsInlineCatalogs`   | `boolean`            | Whether inline client catalog definitions are accepted (default `false`). |
| `schemaModifiers`         | `SchemaModifier[]`   | Post-processors applied to every loaded schema (e.g. `removeStrictValidation`). |
| `experiments`             | `ReadonlySet<string>` | Enabled experimental feature flags.                                     |

Properties:

- `promptGenerator: DirectJsonPromptGenerator` — lazy prompt generator.
- `parser: DirectJsonParser` — lazy parser bound to the default catalog.
- `supportedCatalogIds: string[]`, `supportedCatalogsList: readonly A2uiCatalog[]`.

Methods:

- `selectCatalog(clientUiCapabilities?)` — pick a catalog by client
  capabilities (inline catalogs merge onto the chosen base; falls back to the
  first agent-supported catalog).
- `getSelectedCatalog(clientUiCapabilities?, allowedComponents?, allowedMessages?)` —
  select **and** prune: keeps only the named components/messages plus their
  reachable common types.
- `loadExamples(catalog, validate?)` — load few-shot examples for a catalog.

### `DirectJsonPromptGenerator`

`generate(options: GeneratePromptOptions): string` assembles the system
prompt. Options:

| Option                | Type        | Notes                                             |
| --------------------- | ----------- | ------------------------------------------------- |
| `roleDescription`     | `string`    | **Required.** Agent persona / task.               |
| `workflowDescription` | `string`    | Appended to the default workflow rules.           |
| `uiDescription`       | `string`    | UI-specific guidance.                             |
| `clientUiCapabilities`| `object`    | `{supportedCatalogIds, inlineCatalogs}` for catalog selection. |
| `allowedComponents`   | `string[]`  | Prune the prompt catalog to these components.     |
| `allowedMessages`     | `string[]`  | Prune the s2c schema to these message types.      |
| `includeSchema`       | `boolean`   | Embed the JSON schemas (default `false`).         |
| `includeExamples`     | `boolean`   | Embed few-shot examples (default `false`).        |
| `validateExamples`    | `boolean`   | Validate examples against the catalog first.      |

### `A2uiCatalog` / `CatalogConfig`

`A2uiCatalog` bundles the server-to-client, common-types, and catalog schemas.
Instances are immutable; `withPruning` returns a new instance.

- `A2uiCatalog.fromConfig(config, version?)` / `A2uiCatalog.fromJsonFile(path, name?, version?)`
- `catalog.catalogId: string` — the declared `catalogId`.
- `catalog.validator: A2uiValidator` — memoized validator.
- `catalog.validate(a2uiJson, config?)` — convenience for the validator.
- `catalog.withPruning(allowedComponents?, allowedMessages?)` — pruned copy.
- `catalog.renderAsLlmInstructions(): string` — schema block for prompts.
- `catalog.loadExamples(path, validate?): string` — examples block for prompts.

`CatalogConfig`:

- `CatalogConfig.fromPath(name, catalogPath, examplesPath?, customCuttableKeys?)` —
  loads a catalog from a local path or `file://` URI.
- `BasicCatalog.getConfig(version, examplesPath?)` — the bundled basic catalog
  (v0.8 / v0.9 / 0.9.1); `BasicCatalog.getCatalogId(version)` returns its id.

### `A2uiValidator`

```ts
validator.validate(
  a2uiJson: Record<string, unknown> | unknown[],
  config: ValidationConfig = STRICT_VALIDATION,
): void
```

- Throws `A2uiValidationError` on a schema violation (with structured
  `details: {path, code, message}[]`), `A2uiIntegrityError` on graph-integrity
  violations, `A2uiRecursionError` on recursion/depth limits.
- `ValidationConfig`: `allowDanglingReferences`, `allowMissingRoot`,
  `allowOrphanComponents`. Use `RELAXED_VALIDATION` for incremental-update
  payloads; `STRICT_VALIDATION` (default) for final payloads.

### Parsing

- `parseResponse(content): ResponsePart[]` — parse a full (non-streamed) LLM
  response into parts; each A2UI block is fixed and compiled, but **not**
  schema-validated.
- `unwrapResponse(content): ResponsePart[]` — tokenize only (raw blocks).
- `DirectJsonParser` — the `Parser` implementation (used by
  `format.parser`): `unwrap`, `compile`, `decompile`, `hasFormatContent`,
  `wrapDecomposedBlocks`.
- `parseAndFix(raw)` — JSON fixer (trailing commas, unclosed strings/braces).

`ResponsePart` fields: `text` (conversational text), `a2uiRaw` (raw block
string or `null`), `a2uiJson` (`A2uiMessageValue[]` or `null`), `isFinal`.

### Streaming

- `createStreamParser(catalog, {disableValidation?})` — returns a
  `V08StreamParser` or `V09StreamParser` based on `catalog.version`.
- `parser.processChunk(chunk: string): ResponsePart[]` — feed one token/chunk;
  returns newly produced parts (text and/or partial/complete A2UI messages).
  Surfaces are emitted as soon as they become renderable; missing children are
  substituted with `loading_*` placeholder components.

### Errors

All errors extend `A2uiError` and carry `details: A2uiErrorDetail[]`:

| Class                   | Raised when …                                   |
| ----------------------- | ----------------------------------------------- |
| `A2uiParseError`        | no/unclosed/empty A2UI block, unfixable JSON    |
| `A2uiValidationError`   | payload violates the JSON schema                |
| `A2uiCatalogError`      | catalog loading/selection problems              |
| `A2uiIntegrityError`    | component-graph integrity failure               |
| `A2uiRecursionError`    | self-reference / circular reference / depth cap |
| `A2uiCompileError`      | compiling/translating an alternative UI format  |

`A2uiCompilationError` additionally carries `rawContent`, `line`, `column`,
`helpMessage`, and `partialResults`.

### Schema modifiers

- `removeStrictValidation(schema)` — removes `additionalProperties: false` /
  `unevaluatedProperties: false` so the schema tolerates extra fields; the
  recommended modifier for LLM-tolerant validation.

### Deprecated

- `A2uiSchemaManager` — a thin alias for `DirectJsonFormat`; use
  `DirectJsonFormat` instead.

## Conformance

`test/conformance/` runs the shared
`conformance/agent/*.yaml` vectors (from the A2UI reference checkout; locate
with the `A2UI_CONFORMANCE_ROOT` env var) that all A2UI agent SDKs are graded
against (schema validation, inference format, parser, streaming parser). Run
it in isolation with:

```bash
pnpm test:conformance
```

## Disclaimer

The sample code is for demonstration. Treat any agent outside your direct
control as untrusted: validate all incoming data and strictly sandbox rendered
content before shipping to production (see the
[Python SDK disclaimer](../../python/a2ui_agent/README.md)).

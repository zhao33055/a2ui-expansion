/*
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * Ported to TypeScript and modified by JasonZhao <heqizhao@aliyun.com>.
 */

// ── Schema document keys ─────────────────────────────────────────────────────

/** A catalog definition (the parsed catalog JSON document). */
export type CatalogSchema = Record<string, unknown>;

export const SERVER_TO_CLIENT_SCHEMA_KEY = 'server_to_client';
export const COMMON_TYPES_SCHEMA_KEY = 'common_types';
export const CATALOG_SCHEMA_KEY = 'catalog';
export const CATALOG_COMPONENTS_KEY = 'components';
export const CATALOG_ID_KEY = 'catalogId';
export const CATALOG_STYLES_KEY = 'styles';
export const SURFACE_ID_KEY = 'surfaceId';

/**
 * Keys whose string values can be safely auto-closed (healed) if fragmented
 * mid-token in a stream. Structural / atomic keys (id, surfaceId, path) are
 * intentionally NOT cuttable.
 */
export const DEFAULT_CUTTABLE_KEYS: ReadonlySet<string> = new Set([
  'literalString',
  'valueString',
  'label',
  'hint',
  'caption',
  'altText',
  'text',
]);

// ── A2UI metadata keys ───────────────────────────────────────────────────────
export const A2UI_CLIENT_CAPABILITIES_KEY = 'a2uiClientCapabilities';
export const SUPPORTED_CATALOG_IDS_KEY = 'supportedCatalogIds';
export const INLINE_CATALOGS_KEY = 'inlineCatalogs';
export const A2UI_CLIENT_DATA_MODEL_KEY = 'a2uiClientDataModel';
export const A2UI_CLIENT_DATA_MODEL_SURFACES_KEY = 'surfaces';

// ── Client-to-server message keys ────────────────────────────────────────────
export const A2UI_ACTIONS_KEY = 'action';
export const A2UI_ERROR_KEY = 'error';

// ── Server-to-client message keys ────────────────────────────────────────────
export const A2UI_BEGIN_RENDERING_KEY = 'beginRendering';
export const A2UI_CREATE_SURFACE_KEY = 'createSurface';
export const A2UI_UPDATE_COMPONENTS_KEY = 'updateComponents';
export const A2UI_UPDATE_DATA_MODEL_KEY = 'updateDataModel';
export const A2UI_DELETE_SURFACE_KEY = 'deleteSurface';

// ── Common fields ────────────────────────────────────────────────────────────
export const A2UI_SURFACE_ID_KEY = 'surfaceId';
export const A2UI_VERSION_KEY = 'version';
export const A2UI_CODE_KEY = 'code';
export const A2UI_MESSAGE_KEY = 'message';

export const BASE_SCHEMA_URL = 'https://a2ui.org/';
export const INLINE_CATALOG_NAME = 'inline';

export const SPECIFICATION_DIR = 'specification';

/** The id of the root component of every component tree. */
export const ROOT_ID = 'root';

/** Base URL prefix used to derive `$id`-style spec resource URIs. */
export const SPEC_BASE_URL = 'https://a2ui.org/specification';

/**
 * Maps a protocol version to the repo-relative paths of its bundled spec
 * schemas. Mirrors `SPEC_VERSION_MAP` in the Python SDK.
 */
export const SPEC_VERSION_MAP: Record<string, Record<string, string>> = {
  '0.8': {
    [SERVER_TO_CLIENT_SCHEMA_KEY]: 'specification/v0_8/json/server_to_client.json',
  },
  '0.9': {
    [SERVER_TO_CLIENT_SCHEMA_KEY]: 'specification/v0_9/json/server_to_client.json',
    [COMMON_TYPES_SCHEMA_KEY]: 'specification/v0_9/json/common_types.json',
  },
  '0.9.1': {
    [SERVER_TO_CLIENT_SCHEMA_KEY]: 'specification/v0_9_1/json/server_to_client.json',
    [COMMON_TYPES_SCHEMA_KEY]: 'specification/v0_9_1/json/common_types.json',
  },
  '1.0': {
    [SERVER_TO_CLIENT_SCHEMA_KEY]: 'specification/v1_0/json/agent_to_renderer.json',
    [COMMON_TYPES_SCHEMA_KEY]: 'specification/v1_0/json/common_types.json',
  },
};

// ── Parser tag markers ───────────────────────────────────────────────────────
export const A2UI_OPEN_TAG = '<a2ui-json>';
export const A2UI_CLOSE_TAG = '</a2ui-json>';

export const A2UI_INFERENCE_OPEN_TAG = '<a2ui>';
export const A2UI_INFERENCE_CLOSE_TAG = '</a2ui>';

export const A2UI_SCHEMA_BLOCK_START = '---BEGIN A2UI JSON SCHEMA---';
export const A2UI_SCHEMA_BLOCK_END = '---END A2UI JSON SCHEMA---';

export const A2UI_EXAMPLES_BLOCK_START = '---BEGIN A2UI EXAMPLES---';
export const A2UI_EXAMPLES_BLOCK_END = '---END A2UI EXAMPLES---';

/** Default workflow rules appended to every generated system prompt. */
export const DEFAULT_WORKFLOW_RULES = `
The generated response MUST follow these rules:
- The response can contain one or more A2UI JSON blocks.
- Each A2UI JSON block MUST be wrapped in \`${A2UI_OPEN_TAG}\` and \`${A2UI_CLOSE_TAG}\` tags.
- Between or around these blocks, you can provide conversational text.
- The JSON part MUST be a single, raw JSON object (usually a list of A2UI messages) and MUST validate against the provided A2UI JSON SCHEMA.
- Top-Down Component Ordering: Within the \`components\` list of a message:
    - The 'root' component MUST be the FIRST element.
    - Parent components MUST appear before their child components.
    This specific ordering allows the streaming parser to yield and render the UI incrementally as it arrives.
`;

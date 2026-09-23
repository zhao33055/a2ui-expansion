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
 */

import {BasicCatalog} from '../../src/basic_catalog/index.js';
import {
  DirectJsonFormat,
  type ClientCapabilities,
} from '../../src/inference_formats/direct_json/index.js';
import {createStreamParser} from '../../src/inference_formats/direct_json/streaming.js';
import {parseResponse} from '../../src/inference_formats/direct_json/parser.js';
import {parseAndFix} from '../../src/parser/payload_fixer.js';
import {hasA2uiParts} from '../../src/parser/parser.js';
import {A2uiCatalog, CatalogConfig} from '../../src/schema/catalog.js';
import type {CatalogSetup} from './types.js';
import {removeStrictValidation} from '../../src/schema/common_modifiers.js';
import {A2uiCatalogProvider} from '../../src/schema/catalog_provider.js';
import {
  INLINE_CATALOGS_KEY,
  SUPPORTED_CATALOG_IDS_KEY,
  type CatalogSchema,
} from '../../src/schema/constants.js';
import {VERSION_0_8, VERSION_0_9} from '../../src/version.js';
import {resolveConformanceRef} from './loader.js';
import type {ConformanceHandlers} from './runner.js';

/** A catalog provider backed by an in-memory schema (for `select_catalog`). */
class MemoryCatalogProvider extends A2uiCatalogProvider {
  constructor(private readonly schema: CatalogSchema) {
    super();
  }

  override load(): CatalogSchema {
    return this.schema;
  }
}

/** Coerce a raw YAML capabilities object into a {@link ClientCapabilities}. */
function toCapabilities(raw: Record<string, unknown> | null | undefined): ClientCapabilities {
  if (!raw) return {};
  const data: Record<string, unknown> = {
    supportedCatalogIds: raw[SUPPORTED_CATALOG_IDS_KEY] ?? raw['supported_catalog_ids'] ?? [],
  };
  const inline = raw[INLINE_CATALOGS_KEY];
  if (Array.isArray(inline)) {
    data[INLINE_CATALOGS_KEY] = inline;
  }
  return data as unknown as ClientCapabilities;
}

/**
 * The conformance handler registry.
 *
 * This is the incremental switch of the harness: as each phase lands, it
 * registers its handlers here and the corresponding YAML vectors flip from
 * `skip` to `pass` without touching the test files themselves.
 *
 * - P2: `selectCatalog` / `loadCatalog` / `generatePrompt`
 * - P3: `parseFull` / `fixPayload` / `hasParts` (added in P3)
 * - P4: `createStreamParser` (added in P4)
 */
export const handlers: ConformanceHandlers = {
  // ── P2: catalog selection ──────────────────────────────────────────────────
  selectCatalog(args: Record<string, unknown>) {
    const supportedCatalogs = (args['supported_catalogs'] ?? []) as Array<Record<string, unknown>>;
    const clientCapabilities = toCapabilities(
      args['client_capabilities'] as Record<string, unknown>,
    );
    const acceptsInlineCatalogs = args['accepts_inline_catalogs'] === true;

    const configs = supportedCatalogs.map(
      catDef => new CatalogConfig(String(catDef['catalogId']), new MemoryCatalogProvider(catDef)),
    );

    const format = new DirectJsonFormat({
      version: VERSION_0_9,
      catalogs: configs,
      acceptsInlineCatalogs,
    });

    const selected = format.getSelectedCatalog(clientCapabilities);
    return {
      catalogId: selected.catalogId,
      catalogSchema: selected.catalogSchema,
    };
  },

  // ── P2: catalog loading (+ schema modifiers) ───────────────────────────────
  loadCatalog(catalogConfigs: Array<{name: string; path: string}>, modifiers: string[]) {
    const schemaModifiers = modifiers.includes('remove_strict_validation')
      ? [(schema: CatalogSchema) => removeStrictValidation(schema) as CatalogSchema]
      : [];

    const configs = catalogConfigs.map(cfg =>
      CatalogConfig.fromPath(cfg.name, resolveConformanceRef(cfg.path)),
    );

    const format = new DirectJsonFormat({
      version: VERSION_0_8,
      catalogs: configs,
      schemaModifiers,
    });

    const selected = format.getSelectedCatalog();
    return {
      catalogSchema: selected.catalogSchema,
      supportedCatalogIds: format.supportedCatalogIds,
    };
  },

  // ── P2: system prompt generation ───────────────────────────────────────────
  generatePrompt(args: Record<string, unknown>): string {
    const version = String(args['version'] ?? VERSION_0_8);
    const examplesPathRaw = args['examples_path'];
    const examplesPath = examplesPathRaw ? resolveConformanceRef(String(examplesPathRaw)) : null;

    const config = BasicCatalog.getConfig(version, examplesPath);
    const acceptsInlineCatalogs = args['accepts_inline_catalogs'] === true;

    const format = new DirectJsonFormat({
      version,
      catalogs: [config],
      acceptsInlineCatalogs,
    });

    return format.generateSystemPrompt({
      roleDescription: String(args['role_description'] ?? ''),
      workflowDescription: String(args['workflow_description'] ?? ''),
      uiDescription: String(args['ui_description'] ?? ''),
      clientUiCapabilities: args['client_ui_capabilities'] as Record<string, unknown> | undefined,
      allowedComponents: args['allowed_components'] as string[] | undefined,
      allowedMessages: args['allowed_messages'] as string[] | undefined,
      includeSchema: args['include_schema'] === true,
      includeExamples: args['include_examples'] === true,
      validateExamples: args['validate_examples'] === true,
    });
  },

  // ── P3: synchronous parser ─────────────────────────────────────────────────
  parseFull(content: string) {
    return parseResponse(content);
  },

  fixPayload(payload: string) {
    return parseAndFix(payload);
  },

  hasParts(content: string): boolean {
    return hasA2uiParts(content);
  },

  // ── P4: streaming parser ───────────────────────────────────────────────────
  createStreamParser(catalog: CatalogSetup, opts?: {disableValidation?: boolean}) {
    const version = String(catalog.version) === VERSION_0_8 ? VERSION_0_8 : VERSION_0_9;
    const a2uiCatalog = A2uiCatalog.fromOptions({
      version,
      name: catalog.name ?? 'conformance',
      s2cSchema: (catalog.s2c_schema ?? {}) as CatalogSchema,
      commonTypesSchema: (catalog.common_types_schema ?? {}) as CatalogSchema,
      catalogSchema: (catalog.catalog_schema ?? {}) as CatalogSchema,
      customCuttableKeys: catalog.custom_cuttable_keys
        ? new Set(catalog.custom_cuttable_keys)
        : null,
    });
    return createStreamParser(a2uiCatalog, {disableValidation: opts?.disableValidation});
  },
};

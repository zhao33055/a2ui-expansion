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

/**
 * Standard A2UI Direct-JSON inference format: coordinates prompt generation
 * and response parsing, and selects/prunes the catalog for the client.
 *
 * Mirrors `a2ui.inference_formats.direct_json.format.DirectJsonFormat`.
 */

import {A2uiCatalogError} from '../../errors.js';
import {InferenceFormat} from '../../inference_format.js';
import type {Parser} from '../../parser/parser.js';
import {A2uiCatalog, CatalogConfig} from '../../schema/catalog.js';
import {
  type CatalogSchema,
  CATALOG_COMPONENTS_KEY,
  INLINE_CATALOG_NAME,
  INLINE_CATALOGS_KEY,
  SPEC_VERSION_MAP,
} from '../../schema/constants.js';
import {loadFromBundledResource} from '../../schema/spec_loader.js';
import {DirectJsonPromptGenerator} from './prompt_generator.js';
import {DirectJsonParser} from './parser.js';

export type SchemaModifier = (schema: CatalogSchema) => CatalogSchema;

/** A client-declared catalog selection. */
export interface ClientCapabilities {
  /** Catalog ids the client supports, in priority order. */
  supportedCatalogIds?: string[];
  /** Inline catalog definitions to merge onto a base catalog. */
  inlineCatalogs?: CatalogSchema[];
}

export interface DirectJsonFormatOptions {
  /** The A2UI protocol specification version (e.g. `"0.9"`). */
  version: string;
  /** Optional list of catalog configurations. */
  catalogs?: CatalogConfig[];
  /** Whether inline catalog definitions are accepted from the client. */
  acceptsInlineCatalogs?: boolean;
  /** Optional schema modifier functions to post-process loaded schemas. */
  schemaModifiers?: SchemaModifier[];
  /** Optional set of enabled experimental feature flags. */
  experiments?: ReadonlySet<string>;
}

/**
 * Manages standard A2UI JSON schema responses and prompt injection
 * (Direct JSON Format).
 */
export class DirectJsonFormat extends InferenceFormat {
  readonly experiments: ReadonlySet<string>;

  private readonly version: string;
  private readonly acceptsInlineCatalogs: boolean;
  private readonly schemaModifiers: SchemaModifier[];

  private s2cSchema: CatalogSchema = {};
  private commonTypesSchema: CatalogSchema = {};
  private supportedCatalogs: A2uiCatalog[] = [];
  private readonly catalogExamplePaths: Record<string, string> = {};

  private _promptGenerator?: DirectJsonPromptGenerator;
  private _parser?: DirectJsonParser;

  constructor(options: DirectJsonFormatOptions) {
    super();
    this.version = options.version;
    this.acceptsInlineCatalogs = options.acceptsInlineCatalogs ?? false;
    this.schemaModifiers = options.schemaModifiers ?? [];
    this.experiments = options.experiments ?? new Set<string>();
    this.loadSchemas(options.version, options.catalogs ?? []);
  }

  /** The prompt generator configured for this Direct JSON format. */
  get promptGenerator(): DirectJsonPromptGenerator {
    if (!this._promptGenerator) {
      this._promptGenerator = new DirectJsonPromptGenerator(this);
    }
    return this._promptGenerator;
  }

  /** The parser configured for this Direct JSON format. */
  get parser(): Parser {
    if (!this._parser) {
      if (this.supportedCatalogs.length === 0) {
        throw new A2uiCatalogError('No supported catalogs configured for the Direct JSON format.');
      }
      const defaultCatalog = this.supportedCatalogs[0];
      this._parser = new DirectJsonParser(defaultCatalog);
    }
    return this._parser;
  }

  get supportsStreaming(): boolean {
    return this.parser.supportsStreaming;
  }

  /** Whether this format accepts inline catalog definitions. */
  get acceptsInlineCatalogsFlag(): boolean {
    return this.acceptsInlineCatalogs;
  }

  /** A list of catalog ids supported by this format. */
  get supportedCatalogIds(): string[] {
    return this.supportedCatalogs.map(c => c.catalogId);
  }

  /** The supported catalogs (read-only view), for prompt generation. */
  get supportedCatalogsList(): readonly A2uiCatalog[] {
    return this.supportedCatalogs;
  }

  private applyModifiers(schema: CatalogSchema): CatalogSchema {
    let result = schema;
    for (const modifier of this.schemaModifiers) {
      result = modifier(result);
    }
    return result;
  }

  private loadSchemas(version: string, catalogs: CatalogConfig[]): void {
    if (!(version in SPEC_VERSION_MAP)) {
      throw new A2uiCatalogError(
        `Unknown A2UI specification version: ${version}. ` +
          `Supported: ${Object.keys(SPEC_VERSION_MAP).join(', ')}`,
      );
    }

    // Server-to-client and common-types schemas.
    this.s2cSchema = this.applyModifiers(
      loadFromBundledResource(version, 'server_to_client') as CatalogSchema,
    );
    this.commonTypesSchema = this.applyModifiers(
      (loadFromBundledResource(version, 'common_types') as CatalogSchema) ?? {},
    );

    // Catalogs.
    for (const config of catalogs) {
      const catalogSchema = this.applyModifiers(config.provider.load());
      const catalog = A2uiCatalog.fromOptions({
        version,
        name: config.name,
        catalogSchema,
        s2cSchema: this.s2cSchema,
        commonTypesSchema: this.commonTypesSchema,
        customCuttableKeys: config.customCuttableKeys,
        experiments: this.experiments,
      });
      this.supportedCatalogs.push(catalog);
      if (config.examplesPath) {
        this.catalogExamplePaths[catalog.catalogId] = config.examplesPath;
      }
    }
  }

  /**
   * Selects the component catalog based on client capabilities.
   *
   * Selection priority:
   * 1. If inline catalogs are provided (and accepted), their components are
   *    merged on top of a base catalog. The base is determined by
   *    `supportedCatalogIds` (if any) or the agent's default catalog.
   * 2. If only `supportedCatalogIds` is provided, pick the first mutually
   *    supported catalog.
   * 3. Fallback to the first agent-supported catalog.
   */
  selectCatalog(clientUiCapabilities?: ClientCapabilities | null): A2uiCatalog {
    if (this.supportedCatalogs.length === 0) {
      throw new A2uiCatalogError('No supported catalogs found.');
    }

    if (!clientUiCapabilities) {
      return this.supportedCatalogs[0];
    }

    const inlineCatalogs = clientUiCapabilities.inlineCatalogs ?? [];
    const clientSupportedCatalogIds = clientUiCapabilities.supportedCatalogIds ?? [];

    if (!this.acceptsInlineCatalogs && inlineCatalogs.length > 0) {
      throw new A2uiCatalogError(
        `Inline catalog '${INLINE_CATALOGS_KEY}' is provided in client UI ` +
          'capabilities. However, the agent does not accept inline catalogs.',
      );
    }

    if (inlineCatalogs.length > 0) {
      // Determine the base catalog: use supportedCatalogIds if provided,
      // otherwise fall back to the agent's default catalog.
      let baseCatalog = this.supportedCatalogs[0];
      if (clientSupportedCatalogIds.length > 0) {
        const byId = new Map(this.supportedCatalogs.map(c => [c.catalogId, c]));
        for (const id of clientSupportedCatalogIds) {
          const match = byId.get(id);
          if (match) {
            baseCatalog = match;
            break;
          }
        }
      }

      const mergedSchema = structuredClone(baseCatalog.catalogSchema);
      const mergedComponents =
        (mergedSchema[CATALOG_COMPONENTS_KEY] as Record<string, unknown>) ?? {};
      mergedSchema[CATALOG_COMPONENTS_KEY] = mergedComponents;
      for (const inline of inlineCatalogs) {
        const inlineComponents = (inline[CATALOG_COMPONENTS_KEY] as Record<string, unknown>) ?? {};
        Object.assign(mergedComponents, inlineComponents);
      }

      return A2uiCatalog.fromOptions({
        version: this.version,
        name: INLINE_CATALOG_NAME,
        catalogSchema: mergedSchema,
        s2cSchema: this.s2cSchema,
        commonTypesSchema: this.commonTypesSchema,
        experiments: this.experiments,
      });
    }

    if (clientSupportedCatalogIds.length === 0) {
      return this.supportedCatalogs[0];
    }

    const byId = new Map(this.supportedCatalogs.map(c => [c.catalogId, c]));
    for (const id of clientSupportedCatalogIds) {
      const match = byId.get(id);
      if (match) return match;
    }

    throw new A2uiCatalogError(
      'No client-supported catalog found on the agent side. Agent-supported ' +
        `catalogs are: ${this.supportedCatalogs.map(c => c.catalogId).join(', ')}`,
    );
  }

  /**
   * Selects and prunes the catalog according to client capabilities and
   * restrictions.
   */
  getSelectedCatalog(
    clientUiCapabilities?: ClientCapabilities | null,
    allowedComponents?: string[] | null,
    allowedMessages?: string[] | null,
  ): A2uiCatalog {
    const catalog = this.selectCatalog(clientUiCapabilities);
    return catalog.withPruning(allowedComponents ?? null, allowedMessages ?? null);
  }

  /**
   * Loads and optionally validates few-shot examples for the specified catalog.
   */
  loadExamples(catalog: A2uiCatalog, validate = false): string {
    const examplePath = this.catalogExamplePaths[catalog.catalogId];
    if (examplePath) {
      return catalog.loadExamples(examplePath, validate);
    }
    return '';
  }
}

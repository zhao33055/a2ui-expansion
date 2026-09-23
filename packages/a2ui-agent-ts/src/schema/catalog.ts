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
 * Catalog loading, pruning, and LLM-instruction rendering.
 *
 * Mirrors `a2ui.schema.catalog` (Python): a `CatalogConfig` knows how to load
 * the catalog schema via a provider; an `A2uiCatalog` bundles the s2c /
 * common-types / catalog schemas and can prune them and render them as prompt
 * instructions.
 */

import {globSync, readFileSync, statSync} from 'node:fs';
import path from 'node:path';

import {A2uiCatalogError} from '../errors.js';
import {
  A2UI_SCHEMA_BLOCK_END,
  A2UI_SCHEMA_BLOCK_START,
  CATALOG_COMPONENTS_KEY,
  CATALOG_ID_KEY,
  DEFAULT_CUTTABLE_KEYS,
  SERVER_TO_CLIENT_SCHEMA_KEY,
  COMMON_TYPES_SCHEMA_KEY,
  type CatalogSchema,
} from './constants.js';
import {VERSION_0_8} from '../version.js';
import {A2uiCatalogProvider} from './catalog_provider.js';
import {loadFromBundledResource} from './spec_loader.js';
import {A2uiValidator, type ValidationConfig} from './validator.js';

/**
 * Configuration for a catalog of components: a provider that loads the schema,
 * plus an optional examples glob and custom cuttable keys.
 */
export class CatalogConfig {
  constructor(
    readonly name: string,
    readonly provider: A2uiCatalogProvider,
    readonly examplesPath: string | null = null,
    readonly customCuttableKeys: ReadonlySet<string> | null = null,
  ) {}

  /** Returns a CatalogConfig that loads from a local path or `file://` URI. */
  static fromPath(
    name: string,
    catalogPath: string,
    examplesPath: string | null = null,
    customCuttableKeys: ReadonlySet<string> | null = null,
  ): CatalogConfig {
    const provider = A2uiCatalogProvider.fromUrl(catalogPath);
    return new CatalogConfig(name, provider, resolveExamplesPath(examplesPath), customCuttableKeys);
  }
}

function resolveExamplesPath(p: string | null): string | null {
  if (!p) return null;
  // For P1 only local paths / globs are supported.
  return p;
}

// ── Pruning helpers ──────────────────────────────────────────────────────────

/** Recursively collects all `$ref` string values from a JSON object. */
function collectRefs(obj: unknown, out: Set<string> = new Set()): Set<string> {
  if (Array.isArray(obj)) {
    for (const item of obj) collectRefs(item, out);
  } else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (k === '$ref' && typeof v === 'string') out.add(v);
      else collectRefs(v, out);
    }
  }
  return out;
}

/**
 * Prunes definitions not reachable from the given roots via internal
 * `#/$defs/...` references.
 */
function pruneDefsByReachability(
  defs: Record<string, unknown>,
  rootDefNames: string[],
  internalRefPrefix = '#/$defs/',
): Record<string, unknown> {
  const visited = new Set<string>();
  const queue: string[] = [...rootDefNames];
  while (queue.length > 0) {
    const defName = queue.shift() as string;
    if (defName in defs && !visited.has(defName)) {
      visited.add(defName);
      for (const ref of collectRefs(defs[defName])) {
        if (ref.startsWith(internalRefPrefix)) {
          queue.push(ref.split(internalRefPrefix).pop() as string);
        }
      }
    }
  }
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(defs)) {
    if (visited.has(k)) result[k] = v;
  }
  return result;
}

// ── The catalog ──────────────────────────────────────────────────────────────

export interface A2uiCatalogOptions {
  version: string;
  name: string;
  s2cSchema: CatalogSchema;
  commonTypesSchema: CatalogSchema;
  catalogSchema: CatalogSchema;
  customCuttableKeys?: ReadonlySet<string> | null;
  experiments?: ReadonlySet<string> | null;
}

/**
 * A processed component catalog with its schemas.
 *
 * Instances are immutable; pruning methods return new catalogs. The validator
 * is memoized per instance (rebuilt only once).
 */
export class A2uiCatalog {
  readonly version: string;
  readonly name: string;
  readonly s2cSchema: CatalogSchema;
  readonly commonTypesSchema: CatalogSchema;
  readonly catalogSchema: CatalogSchema;
  readonly customCuttableKeys: ReadonlySet<string> | null;
  readonly experiments: ReadonlySet<string> | null;

  private _validator?: A2uiValidator;

  private constructor(opts: A2uiCatalogOptions) {
    this.version = opts.version;
    this.name = opts.name;
    this.s2cSchema = opts.s2cSchema;
    this.commonTypesSchema = opts.commonTypesSchema;
    this.catalogSchema = opts.catalogSchema;
    this.customCuttableKeys = opts.customCuttableKeys ?? null;
    this.experiments = opts.experiments ?? null;
  }

  /**
   * Constructs an A2uiCatalog directly from raw schema options (used by the
   * inference formats to build inline/merged catalogs).
   */
  static fromOptions(opts: A2uiCatalogOptions): A2uiCatalog {
    return new A2uiCatalog(opts);
  }

  private clone(partial: Partial<A2uiCatalogOptions>): A2uiCatalog {
    return new A2uiCatalog({
      version: this.version,
      name: this.name,
      s2cSchema: this.s2cSchema,
      commonTypesSchema: this.commonTypesSchema,
      catalogSchema: this.catalogSchema,
      customCuttableKeys: this.customCuttableKeys,
      experiments: this.experiments,
      ...partial,
    });
  }

  /** Constructs an A2uiCatalog from a CatalogConfig, loading bundled s2c/common schemas. */
  static fromConfig(config: CatalogConfig, version = '0.9.1'): A2uiCatalog {
    const s2cSchema = loadFromBundledResource(version, SERVER_TO_CLIENT_SCHEMA_KEY);
    const commonTypesSchema = loadFromBundledResource(version, COMMON_TYPES_SCHEMA_KEY);
    const catalogSchema = config.provider.load();
    return new A2uiCatalog({
      version,
      name: config.name,
      catalogSchema,
      s2cSchema,
      commonTypesSchema,
      customCuttableKeys: config.customCuttableKeys,
    });
  }

  /** Constructs an A2uiCatalog from a JSON file path (name defaults to the basename). */
  static fromJsonFile(p: string, name: string | null = null, version = '0.9.1'): A2uiCatalog {
    const catalogName = name ?? path.basename(p).replace(/\.json$/, '');
    const config = CatalogConfig.fromPath(catalogName, p);
    return A2uiCatalog.fromConfig(config, version);
  }

  /** The cuttable keys, falling back to the default set. */
  get cuttableKeys(): ReadonlySet<string> {
    return this.customCuttableKeys ?? DEFAULT_CUTTABLE_KEYS;
  }

  /** The catalogId declared in the catalog schema. */
  get catalogId(): string {
    const val = this.catalogSchema[CATALOG_ID_KEY];
    if (val === undefined) {
      throw new A2uiCatalogError(`Catalog '${this.name}' missing catalogId`);
    }
    if (typeof val !== 'string') {
      throw new A2uiCatalogError(`Catalog '${this.name}' catalogId is not a string`);
    }
    return val;
  }

  /** The memoized validator for this catalog. */
  get validator(): A2uiValidator {
    if (!this._validator) {
      this._validator = new A2uiValidator(this);
    }
    return this._validator;
  }

  /** Convenience: validates a payload with this catalog's validator. */
  validate(a2uiJson: Record<string, unknown> | unknown[], config: ValidationConfig = {}): void {
    this.validator.validate(a2uiJson, config);
  }

  /** Returns a catalog with only the allowed components (and pruned common types). */
  private withPrunedComponents(allowedComponents: string[]): A2uiCatalog {
    if (allowedComponents.length === 0) return this;
    const allowed = new Set(allowedComponents);
    const schemaCopy: CatalogSchema = structuredClone(this.catalogSchema);

    if (isRecord(schemaCopy[CATALOG_COMPONENTS_KEY])) {
      const allComps = schemaCopy[CATALOG_COMPONENTS_KEY] as Record<string, unknown>;
      const filtered: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(allComps)) {
        if (allowed.has(k)) filtered[k] = v;
      }
      schemaCopy[CATALOG_COMPONENTS_KEY] = filtered;
    }

    // Filter anyComponent.oneOf.
    const defs = schemaCopy['$defs'];
    if (isRecord(defs) && isRecord(defs['anyComponent'])) {
      const anyComp = defs['anyComponent'] as Record<string, unknown>;
      if (Array.isArray(anyComp['oneOf'])) {
        const filteredOneOf: unknown[] = [];
        for (const item of anyComp['oneOf']) {
          if (
            isRecord(item) &&
            typeof item['$ref'] === 'string' &&
            (item['$ref'] as string).startsWith(`#/${CATALOG_COMPONENTS_KEY}/`)
          ) {
            const compName = (item['$ref'] as string).split('/').pop();
            if (allowed.has(compName as string)) filteredOneOf.push(item);
          }
        }
        anyComp['oneOf'] = filteredOneOf;
      }
    }

    return this.clone({catalogSchema: schemaCopy});
  }

  /** Returns a catalog with only the allowed messages in the s2c schema. */
  private withPrunedMessages(allowedMessages: string[]): A2uiCatalog {
    if (allowedMessages.length === 0) return this;
    const allowed = new Set(allowedMessages);
    const s2cCopy: CatalogSchema = structuredClone(this.s2cSchema);

    if (this.version === VERSION_0_8) {
      if (isRecord(s2cCopy['properties'])) {
        s2cCopy['properties'] = pruneDefsByReachability(
          s2cCopy['properties'] as Record<string, unknown>,
          allowedMessages,
          '#/properties/',
        );
      }
    } else {
      if (Array.isArray(s2cCopy['oneOf'])) {
        s2cCopy['oneOf'] = (s2cCopy['oneOf'] as unknown[]).filter(
          item =>
            isRecord(item) &&
            typeof item['$ref'] === 'string' &&
            (item['$ref'] as string).startsWith('#/$defs/') &&
            allowed.has((item['$ref'] as string).split('/').pop() as string),
        );
      }
      if (isRecord(s2cCopy['$defs'])) {
        s2cCopy['$defs'] = pruneDefsByReachability(
          s2cCopy['$defs'] as Record<string, unknown>,
          allowedMessages,
        );
      }
    }

    return this.clone({s2cSchema: s2cCopy});
  }

  /** Returns a catalog with unused common types pruned from the schema. */
  private withPrunedCommonTypes(): A2uiCatalog {
    const common = this.commonTypesSchema;
    if (!common || !isRecord(common['$defs'])) return this;

    const externalRefs = collectRefs(this.catalogSchema);
    collectRefs(this.s2cSchema, externalRefs);
    const rootCommonTypes: string[] = [];
    for (const ref of externalRefs) {
      if (ref.includes('common_types.json#/$defs/')) {
        rootCommonTypes.push(ref.split('#/$defs/').pop() as string);
      }
    }

    const newCommon: CatalogSchema = structuredClone(common);
    newCommon['$defs'] = pruneDefsByReachability(
      newCommon['$defs'] as Record<string, unknown>,
      rootCommonTypes,
    );
    return this.clone({commonTypesSchema: newCommon});
  }

  /**
   * Returns a new catalog with pruned components and messages.
   *
   * @param allowedComponents - Component names to keep.
   * @param allowedMessages - Message names to keep in the s2c schema.
   */
  withPruning(
    allowedComponents: string[] | null = null,
    allowedMessages: string[] | null = null,
  ): A2uiCatalog {
    const prunedComponents =
      allowedComponents && allowedComponents.length > 0
        ? this.withPrunedComponents(allowedComponents)
        : this;
    const prunedMessages =
      allowedMessages && allowedMessages.length > 0
        ? prunedComponents.withPrunedMessages(allowedMessages)
        : prunedComponents;
    return prunedMessages.withPrunedCommonTypes();
  }

  /** Renders the catalog and its schemas as LLM instructions (a schema block). */
  renderAsLlmInstructions(): string {
    const parts: string[] = [A2UI_SCHEMA_BLOCK_START];

    const s2cStr =
      this.s2cSchema && Object.keys(this.s2cSchema).length > 0
        ? JSON.stringify(this.s2cSchema)
        : '{}';
    parts.push(`### Server To Client Schema:\n${s2cStr}`);

    if (
      this.commonTypesSchema &&
      isRecord(this.commonTypesSchema['$defs']) &&
      Object.keys(this.commonTypesSchema['$defs'] as object).length > 0
    ) {
      parts.push(`### Common Types Schema:\n${JSON.stringify(this.commonTypesSchema)}`);
    }

    parts.push(`### Catalog Schema:\n${JSON.stringify(this.catalogSchema)}`);
    parts.push(A2UI_SCHEMA_BLOCK_END);
    return parts.join('\n\n');
  }

  /**
   * Loads and concatenates examples from a directory or glob pattern into a
   * single prompt block.
   */
  loadExamples(p: string | null, validate = false): string {
    if (!p) return '';
    let pattern: string;
    if (statSync(p).isDirectory()) {
      pattern = path.join(p, '*.json');
    } else {
      pattern = p;
    }

    const matched = globSync(pattern).sort();
    if (matched.length === 0) return '';

    const merged: string[] = [];
    for (const fullPath of matched) {
      if (!statSync(fullPath).isFile()) continue;
      const basename = path.basename(fullPath, path.extname(fullPath));
      const content = readTextFile(fullPath);
      if (validate) {
        this.validateExample(fullPath, content);
      }
      merged.push(`---BEGIN ${basename}---\n${content}\n---END ${basename}---`);
    }
    return merged.length > 0 ? merged.join('\n\n') : '';
  }

  private validateExample(fullPath: string, content: string): void {
    try {
      const data = JSON.parse(content) as Record<string, unknown> | unknown[];
      this.validate(data);
    } catch (e) {
      throw new A2uiCatalogError(
        `Failed to validate example ${fullPath}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function readTextFile(p: string): string {
  return readFileSync(p, 'utf-8');
}

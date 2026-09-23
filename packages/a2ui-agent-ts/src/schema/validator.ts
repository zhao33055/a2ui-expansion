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
 * The A2UI payload validation kernel.
 *
 * Validates a server-to-client message payload (a single envelope object or a
 * list of them) against the JSON Schema (Draft 2020-12) built from the catalog,
 * then runs component-graph integrity and recursion/path checks.
 *
 * Mirrors Python's `A2uiValidatorWrapperV10` (jsonschema + core integrity
 * checks) which is the engine used for the v0.9.1 dynamic catalog.
 */

import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

import type {A2uiErrorDetail} from '../errors.js';
import {A2uiValidationError} from '../errors.js';
import type {A2uiCatalog} from './catalog.js';
import {
  A2UI_CREATE_SURFACE_KEY,
  A2UI_UPDATE_COMPONENTS_KEY,
  CATALOG_COMPONENTS_KEY,
  type CatalogSchema,
} from './constants.js';
import {
  extractRefFields,
  validateComponentIntegrity,
  validateRecursionAndPaths,
  type RefFieldsMap,
} from './integrity.js';

const JSON_SCHEMA_DRAFT_2020_12 = 'https://json-schema.org/draft/2020-12/schema';
const CATALOG_SCHEMA_FILE = 'catalog.json';

export interface ValidationConfig {
  /** Allow components that reference ids not present in the payload. */
  allowDanglingReferences?: boolean;
  /** Allow a payload whose component tree lacks the root component. */
  allowMissingRoot?: boolean;
  /** Allow components unreachable from the root. */
  allowOrphanComponents?: boolean;
}

/** Strict validation: no orphan/dangling/missing-root tolerance. */
export const STRICT_VALIDATION: ValidationConfig = {};

/** Relaxed validation: tolerates incremental-update artifacts. */
export const RELAXED_VALIDATION: ValidationConfig = {
  allowOrphanComponents: true,
  allowDanglingReferences: true,
  allowMissingRoot: true,
};

type AjvError = {
  keyword: string;
  instancePath: string;
  message: string;
  params?: Record<string, unknown>;
  errors?: AjvError[];
};

/** Resolves a relative ref against a base URI (simplified RFC 3986, file-URL safe). */
function resolveUri(base: string, ref: string): string {
  if (!base) return ref;
  const slash = base.lastIndexOf('/');
  if (slash === -1) return ref;
  return `${base.slice(0, slash + 1)}${ref}`;
}

/** Maps an AJV keyword to the A2UI error-code vocabulary. */
function codeFor(keyword: string): string {
  switch (keyword) {
    case 'required':
      return 'missing_field';
    case 'type':
      return 'type_mismatch';
    case 'additionalProperties':
    case 'unevaluatedProperties':
      return 'extra_field';
    default:
      return 'invalid_value';
  }
}

/** Flattens an AJV error (and anyOf/oneOf/allOf children) into detail rows. */
function flattenErrors(err: AjvError, details: A2uiErrorDetail[], prefix: string): void {
  const path = prefix + (err.instancePath || '');
  // Compose a readable message for union failures that lack one.
  let message = err.message;
  if (!message) {
    message =
      err.keyword === 'required'
        ? `missing required field '${(err.params as {missingProperty?: string})?.missingProperty ?? ''}'`
        : err.keyword;
  }
  details.push({path, code: codeFor(err.keyword), message});
  if (Array.isArray(err.errors)) {
    for (const sub of err.errors) {
      flattenErrors(sub, details, prefix);
    }
  }
}

/**
 * The JSON-Schema + integrity validation engine for v0.9+ dynamic catalogs.
 */
class A2uiValidatorV10 {
  private readonly catalog: A2uiCatalog;
  private readonly refFieldsMap: RefFieldsMap;
  private readonly arrayValidator: (messages: unknown[]) => boolean;

  constructor(catalog: A2uiCatalog, refFieldsMap: RefFieldsMap) {
    this.catalog = catalog;
    this.refFieldsMap = refFieldsMap;
    const s2c = this.catalog.s2cSchema as CatalogSchema;
    const common = this.catalog.commonTypesSchema as CatalogSchema;
    const cat = this.catalog.catalogSchema;

    const ajv = new Ajv({strict: false, allErrors: true, allowUnionTypes: true});
    addFormats(ajv);

    const s2cId = (s2c['$id'] as string | undefined) ?? '';
    const commonId = (common['$id'] as string | undefined) ?? '';
    const catId = typeof cat['$id'] === 'string' ? (cat['$id'] as string) : '';

    const seenKeys = new Set<string>();
    const add = (schema: CatalogSchema, key: string): void => {
      // Dedupe by key only: the same document may legitimately be registered
      // under several keys (its own $id plus the relative names other docs use
      // to reach it), which is exactly what the Python `Registry` does.
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      ajv.addSchema(schema, key);
    };

    add(s2c, s2cId);
    if (common) add(common, commonId);
    const catDoc: CatalogSchema = cat ? {...cat, $schema: JSON_SCHEMA_DRAFT_2020_12} : {};
    if (cat && catId) add(catDoc, catId);
    // The bare relative name used verbatim in a schema (`catalog.json`), plus
    // the name resolved against the s2c's own base. Both point at the catalog.
    if (cat) {
      add(catDoc, CATALOG_SCHEMA_FILE);
      if (s2cId) add(catDoc, resolveUri(s2cId, CATALOG_SCHEMA_FILE));
    }
    // The catalog refs `common_types.json` relative to the catalog's base.
    if (common && catId) add(common, resolveUri(catId, 'common_types.json'));

    this.arrayValidator = ajv.compile({
      $schema: JSON_SCHEMA_DRAFT_2020_12,
      type: 'array',
      items: {$ref: s2cId || CATALOG_SCHEMA_FILE},
    });
  }

  validate(a2uiJson: Record<string, unknown> | unknown[], config: ValidationConfig): void {
    const messages = Array.isArray(a2uiJson) ? a2uiJson : [a2uiJson];
    const ok = this.arrayValidator(messages as unknown[]);
    const errors: AjvError[] = ok
      ? []
      : ((this.arrayValidator as {errors?: AjvError[]}).errors ?? []);
    if (errors && errors.length > 0) {
      const details: A2uiErrorDetail[] = [];
      for (const err of errors as AjvError[]) {
        flattenErrors(err, details, 'messages');
      }
      throw new A2uiValidationError(
        `Validation failed: ${details[0]?.message ?? 'invalid payload'}`,
        details,
      );
    }

    // Component graph integrity. Components are grouped per message so that a
    // component id re-defined in a later message is treated as an update, not
    // a duplicate, while the global id set still spans the whole payload.
    const componentLists: Record<string, unknown>[][] = [];
    for (const message of messages) {
      if (!isPlainObject(message)) continue;
      const create = message[A2UI_CREATE_SURFACE_KEY];
      const update = message[A2UI_UPDATE_COMPONENTS_KEY];
      if (isPlainObject(create) && Array.isArray(create[CATALOG_COMPONENTS_KEY])) {
        componentLists.push(create[CATALOG_COMPONENTS_KEY] as Record<string, unknown>[]);
      } else if (isPlainObject(update) && Array.isArray(update[CATALOG_COMPONENTS_KEY])) {
        componentLists.push(update[CATALOG_COMPONENTS_KEY] as Record<string, unknown>[]);
      }
    }

    if (componentLists.length > 0) {
      const hasCreate = messages.some(m => isPlainObject(m) && A2UI_CREATE_SURFACE_KEY in m);
      const allowMissingRoot = config.allowMissingRoot || !hasCreate;
      validateComponentIntegrity(componentLists, this.refFieldsMap, {
        allowDanglingReferences: config.allowDanglingReferences,
        allowMissingRoot,
      });
    }

    validateRecursionAndPaths(messages as unknown);
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * The public, version-aware validator facade.
 *
 * Constructs the JSON-Schema registry once per catalog and reuses it across
 * `validate()` calls.
 */
export class A2uiValidator {
  readonly version: string;
  private readonly engine: A2uiValidatorV10;

  constructor(catalog: A2uiCatalog) {
    this.version = catalog.version;
    this.engine = new A2uiValidatorV10(catalog, extractRefFields(catalog.catalogSchema));
  }

  /**
   * Validates the structure, integrity, and topology of an A2UI payload.
   *
   * @param a2uiJson - The payload: a single envelope object or a list of them.
   * @param config - Constraint settings (defaults to {@link STRICT_VALIDATION}).
   * @throws {A2uiValidationError} on a schema violation.
   * @throws {A2uiIntegrityError} on a graph-integrity violation.
   * @throws {A2uiRecursionError} when recursion/depth limits are exceeded.
   */
  validate(
    a2uiJson: Record<string, unknown> | unknown[],
    config: ValidationConfig = STRICT_VALIDATION,
  ): void {
    this.engine.validate(a2uiJson, config);
  }
}

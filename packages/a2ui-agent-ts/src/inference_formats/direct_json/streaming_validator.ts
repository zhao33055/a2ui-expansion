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
 * Schema-only validator used by the streaming parser.
 *
 * The streaming parser validates each fully-parsed (or sniffed) message as it
 * arrives. Unlike the full {@link A2uiValidator}, it performs **JSON-Schema
 * validation only** (no component-graph integrity or recursion checks — those
 * are driven directly by {@link analyzeTopology} in {@link yieldReachable}).
 *
 * - v0.8: the s2c schema's `component` field is `additionalProperties: true`,
 *   so the catalog's per-component schemas are injected into it (mirroring
 *   `validator_v08._inject_additional_properties`) to catch required-field and
 *   type violations inside component payloads.
 * - v0.9: the s2c schema `oneOf`-references the catalog through `catalog.json`,
 *   so the s2c / common-types / catalog documents are registered by id.
 *
 * A schema violation always raises {@link A2uiValidationError} (message begins
 * with `"Validation failed"`), regardless of the caller's strict/relaxed intent.
 */

import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

import {A2uiValidationError} from '../../errors.js';
import {VERSION_0_8} from '../../version.js';
import type {A2uiCatalog} from '../../schema/catalog.js';
import {
  CATALOG_COMPONENTS_KEY,
  CATALOG_STYLES_KEY,
  type CatalogSchema,
} from '../../schema/constants.js';

const JSON_SCHEMA_DRAFT_2020_12 = 'https://json-schema.org/draft/2020-12/schema';
const CATALOG_SCHEMA_FILE = 'catalog.json';

type Json = unknown;

/** Resolves a relative ref against a base URI (simplified, file-URL safe). */
function resolveUri(base: string, ref: string): string {
  if (!base) return ref;
  const slash = base.lastIndexOf('/');
  if (slash === -1) return ref;
  return `${base.slice(0, slash + 1)}${ref}`;
}

function isRecord(v: Json): v is Record<string, Json> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Recursively injects `sourceProperties` (the catalog's `components` /
 * `styles` maps) into every schema node whose key matches and which has
 * `additionalProperties: true`, setting `additionalProperties: false` so the
 * injected component schemas are enforced. Mirrors Python
 * `_inject_additional_properties`.
 */
function injectAdditionalProperties(
  schema: Json,
  sourceProperties: Record<string, CatalogSchema>,
): CatalogSchema {
  const inject = (obj: Json): Json => {
    if (isRecord(obj)) {
      const out: Record<string, Json> = {};
      for (const [k, v] of Object.entries(obj)) {
        if (isRecord(v) && v['additionalProperties'] === true) {
          if (k in sourceProperties) {
            const node: CatalogSchema = {...v};
            node['additionalProperties'] = false;
            node['properties'] = {
              ...(isRecord(node['properties']) ? node['properties'] : {}),
              ...sourceProperties[k],
            };
            out[k] = node;
          } else {
            out[k] = inject(v);
          }
        } else {
          out[k] = inject(v);
        }
      }
      return out;
    }
    if (Array.isArray(obj)) return obj.map(inject);
    return obj;
  };
  return inject(schema) as CatalogSchema;
}

/**
 * A minimal validator exposing `validate(message)` that throws
 * {@link A2uiValidationError} on a schema violation.
 */
export class StreamSchemaValidator {
  private readonly compile: (messages: unknown[]) => boolean;

  constructor(catalog: A2uiCatalog) {
    const ajv = new Ajv({strict: false, allErrors: true, allowUnionTypes: true});
    addFormats(ajv);
    const s2c = catalog.s2cSchema as CatalogSchema;
    const common = catalog.commonTypesSchema as CatalogSchema;
    const cat = catalog.catalogSchema;

    const s2cId = (s2c['$id'] as string | undefined) ?? '';

    if (catalog.version === VERSION_0_8) {
      // Inject the catalog component/styles schemas into the v0.8 s2c schema.
      const sourceProperties: Record<string, CatalogSchema> = {};
      if (isRecord(cat) && cat[CATALOG_COMPONENTS_KEY] !== undefined) {
        sourceProperties['component'] = cat[CATALOG_COMPONENTS_KEY] as CatalogSchema;
      }
      if (isRecord(cat) && cat[CATALOG_STYLES_KEY] !== undefined) {
        sourceProperties[CATALOG_STYLES_KEY] = cat[CATALOG_STYLES_KEY] as CatalogSchema;
      }
      const injected = injectAdditionalProperties(s2c, sourceProperties);
      this.compile = ajv.compile({
        $schema: JSON_SCHEMA_DRAFT_2020_12,
        type: 'array',
        items: injected,
      });
      return;
    }

    // v0.9+: register s2c / common / catalog by id and reference s2c from the
    // array wrapper. Mirrors the A2uiValidator registry setup.
    const commonId = (common['$id'] as string | undefined) ?? '';
    const catId = typeof cat['$id'] === 'string' ? (cat['$id'] as string) : '';

    const seenKeys = new Set<string>();
    const add = (schema: CatalogSchema, key: string): void => {
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      ajv.addSchema(schema, key);
    };

    add(s2c, s2cId);
    if (common) add(common, commonId);
    const catDoc: CatalogSchema = isRecord(cat) ? {...cat, $schema: JSON_SCHEMA_DRAFT_2020_12} : {};
    // The s2c schema's updateComponents branch refs `catalog.json#/$defs/anyComponent`,
    // which AJV resolves eagerly at compile time (unlike Python's lazy `referencing`).
    // A test catalog may omit that fragment (e.g. `components: {}`), in which case we
    // synthesize a permissive definition so the ref resolves regardless of message kind.
    const catDefs = isRecord(catDoc['$defs'])
      ? (catDoc['$defs'] as Record<string, CatalogSchema>)
      : {};
    if (!isRecord(catDefs['anyComponent'])) {
      catDoc['$defs'] = {
        ...catDefs,
        anyComponent: {type: 'object', additionalProperties: true},
      };
    }
    if (isRecord(cat) && catId) add(catDoc, catId);
    if (isRecord(cat)) {
      add(catDoc, CATALOG_SCHEMA_FILE);
      if (s2cId) add(catDoc, resolveUri(s2cId, CATALOG_SCHEMA_FILE));
    }
    if (common && catId) add(common, resolveUri(catId, 'common_types.json'));

    this.compile = ajv.compile({
      $schema: JSON_SCHEMA_DRAFT_2020_12,
      type: 'array',
      items: {$ref: s2cId || CATALOG_SCHEMA_FILE},
    });
  }

  /** Validates a single message object; throws {@link A2uiValidationError} on failure. */
  validate(message: Record<string, Json>): void {
    const ok = this.compile([message]);
    if (ok) return;
    const errors = (this.compile as {errors?: Json[]}).errors ?? [];
    throw new A2uiValidationError(`Validation failed: ${describeAjpErrors(errors)}`);
  }
}

/** Produces a short, stable description of AJV errors for the error message. */
function describeAjpErrors(errors: Json[]): string {
  const first = errors[0];
  if (!isRecord(first)) return 'invalid payload';
  const keyword = String(first['keyword'] ?? '');
  const instancePath = String(first['instancePath'] ?? '');
  const message = String(first['message'] ?? keyword);
  const params = isRecord(first['params']) ? first['params'] : {};
  const missing = (params as Record<string, Json>)['missingProperty'];
  if (keyword === 'required') {
    return `must have required property '${missing ?? ''}'`;
  }
  return `${instancePath ? instancePath + ' ' : ''}${message}`.trim();
}

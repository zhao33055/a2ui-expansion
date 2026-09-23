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
 * Component-graph integrity checks: duplicate/missing-root/dangling-reference
 * detection and recursion/path traversal limits.
 *
 * Mirrors `a2ui.core.validating.integrity_checker` and the JSON-based reference
 * extraction in `catalog_schema_validator.py`.
 */

import {A2uiIntegrityError, A2uiRecursionError, A2uiValidationError} from '../errors.js';
import {ROOT_ID, CATALOG_COMPONENTS_KEY, type CatalogSchema} from './constants.js';

type Json = unknown;

/** Per-component reference field classification. */
export interface RefFields {
  /** Property names whose value is a single component id (e.g. `child`). */
  singleRefs: ReadonlySet<string>;
  /** Property names whose value references a list of component ids. */
  listRefs: ReadonlySet<string>;
  /** Property name → sub-keys that carry component ids (template children). */
  nestedRefs: Record<string, ReadonlySet<string>>;
}

export type RefFieldsMap = Record<string, RefFields>;

const MAX_GLOBAL_DEPTH = 50;
const MAX_FUNC_CALL_DEPTH = 5;
/** Matches a valid (relaxed) A2UI data path / JSON-pointer fragment. */
const RELAXED_PATH_PATTERN = new RegExp(
  '^(?:(?:/(?:[^~/]|~[01])*)*|(?:[^~/]|~[01])+(?:/(?:[^~/]|~[01])*)*)$',
);

// ── Reference field extraction ───────────────────────────────────────────────

function isComponentIdRef(propSchema: Json): boolean {
  if (!isPlainObject(propSchema)) return false;
  const ref = propSchema['$ref'];
  if (typeof ref === 'string' && ref.endsWith('/ComponentId')) return true;
  for (const key of ['oneOf', 'anyOf', 'allOf']) {
    const sub = propSchema[key];
    if (Array.isArray(sub) && sub.some(item => isComponentIdRef(item))) return true;
  }
  return false;
}

function isChildListRef(propSchema: Json): boolean {
  if (!isPlainObject(propSchema)) return false;
  const ref = propSchema['$ref'];
  if (typeof ref === 'string' && ref.endsWith('/ChildList')) return true;
  for (const key of ['oneOf', 'anyOf', 'allOf']) {
    const sub = propSchema[key];
    if (Array.isArray(sub) && sub.some(item => isChildListRef(item))) return true;
  }
  return false;
}

/**
 * Resolves a local `#/$defs/...` `$ref` against the component's own `$defs`,
 * falling back to the root catalog `$defs`. Stops at leaf reference types
 * (`ComponentId` / `ChildList`) and guards against cycles.
 */
function resolveRef(
  schema: Json,
  compSchema: Record<string, Json>,
  catalogSchema: CatalogSchema,
  visited: Set<string> = new Set(),
): Json {
  if (!isPlainObject(schema) || typeof schema['$ref'] !== 'string') return schema;
  const ref = schema['$ref'] as string;
  if (
    !ref.startsWith('#/') ||
    visited.has(ref) ||
    ref.endsWith('/ComponentId') ||
    ref.endsWith('/ChildList')
  ) {
    return schema;
  }
  visited.add(ref);

  const parts = ref.split('/').slice(1);

  // Local component defs first.
  if (parts[0] === '$defs') {
    let cur: Json = (compSchema['$defs'] as Record<string, Json> | undefined) ?? {};
    for (const p of parts.slice(1)) {
      cur = isPlainObject(cur) ? ((cur as Record<string, Json>)[p] ?? {}) : {};
    }
    if (isPlainObject(cur) && Object.keys(cur as object).length > 0) {
      return resolveRef(cur, compSchema, catalogSchema, visited);
    }
  }

  // Fallback to root catalog schema.
  let rootCur: Json = catalogSchema;
  for (const p of parts) {
    rootCur = isPlainObject(rootCur) ? ((rootCur as Record<string, Json>)[p] ?? {}) : {};
  }
  if (isPlainObject(rootCur) && Object.keys(rootCur as object).length > 0) {
    return resolveRef(rootCur, compSchema, catalogSchema, visited);
  }
  return schema;
}

function extractFromProps(
  compSchema: Json,
  catalogSchema: CatalogSchema,
  singleRefs: Set<string>,
  listRefs: Set<string>,
  nestedRefs: Record<string, Set<string>>,
): void {
  if (!isPlainObject(compSchema)) return;
  const props = compSchema['properties'];
  if (isPlainObject(props)) {
    for (const [propName, propSchema] of Object.entries(props)) {
      const resolved = resolveRef(propSchema, compSchema, catalogSchema);
      if (isComponentIdRef(resolved)) {
        singleRefs.add(propName);
      } else if (isChildListRef(resolved)) {
        listRefs.add(propName);
      } else if (
        isPlainObject(resolved) &&
        resolved['type'] === 'array' &&
        'items' in (resolved as Record<string, Json>)
      ) {
        const items = resolveRef(
          (resolved as Record<string, Json>)['items'],
          compSchema,
          catalogSchema,
        );
        if (isPlainObject(items)) {
          if (isComponentIdRef(items) || isChildListRef(items)) {
            listRefs.add(propName);
          } else if (isPlainObject(items['properties'])) {
            for (const [subKey, subSchema] of Object.entries(items['properties'])) {
              const resolvedSub = resolveRef(subSchema, compSchema, catalogSchema);
              if (isComponentIdRef(resolvedSub) || isChildListRef(resolvedSub)) {
                listRefs.add(propName);
                (nestedRefs[propName] ??= new Set()).add(subKey);
              }
            }
          }
        }
      }
    }
  }

  for (const key of ['allOf', 'oneOf', 'anyOf']) {
    const sub = compSchema[key];
    if (Array.isArray(sub)) {
      for (const item of sub) {
        extractFromProps(item, catalogSchema, singleRefs, listRefs, nestedRefs);
      }
    }
  }
}

/**
 * Builds the reference-field map for every component in a catalog schema.
 * A property is a single/list ref if it resolves (through local or catalog
 * `$defs`) to a `ComponentId` or `ChildList` schema.
 */
export function extractRefFields(catalogSchema: CatalogSchema): RefFieldsMap {
  const refMap: RefFieldsMap = {};
  const components = catalogSchema[CATALOG_COMPONENTS_KEY];
  if (!isPlainObject(components)) return refMap;

  for (const [compName, compSchemaRaw] of Object.entries(components)) {
    const compSchema = isPlainObject(compSchemaRaw) ? compSchemaRaw : {};
    const singleRefs = new Set<string>();
    const listRefs = new Set<string>();
    const nestedRefs: Record<string, Set<string>> = {};
    extractFromProps(compSchema, catalogSchema, singleRefs, listRefs, nestedRefs);
    if (singleRefs.size > 0 || listRefs.size > 0) {
      refMap[compName] = {singleRefs, listRefs, nestedRefs};
    }
  }
  return refMap;
}

/**
 * Yields `[refId, fieldName]` pairs for the component references present in a
 * single component's props.
 */
export function* getComponentReferences(
  component: Record<string, Json>,
  refFieldsMap: RefFieldsMap,
): Generator<[string, string]> {
  const compVal = component['component'];
  let compType = '';
  let props: Json = null;
  if (typeof compVal === 'string') {
    compType = compVal;
    props = component;
  } else if (isPlainObject(compVal) && Object.keys(compVal).length > 0) {
    compType = Object.keys(compVal)[0];
    props = compVal[compType];
  }
  if (!compType || !isPlainObject(props)) return;

  const refTuple = refFieldsMap[compType];
  const singleRefs = refTuple?.singleRefs ?? new Set<string>();
  const listRefs = refTuple?.listRefs ?? new Set<string>();
  const nestedRefs = refTuple?.nestedRefs ?? {};

  function* extractPointers(val: Json, currentPath: string): Generator<[string, string]> {
    if (typeof val === 'string') {
      yield [val, currentPath];
    } else if (Array.isArray(val)) {
      for (let idx = 0; idx < val.length; idx++) {
        const subPath =
          typeof val[idx] === 'string' && !currentPath.includes('[')
            ? currentPath
            : `${currentPath}[${idx}]`;
        yield* extractPointers(val[idx], subPath);
      }
    } else if (isPlainObject(val)) {
      if ('componentId' in val && typeof val['componentId'] === 'string') {
        yield [val['componentId'] as string, `${currentPath}.componentId`];
      } else {
        const topProp = currentPath.split('[')[0].split('.')[0];
        if (topProp in nestedRefs && !currentPath.includes('.')) {
          for (const [subKey, subVal] of Object.entries(val)) {
            if ((nestedRefs[topProp] as ReadonlySet<string>).has(subKey)) {
              yield* extractPointers(subVal, `${currentPath}.${subKey}`);
            }
          }
        } else {
          for (const [subKey, subVal] of Object.entries(val)) {
            yield* extractPointers(subVal, `${currentPath}.${subKey}`);
          }
        }
      }
    }
  }

  for (const [key, value] of Object.entries(props)) {
    if (singleRefs.has(key) || listRefs.has(key)) {
      yield* extractPointers(value, key);
    }
  }
}

// ── Integrity validation ─────────────────────────────────────────────────────

export interface IntegrityOptions {
  rootId?: string;
  allowDanglingReferences?: boolean;
  allowMissingRoot?: boolean;
}

/**
 * Validates the component graph.
 *
 * Components are grouped by message (one inner array per `updateComponents` /
 * `createSurface` message). Duplicate ids are flagged **within a single message**
 * (two components sharing an id in one update), while the global id set — used
 * for the root and dangling-reference checks — spans all messages. This matches
 * the incremental model: re-defining a component id in a later message is an
 * update, not a duplicate.
 *
 * @param componentLists - Components grouped per message.
 */
export function validateComponentIntegrity(
  componentLists: Record<string, Json>[][],
  refFieldsMap: RefFieldsMap,
  opts: IntegrityOptions = {},
): void {
  const rootId = opts.rootId ?? ROOT_ID;
  const ids = new Set<string>();

  for (const list of componentLists) {
    const seenInList = new Set<string>();
    for (const comp of list) {
      const compId = comp['id'];
      if (compId === undefined || compId === null) continue;
      const id = String(compId);
      if (seenInList.has(id)) {
        throw new A2uiIntegrityError(`Duplicate component ID: ${id}`);
      }
      seenInList.add(id);
      ids.add(id);
    }
  }

  // In an incremental update, components may reference IDs already on the client.
  if (opts.allowDanglingReferences) return;

  if (!opts.allowMissingRoot && !ids.has(rootId)) {
    throw new A2uiIntegrityError(`Missing root component: No component has id='${rootId}'`);
  }

  for (const list of componentLists) {
    for (const comp of list) {
      const compId = (comp['id'] as string) ?? 'Unknown';
      for (const [refId, fieldName] of getComponentReferences(comp, refFieldsMap)) {
        if (!ids.has(refId)) {
          throw new A2uiIntegrityError(
            `Component '${compId}' references non-existent component '${refId}' in field '${fieldName}'`,
          );
        }
      }
    }
  }
}

// ── Recursion & path validation ──────────────────────────────────────────────

/**
 * Traverses the payload enforcing the global recursion-depth limit, function
 * call depth limit, and A2UI data-path syntax.
 */
export function validateRecursionAndPaths(data: Json): void {
  function traverse(item: Json, globalDepth: number, funcDepth: number): void {
    if (globalDepth > MAX_GLOBAL_DEPTH) {
      throw new A2uiRecursionError(`Global recursion limit exceeded: Depth > ${MAX_GLOBAL_DEPTH}`);
    }

    if (Array.isArray(item)) {
      for (const x of item) traverse(x, globalDepth + 1, funcDepth);
      return;
    }

    if (!isPlainObject(item)) return;

    if (typeof item['path'] === 'string') {
      if (!RELAXED_PATH_PATTERN.test(item['path'])) {
        throw new A2uiValidationError(`Invalid path syntax: '${item['path']}'`, [
          {
            path: 'path',
            code: 'invalid_pointer',
            message: `Invalid path syntax: '${item['path']}'`,
          },
        ]);
      }
    }

    const isFuncV09 = 'call' in item && 'args' in item;
    if (isFuncV09) {
      if (funcDepth >= MAX_FUNC_CALL_DEPTH) {
        throw new A2uiRecursionError(
          `Recursion limit exceeded: functionCall depth > ${MAX_FUNC_CALL_DEPTH}`,
        );
      }
      for (const [k, v] of Object.entries(item)) {
        if (k === 'args') traverse(v, globalDepth + 1, funcDepth + 1);
        else traverse(v, globalDepth + 1, funcDepth);
      }
    } else {
      for (const v of Object.values(item)) {
        traverse(v, globalDepth + 1, funcDepth);
      }
    }
  }

  traverse(data, 0, 0);
}

// ── v0.8 name-based reference extraction ─────────────────────────────────────
// The v0.8 catalogs do not use `$ref` to `ComponentId` / `ChildList`; instead
// the reference-carrying property names are known by convention. Mirrors
// `a2ui.validation.validator_v08.extract_component_ref_fields`.

const V08_SINGLE_REF_FIELDS = new Set(['child', 'contentChild', 'entryPointChild']);
const V08_LIST_REF_FIELDS = new Set(['children', 'explicitList', 'template', 'tabs']);

/** Builds the v0.8 reference-field map by convention (property names). */
export function extractRefFieldsV08(catalogSchema: CatalogSchema): RefFieldsMap {
  const refMap: RefFieldsMap = {};
  const components = catalogSchema[CATALOG_COMPONENTS_KEY];
  if (!isPlainObject(components)) return refMap;

  for (const [compName, compSchemaRaw] of Object.entries(components)) {
    const singleRefs = new Set<string>();
    const listRefs = new Set<string>();
    const nestedRefs: Record<string, Set<string>> = {};
    const visit = (cs: Json): void => {
      if (!isPlainObject(cs)) return;
      const props = cs['properties'];
      if (isPlainObject(props)) {
        for (const [propName, propSchema] of Object.entries(props)) {
          if (V08_SINGLE_REF_FIELDS.has(propName)) singleRefs.add(propName);
          else if (V08_LIST_REF_FIELDS.has(propName)) listRefs.add(propName);
          visit(propSchema);
        }
      }
      if ('items' in cs) visit(cs['items']);
    };
    visit(compSchemaRaw);
    if (singleRefs.size > 0 || listRefs.size > 0) {
      refMap[compName] = {singleRefs, listRefs, nestedRefs};
    }
  }
  return refMap;
}

// ── Topology analysis ────────────────────────────────────────────────────────
// Mirrors `a2ui.core.validating.topology_analyzer.analyze_topology`: a DFS from
// the root (or over the whole graph) that raises on self/circular references
// and, when orphans are disallowed, on components unreachable from the root.

export interface AnalyzeTopologyOptions {
  rootId?: string;
  allowOrphanComponents?: boolean;
  allowMissingRoot?: boolean;
}

/**
 * Analyzes the component graph reachable from the root.
 *
 * @returns The set of component ids visited (reachable from the root, or all
 *   ids when the root is missing/allowed-missing).
 * @throws {A2uiRecursionError} on a self- or circular reference.
 * @throws {A2uiIntegrityError} when orphans are disallowed and found.
 */
export function analyzeTopology(
  components: Record<string, Json>[],
  refFieldsMap: RefFieldsMap,
  opts: AnalyzeTopologyOptions = {},
): Set<string> {
  const rootId = opts.rootId ?? ROOT_ID;
  const allowOrphan = opts.allowOrphanComponents ?? false;
  const allowMissingRoot = opts.allowMissingRoot ?? false;

  const adjList: Record<string, string[]> = {};
  const allIds = new Set<string>();

  for (const comp of components) {
    const compId = comp['id'];
    if (compId === null || compId === undefined) continue;
    const id = String(compId);
    allIds.add(id);
    adjList[id] ??= [];
    for (const [refId, fieldName] of getComponentReferences(comp, refFieldsMap)) {
      if (refId === id) {
        throw new A2uiRecursionError(
          `Self-reference detected: Component '${id}' references itself in field '${fieldName}'`,
        );
      }
      adjList[id].push(refId);
    }
  }

  const visited = new Set<string>();
  const recursionStack = new Set<string>();

  const dfs = (nodeId: string, depth: number): void => {
    if (depth > MAX_GLOBAL_DEPTH) {
      throw new A2uiRecursionError(
        `Global recursion limit exceeded: logical depth > ${MAX_GLOBAL_DEPTH}`,
      );
    }
    visited.add(nodeId);
    recursionStack.add(nodeId);
    for (const neighbor of adjList[nodeId] ?? []) {
      if (!visited.has(neighbor)) {
        dfs(neighbor, depth + 1);
      } else if (recursionStack.has(neighbor)) {
        throw new A2uiRecursionError(
          `Circular reference detected involving component '${neighbor}'`,
        );
      }
    }
    recursionStack.delete(nodeId);
  };

  if (allowMissingRoot) {
    for (const nodeId of [...allIds].sort()) {
      if (!visited.has(nodeId)) dfs(nodeId, 0);
    }
  } else {
    if (allIds.has(rootId)) dfs(rootId, 0);
    if (!allowOrphan) {
      const orphans = [...allIds].filter(id => !visited.has(id)).sort();
      if (orphans.length > 0) {
        throw new A2uiIntegrityError(`Component '${orphans[0]}' is not reachable from '${rootId}'`);
      }
    }
  }

  return visited;
}

function isPlainObject(v: Json): v is Record<string, Json> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

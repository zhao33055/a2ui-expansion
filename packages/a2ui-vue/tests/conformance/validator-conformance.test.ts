/**
 * Conformance runner: `core/validator.yaml` (45 cases, v0.8 + v0.9) — Phase 4
 * Layer L1.
 *
 * Language-generic harness per the analyst's design: each case carries its own
 * JSON Schemas (inline `catalog_schema` or `test_data/*.json` file references,
 * resolved relative to the conformance root), and this runner compiles them
 * with ajv. It does NOT import the renderer's runtime validation (that stays
 * in web_core) — it plays the validator role defined by
 * `conformance_schema.json`'s `ValidateTest`, mirroring the reference Python
 * agent SDK pipeline:
 *
 *   v0.9:  envelope (s2c + `messages.i.version`)
 *          → per `updateComponents`: per-component schema → integrity
 *            (duplicates / missing root / dangling refs) → topology
 *            (self-ref / cycle / orphan / logical depth)
 *          → per message: recursion & path traversal
 *   v0.8:  schema (s2c + catalog injection)
 *          → per `surfaceUpdate`: integrity → topology (per message's
 *            components, root from its surface's `beginRendering`)
 *          → per message: recursion & path traversal
 *
 * The graph checks (duplicates, self/circular references, dangling refs,
 * orphans, recursion + path limits) are JSON-Schema-impossible, so they are
 * implemented here as small case-driven ports of
 * `agent_sdks/python/a2ui_core/src/a2ui/core/validating/`
 * (`integrity_checker.py`, `topology_analyzer.py`) and
 * `agent_sdks/python/a2ui_agent/src/a2ui/validation/validator_v08.py` —
 * limits (MAX_GLOBAL_DEPTH=50, MAX_FUNC_CALL_DEPTH=5) and error messages are
 * taken verbatim so the `expect_error` regexes match.
 *
 * Errors are thrown as web_core's own classes so the L0
 * `CATEGORY_CHECKS` table applies unchanged: schema/path failures are
 * `A2uiValidationError` (with conformance `details`), and the graph checks —
 * IntegrityError and RecursionError — are `A2uiStateError` (web_core 0.10.7
 * has no dedicated classes for those categories; they carry a `STATE_ERROR`
 * code, matching how the reference SDK models structural problems).
 */
import {describe, it} from 'vitest';
import Ajv2020 from 'ajv/dist/2020';
import type {Ajv as AjvType} from 'ajv';
import {existsSync, readFileSync} from 'node:fs';
import * as path from 'node:path';
import {
  A2uiStateError,
  A2uiValidationError,
} from '@a2ui/web_core/v0_9';
import {checkExpectError, conformanceRoot, loadSuite, type ExpectError} from './harness';

type Json = unknown;
type JsonObject = Record<string, Json>;

// ── Case shapes (conformance_schema.json ValidateTest) ───────────────────────

interface CatalogSpec {
  version: string;
  s2c_schema?: string | JsonObject;
  catalog_schema?: string | JsonObject;
  common_types_schema?: string | JsonObject;
}

interface StepSpec {
  payload?: JsonObject | JsonObject[];
  expect_error?: ExpectError;
}

interface ValidatorCase {
  name: string;
  description?: string;
  catalog: CatalogSpec;
  action: 'validate';
  steps?: StepSpec[];
  payload?: JsonObject | JsonObject[];
  expect_error?: ExpectError;
}

const ROOT_ID = 'root';
const MAX_GLOBAL_DEPTH = 50;
const MAX_FUNC_CALL_DEPTH = 5;

/** Matches a valid (relaxed) A2UI data path / JSON-pointer fragment. */
const RELAXED_PATH_PATTERN =
  /^(?:(?:\/(?:[^~/]|~[01])*)*|(?:[^~/]|~[01])+(?:\/(?:[^~/]|~[01])*)*)$/;

function isPlainObject(v: Json): v is JsonObject {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asList(payload: JsonObject | JsonObject[]): JsonObject[] {
  return Array.isArray(payload) ? payload : [payload];
}

// ── Schema loading ───────────────────────────────────────────────────────────

function loadSchema(spec: string | JsonObject | undefined, fallback: JsonObject): JsonObject {
  if (spec === undefined) return fallback;
  if (typeof spec !== 'string') return spec;
  const file = path.join(conformanceRoot(), spec);
  if (!existsSync(file)) throw new Error(`Conformance schema not found: ${file}`);
  return JSON.parse(readFileSync(file, 'utf8')) as JsonObject;
}

const S2C_V09_ID = 'https://a2ui.org/specification/v0_9/server_to_client.json';
const CATALOG_V09_ID = 'https://a2ui.org/specification/v0_9/catalog.json';
const COMMON_V09_ID = 'https://a2ui.org/specification/v0_9/common_types.json';

// ── Ajv setup ────────────────────────────────────────────────────────────────

/**
 * Builds an ajv instance with the case's schemas registered under the spec
 * `$id`s so the relative `$ref`s in `test_data/simplified_s2c_v09.json`
 * (`catalog.json#/...`) and the catalog/common absolute refs
 * (`https://a2ui.org/specification/v0_9/common_types.json#/...`) all resolve.
 * Inline catalogs without an `$id` are given the v0.9 catalog URI (their
 * `#/$defs` self-refs are local and unaffected). `strict: false` because the
 * cases use the non-standard `discriminator` keyword.
 */
function buildAjv(catalog: CatalogSpec): AjvType {
  const ajv = new Ajv2020({allErrors: true, strict: false});
  if (catalog.version === '0.9') {
    const common = loadSchema(catalog.common_types_schema, {});
    ajv.addSchema(common, COMMON_V09_ID);
    const catalogSchema = loadSchema(catalog.catalog_schema, {catalogId: '', components: {}});
    ajv.addSchema(catalogSchema, CATALOG_V09_ID);
    const s2c = loadSchema(catalog.s2c_schema, {});
    ajv.addSchema(s2c, S2C_V09_ID);
  }
  return ajv;
}

/** A compiled ajv validator: callable, and carries `errors` after running. */
type BranchValidator = ((data: unknown) => boolean) & {errors?: unknown[]};

function branchSchema(ajv: AjvType, defName: string): BranchValidator {
  return ajv.getSchema(`${S2C_V09_ID}#/$defs/${defName}`)! as BranchValidator;
}

const V09_MESSAGE_BRANCHES: Array<{key: string; def: string}> = [
  {key: 'createSurface', def: 'CreateSurfaceMessage'},
  {key: 'updateComponents', def: 'UpdateComponentsMessage'},
  {key: 'updateDataModel', def: 'UpdateDataModelMessage'},
  {key: 'deleteSurface', def: 'DeleteSurfaceMessage'},
];

// ── Ajv findings → conformance error details ─────────────────────────────────

interface Detail {
  path: string;
  code: string;
  message: string;
}

/**
 * Maps an ajv finding to the conformance `details` vocabulary (Python agent
 * SDK): `required` → `missing_field`, `type` → `type_mismatch`,
 * `additionalProperties` → `extra_field`, everything else (`const`/`enum`/
 * `oneOf`/…) → `invalid_value`. Path segments are joined with `.` so
 * `messages.0.createSurface.surfaceId` matches the corpus.
 */
function mapFinding(err: {
  instancePath: string;
  keyword: string;
  message: string;
  params?: Record<string, unknown>;
  data?: unknown;
}): Detail {
  const base = err.instancePath
    .replace(/^\//, '')
    .split('/')
    .map(seg => seg.replace(/~1/g, '/').replace(/~0/g, '~'))
    .join('.');
  // `required` reports on the parent object; the corpus wants the path to the
  // missing field, so append the missingProperty (and for extra fields, the
  // offending key).
  const extra =
    err.keyword === 'required' && typeof err.params?.['missingProperty'] === 'string'
      ? `.${err.params['missingProperty']}`
      : err.keyword === 'additionalProperties' &&
          typeof err.params?.['additionalProperty'] === 'string'
        ? `.${err.params['additionalProperty']}`
        : '';
  const path = (base ? `${base}${extra}` : extra.replace(/^\./, ''));
  let code: string;
  if (err.keyword === 'required') code = 'missing_field';
  else if (err.keyword === 'type') code = 'type_mismatch';
  else if (err.keyword === 'additionalProperties') code = 'extra_field';
  else code = 'invalid_value';
  return {path, code, message: pythonMessage(err, err.data)};
}

/**
 * Resolves a finding's `instancePath` against the payload so the message can
 * quote the offending value (Python `jsonschema` does; ajv errors do not).
 */
function instanceValue(data: unknown, instancePath: string): unknown {
  if (!instancePath) return data;
  let cur: unknown = data;
  for (const seg of instancePath.replace(/^\//, '').split('/')) {
    const key = seg.replace(/~1/g, '/').replace(/~0/g, '~');
    if (Array.isArray(cur)) {
      cur = cur[Number(key)];
    } else if (isPlainObject(cur)) {
      cur = cur[key];
    } else {
      return undefined;
    }
  }
  return cur;
}

/**
 * Formats the human-readable message the way the reference corpus writes it
 * (Python `jsonschema`): `123 is not of type 'string'`, `'x' is a required
 * property`, `'x' was extra`. ajv's own messages (`must be string`, …) are
 * matched by the `details`-only cases, but the bare-string `expect_error`
 * cases quote the Python wording verbatim, so the summary is re-rendered from
 * the finding's `keyword` + `params` + the offending value.
 */
function pythonMessage(
  err: {keyword: string; params?: Record<string, unknown>; message: string},
  data: unknown,
): string {
  const p = (err.params ?? {}) as Record<string, unknown>;
  const fmt = (v: unknown): string => (typeof v === 'string' ? `'${v}'` : String(v));
  switch (err.keyword) {
    case 'type':
      return `${fmt(data)} is not of type ${fmt(p['type'])}`;
    case 'required':
      return `${fmt(p['missingProperty'])} is a required property`;
    case 'additionalProperties':
      return `${fmt(p['additionalProperty'])} was extra`;
    case 'const':
    case 'enum':
      return `not a valid value (expected ${fmt(p['allowedValues'] ?? p['allowedValue'])})`;
    default:
      return err.message;
  }
}

function collectFindings(err: Json, data: unknown): Json[] {
  if (!isPlainObject(err)) return [err];
  const children: Json[] =
    err.params && isPlainObject(err.params) && Array.isArray(err.params.errors)
      ? err.params.errors
      : [];
  if (children.length === 0) {
    // Attach the offending value (resolved from instancePath) so the message
    // can quote it; `data` here is the instance the finding points at.
    const f: JsonObject = {
      ...(err as JsonObject),
      data: typeof err['instancePath'] === 'string' ? instanceValue(data, err['instancePath']) : data,
    };
    return [f];
  }
  const out: Json[] = [];
  for (const child of children) out.push(...collectFindings(child, data));
  return out;
}

/** Flattens ajv's `errors` (against `data`) and maps each finding to a `Detail`. */
function mapAjvErrors(errors: readonly unknown[], data: unknown): Detail[] {
  return (errors as Json[]).flatMap(e => collectFindings(e, data)).map(f =>
    mapFinding(f as Parameters<typeof mapFinding>[0]),
  );
}

/**
 * Validates one v0.9 message against the branch named by its own message key
 * (the `createSurface` / `updateComponents` / … discriminator). Selecting by
 * key — rather than the branch with the fewest findings — keeps the genuine
 * per-component findings (e.g. `updateComponents.components.0.text`) in the
 * result instead of letting a wrong branch's shallow `required` noise win.
 * Returns the recognized key (for the "no known type" detail) and the
 * message's details (paths relative to `message`).
 */
function validateV09Message(
  ajv: AjvType,
  message: JsonObject,
): {details: Detail[]; branchKey: string | undefined} {
  const branchKey = V09_MESSAGE_BRANCHES.find(b => b.key in message)?.key;
  if (branchKey === undefined) return {details: [], branchKey: undefined};
  const def = V09_MESSAGE_BRANCHES.find(b => b.key === branchKey)!.def;
  const validate = branchSchema(ajv, def);
  validate(message);
  // Errors live on the compiled function, not `ajv.errors`, after a
  // `getSchema`/subschema validation. Paths are relative to `message`.
  return {details: mapAjvErrors(validate.errors ?? [], message), branchKey};
}

/**
 * The reference pipeline pre-empts the schema with a dedicated
 * "missing `version`" detail (path `messages.{i}.version`, `missing_field`);
 * a message that carries a recognized message key gets that check skipped so
 * the branch validation can report the deeper problem.
 */
function v09Envelope(ajv: AjvType, messages: JsonObject[]): void {
  const details: Detail[] = [];
  messages.forEach((msg, i) => {
    if (!isPlainObject(msg)) {
      details.push({path: `messages.${i}`, code: 'type_mismatch', message: 'Message must be an object'});
      return;
    }
    if (msg.version === undefined) {
      const recognized = V09_MESSAGE_BRANCHES.some(b => b.key in msg);
      if (!recognized) {
        details.push({
          path: `messages.${i}.version`,
          code: 'missing_field',
          message: "'version' is a required property",
        });
        return;
      }
    }
    const {details: branchDetails, branchKey} = validateV09Message(ajv, msg);
    // Branch paths are relative to this message; anchor them under messages.{i}.
    details.push(
      ...branchDetails.map(d => ({...d, path: d.path ? `messages.${i}.${d.path}` : `messages.${i}`})),
    );
    if (branchKey === undefined) {
      details.push({
        path: `messages.${i}`,
        code: 'invalid_value',
        message: 'message matches no known A2UI message type',
      });
    }
  });
  if (details.length > 0) {
    const summary = details.map(d => `${d.path}: ${d.message}`).join('\n');
    throw new A2uiValidationError(summary, details);
  }
}

// ── Component ref-field extraction (for graph checks) ────────────────────────

interface RefFields {
  singleRefs: Set<string>;
  listRefs: Set<string>;
  nestedRefs: Record<string, Set<string>>;
}

type RefFieldsMap = Record<string, RefFields>;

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
  compSchema: JsonObject,
  catalogSchema: JsonObject,
  visited: Set<string> = new Set(),
): Json {
  if (!isPlainObject(schema) || typeof schema['$ref'] !== 'string') return schema;
  const ref = schema['$ref'];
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

  if (parts[0] === '$defs') {
    let cur: Json = (compSchema['$defs'] as JsonObject | undefined) ?? {};
    for (const p of parts.slice(1)) cur = isPlainObject(cur) ? (cur[p] ?? {}) : {};
    if (isPlainObject(cur) && Object.keys(cur).length > 0) {
      return resolveRef(cur, compSchema, catalogSchema, visited);
    }
  }

  let rootCur: Json = catalogSchema;
  for (const p of parts) rootCur = isPlainObject(rootCur) ? (rootCur[p] ?? {}) : {};
  if (isPlainObject(rootCur) && Object.keys(rootCur).length > 0) {
    return resolveRef(rootCur, compSchema, catalogSchema, visited);
  }
  return schema;
}

function extractFromProps(
  compSchema: Json,
  catalogSchema: JsonObject,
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
      } else if (isPlainObject(resolved) && resolved['type'] === 'array' && 'items' in resolved) {
        const items = resolveRef(resolved['items'], compSchema, catalogSchema);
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
      for (const item of sub) extractFromProps(item, catalogSchema, singleRefs, listRefs, nestedRefs);
    }
  }
}

function makeRefFields(): RefFields {
  return {singleRefs: new Set(), listRefs: new Set(), nestedRefs: {}};
}

/**
 * Builds the reference-field map for every component in a v0.9 catalog schema:
 * a property is a single/list ref if it resolves (through local or catalog
 * `$defs`) to a `ComponentId` or `ChildList` schema. Ported from
 * `agent_sdks/typescript/a2ui-agent/src/schema/integrity.ts`
 * (`extractRefFields`).
 */
function extractRefFieldsV09(catalogSchema: JsonObject): RefFieldsMap {
  const refMap: RefFieldsMap = {};
  const components = catalogSchema['components'];
  if (!isPlainObject(components)) return refMap;
  for (const [compName, compSchemaRaw] of Object.entries(components)) {
    const compSchema = isPlainObject(compSchemaRaw) ? compSchemaRaw : {};
    const fields = makeRefFields();
    extractFromProps(
      compSchema,
      catalogSchema,
      fields.singleRefs,
      fields.listRefs,
      fields.nestedRefs,
    );
    if (fields.singleRefs.size > 0 || fields.listRefs.size > 0) refMap[compName] = fields;
  }
  return refMap;
}

// The v0.8 catalogs do not `$ref` `ComponentId` / `ChildList`; reference-carrying
// property names are known by convention (mirrors `validator_v08.py`).
const V08_SINGLE_REF_FIELDS = new Set(['child', 'contentChild', 'entryPointChild']);
const V08_LIST_REF_FIELDS = new Set(['children', 'explicitList', 'template', 'tabs']);

function extractRefFieldsV08(catalogSchema: JsonObject): RefFieldsMap {
  const refMap: RefFieldsMap = {};
  const components = catalogSchema['components'];
  if (!isPlainObject(components)) return refMap;
  for (const [compName, compSchemaRaw] of Object.entries(components)) {
    const fields = makeRefFields();
    const visit = (cs: Json): void => {
      if (!isPlainObject(cs)) return;
      const props = cs['properties'];
      if (isPlainObject(props)) {
        for (const [propName, propSchema] of Object.entries(props)) {
          if (V08_SINGLE_REF_FIELDS.has(propName)) fields.singleRefs.add(propName);
          else if (V08_LIST_REF_FIELDS.has(propName)) fields.listRefs.add(propName);
          visit(propSchema);
        }
      }
      if ('items' in cs) visit(cs['items']);
    };
    visit(compSchemaRaw);
    if (fields.singleRefs.size > 0 || fields.listRefs.size > 0) refMap[compName] = fields;
  }
  return refMap;
}

// ── Component references ─────────────────────────────────────────────────────

/**
 * Yields `[refId, fieldName]` pairs for the component references present in a
 * single component's props. Handles both payload shapes: v0.9 flat
 * (`{id, component: 'Text', ...}`) and v0.8 wrapped (`{id, component:
 * {Text: {...}}}`).
 */
function* getComponentReferences(
  component: JsonObject,
  refFieldsMap: RefFieldsMap,
): Generator<[string, string]> {
  const compVal = component['component'];
  let compType = '';
  let props: Json = null;
  if (typeof compVal === 'string') {
    compType = compVal;
    props = component;
  } else if (isPlainObject(compVal) && Object.keys(compVal).length > 0) {
    const firstKey = Object.keys(compVal)[0];
    if (firstKey === undefined) return;
    compType = firstKey;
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
        const topProp = currentPath.split('[')[0]?.split('.')[0];
        if (topProp !== undefined && topProp in nestedRefs && !currentPath.includes('.')) {
          for (const [subKey, subVal] of Object.entries(val)) {
            if (nestedRefs[topProp]?.has(subKey)) {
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

// ── Integrity / topology / recursion checks (case-driven ports) ──────────────

/**
 * Duplicates (per message list) → missing root → dangling references. Ported
 * from `integrity_checker.validate_component_integrity`; message formats kept
 * verbatim for the `expect_error` regexes.
 */
function validateComponentIntegrity(
  componentLists: JsonObject[][],
  refFieldsMap: RefFieldsMap,
  rootId: string,
  allowMissingRoot: boolean,
): void {
  const ids = new Set<string>();
  for (const list of componentLists) {
    const seenInList = new Set<string>();
    for (const comp of list) {
      const compId = comp['id'];
      if (compId === undefined || compId === null) continue;
      const id = String(compId);
      if (seenInList.has(id)) throw new A2uiStateError(`Duplicate component ID: ${id}`);
      seenInList.add(id);
      ids.add(id);
    }
  }
  if (!allowMissingRoot && !ids.has(rootId)) {
    throw new A2uiStateError(`Missing root component: No component has id='${rootId}'`);
  }
  for (const list of componentLists) {
    for (const comp of list) {
      const compId = (comp['id'] as string) ?? 'Unknown';
      for (const [refId, fieldName] of getComponentReferences(comp, refFieldsMap)) {
        if (!ids.has(refId)) {
          throw new A2uiStateError(
            `Component '${compId}' references non-existent component '${refId}' in field '${fieldName}'`,
          );
        }
      }
    }
  }
}

/**
 * DFS from the root: self-reference → cycle → orphan (when orphans are not
 * allowed). Ported from `topology_analyzer.analyze_topology`; the logical-depth
 * guard doubles as the v0.8 "global recursion limit" component check.
 */
function analyzeTopology(
  components: JsonObject[],
  refFieldsMap: RefFieldsMap,
  rootId: string,
  allowMissingRoot: boolean,
): void {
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
        throw new A2uiStateError(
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
      throw new A2uiStateError(
        `Global recursion limit exceeded: logical depth > ${MAX_GLOBAL_DEPTH}`,
      );
    }
    visited.add(nodeId);
    recursionStack.add(nodeId);
    for (const neighbor of adjList[nodeId] ?? []) {
      if (!visited.has(neighbor)) {
        dfs(neighbor, depth + 1);
      } else if (recursionStack.has(neighbor)) {
        throw new A2uiStateError(`Circular reference detected involving component '${neighbor}'`);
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
    const orphans = [...allIds].filter(id => !visited.has(id)).sort();
    if (orphans.length > 0) {
      throw new A2uiStateError(`Component '${orphans[0]}' is not reachable from '${rootId}'`);
    }
  }
}

/**
 * Traverses a payload enforcing the global recursion-depth limit, the
 * function-call depth limit, and A2UI data-path syntax. Ported from
 * `integrity_checker.validate_recursion_and_paths` (Python core, including
 * the v0.8 `functionCall` form the TS SDK dropped).
 */
function validateRecursionAndPaths(data: Json): void {
  const traverse = (item: Json, globalDepth: number, funcDepth: number): void => {
    if (globalDepth > MAX_GLOBAL_DEPTH) {
      throw new A2uiStateError(`Global recursion limit exceeded: Depth > ${MAX_GLOBAL_DEPTH}`);
    }
    if (Array.isArray(item)) {
      for (const x of item) traverse(x, globalDepth + 1, funcDepth);
      return;
    }
    if (!isPlainObject(item)) return;

    if (typeof item['path'] === 'string' && !RELAXED_PATH_PATTERN.test(item['path'] as string)) {
      throw new A2uiValidationError(`Invalid path syntax: '${item['path']}'`, [
        {
          path: 'path',
          code: 'invalid_pointer',
          message: `Invalid path syntax: '${item['path']}'`,
        },
      ]);
    }

    const isFuncV08 = 'functionCall' in item && isPlainObject(item['functionCall']);
    const isFuncV09 = 'call' in item && 'args' in item;
    if (isFuncV08 || isFuncV09) {
      if (funcDepth >= MAX_FUNC_CALL_DEPTH) {
        throw new A2uiStateError(
          `Recursion limit exceeded: functionCall depth > ${MAX_FUNC_CALL_DEPTH}`,
        );
      }
      if (isFuncV08) {
        traverse(item['functionCall'], globalDepth + 1, funcDepth + 1);
      } else {
        for (const [k, v] of Object.entries(item)) {
          traverse(v, globalDepth + 1, k === 'args' ? funcDepth + 1 : funcDepth);
        }
      }
    } else {
      for (const v of Object.values(item)) traverse(v, globalDepth + 1, funcDepth);
    }
  };
  traverse(data, 0, 0);
}

// ── v0.9: per-component schema validation ────────────────────────────────────

/**
 * Validates each `updateComponents` component against the case's catalog
 * schema. Unknown component types throw (the v0.9 catalogs have no
 * `additionalProperties` escape hatch, so an unknown type can never match
 * `anyComponent`); type/missing/enum failures throw with conformance
 * `details`. Ported from the reference `CatalogSchemaValidator`
 * per-component pass.
 */
function validateV09Components(ajv: AjvType, components: JsonObject[]): void {
  const knownComponents: string[] = (() => {
    const s = ajv.getSchema(CATALOG_V09_ID);
    const schema = isPlainObject(s?.schema) ? (s.schema as JsonObject) : undefined;
    return schema && isPlainObject(schema['components'])
      ? Object.keys(schema['components'])
      : [];
  })();

  for (const comp of components) {
    const compVal = comp['component'];
    const compType = typeof compVal === 'string' ? compVal : undefined;
    if (!compType) {
      throw new A2uiValidationError(
        `Component '${(comp['id'] as string) ?? 'unknown'}' is missing 'component'`,
      );
    }
    if (!knownComponents.includes(compType)) {
      throw new A2uiValidationError(
        `Unknown component type '${compType}' in component '${(comp['id'] as string) ?? 'unknown'}'`,
      );
    }
    const validate = ajv.getSchema(`${CATALOG_V09_ID}#/components/${compType}`)! as BranchValidator;
    validate(comp);
    const details = mapAjvErrors(validate.errors ?? [], comp);
    if (details.length > 0) {
      const summary = details.map(d => `${d.path}: ${d.message}`).join('\n');
      throw new A2uiValidationError(
        `${summary} (in component '${(comp['id'] as string) ?? 'unknown'}')`,
        details,
      );
    }
  }
}

// ── Per-version drivers ──────────────────────────────────────────────────────

function validateV09(ajv: AjvType, catalog: CatalogSpec, messages: JsonObject[]): void {
  const catalogSchema = loadSchema(catalog.catalog_schema, {catalogId: '', components: {}});
  const refFieldsMap = extractRefFieldsV09(catalogSchema);

  // 1. Protocol envelope (version + per-message type).
  v09Envelope(ajv, messages);

  // Incremental update (no createSurface) → root may be absent.
  const hasCreate = messages.some(m => isPlainObject(m) && 'createSurface' in m);
  const allowMissingRoot = !hasCreate;

  // 2. Per-message component validation.
  for (const msg of messages) {
    if (!isPlainObject(msg) || !isPlainObject(msg['updateComponents'])) continue;
    const components = msg['updateComponents']['components'];
    if (!Array.isArray(components)) continue;
    const comps = components.filter(isPlainObject);
    validateV09Components(ajv, comps);
    validateComponentIntegrity([comps], refFieldsMap, ROOT_ID, allowMissingRoot);
    analyzeTopology(comps, refFieldsMap, ROOT_ID, allowMissingRoot);
  }

  // 3. Recursion / path limits per message.
  for (const msg of messages) validateRecursionAndPaths(msg);
}

/** v0.8 root for a surface: from its `beginRendering` message, or `root`. */
function findRootId(messages: JsonObject[], surfaceId: string | undefined): string | undefined {
  for (const message of messages) {
    if (!isPlainObject(message) || !isPlainObject(message['beginRendering'])) continue;
    const begin = message['beginRendering'];
    if (surfaceId !== undefined && begin['surfaceId'] !== surfaceId) continue;
    if (typeof begin['root'] === 'string') return begin['root'];
  }
  return undefined;
}

function validateV08(ajv: AjvType, catalog: CatalogSpec, messages: JsonObject[]): void {
  const s2c = loadSchema(catalog.s2c_schema, {});
  const catalogSchema = loadSchema(catalog.catalog_schema, {catalogId: '', components: {}});
  const refFieldsMap = extractRefFieldsV08(catalogSchema);

  // 1. Schema: the message list validated against the bundled s2c schema
  //    (catalog components are injected into the `additionalProperties: true`
  //    component node, mirroring `LegacyA2uiValidatorV08._bundle_0_8_schemas`).
  const injected = JSON.parse(JSON.stringify(s2c)) as JsonObject;
  // Tighten the permissive `component: {type: object, additionalProperties:
  // true}` node under `surfaceUpdate.components.items` so component-internal
  // type errors are caught: `additionalProperties: false` + the catalog's
  // per-component schemas as `properties` (mirrors Python's
  // `_bundle_0_8_schemas` / `_inject_additional_properties`, which merges the
  // components map into the node's own `properties`).
  const components = catalogSchema['components'];
  if (isPlainObject(components)) {
    const itemObj = (
      (injected['properties'] as JsonObject | undefined)?.['surfaceUpdate'] as JsonObject | undefined
    )?.['properties'] as JsonObject | undefined;
    const compNode = ((itemObj?.['components'] as JsonObject | undefined)?.['items'] as JsonObject | undefined);
    const compProps = (compNode?.['properties'] as JsonObject | undefined)?.['component'];
    if (isPlainObject(compNode) && isPlainObject(compProps)) {
      compProps['additionalProperties'] = false;
      compProps['properties'] = {...((compProps['properties'] as JsonObject) ?? {}), ...components};
    }
  }
  const listSchema = {type: 'array', items: injected} as JsonObject;
  const validateList = ajv.compile(listSchema) as BranchValidator;
  if (!validateList(messages)) {
    const details = mapAjvErrors(validateList.errors ?? [], messages);
    const error = details[0];
    throw new A2uiValidationError(
      `Validation failed: ${error ? `${error.path}: ${error.message}` : 'invalid payload'}`,
      details,
    );
  }

  // Incremental update (no beginRendering) → root may be absent.
  const hasBegin = messages.some(m => isPlainObject(m) && 'beginRendering' in m);
  const allowMissingRoot = !hasBegin;

  for (const message of messages) {
    if (!isPlainObject(message)) continue;
    const surfaceUpdate = message['surfaceUpdate'];
    if (isPlainObject(surfaceUpdate) && Array.isArray(surfaceUpdate['components'])) {
      const comps = (surfaceUpdate['components'] as Json[]).filter(isPlainObject);
      const surfaceId = typeof surfaceUpdate['surfaceId'] === 'string'
        ? (surfaceUpdate['surfaceId'] as string)
        : undefined;
      const rootId = findRootId(messages, surfaceId) ?? ROOT_ID;
      validateComponentIntegrity([comps], refFieldsMap, rootId, allowMissingRoot);
      analyzeTopology(comps, refFieldsMap, rootId, allowMissingRoot);
    }
    validateRecursionAndPaths(message);
  }
}

// ── Runner ───────────────────────────────────────────────────────────────────

function runCase(testCase: ValidatorCase): void {
  const name = testCase.name;
  const steps: StepSpec[] = testCase.steps
    ? testCase.steps
    : [{payload: testCase.payload, expect_error: testCase.expect_error}];

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (step === undefined) continue;
    const payload = step.payload;
    if (!payload) throw new Error(`${name} step ${i + 1}: missing payload`);
    const messages = asList(payload);
    const ajv = buildAjv(testCase.catalog);
    const validate = (): void => {
      if (testCase.catalog.version === '0.9') validateV09(ajv, testCase.catalog, messages);
      else if (testCase.catalog.version === '0.8') validateV08(ajv, testCase.catalog, messages);
      else throw new Error(`${name}: unsupported protocol version ${testCase.catalog.version}`);
    };

    if (step.expect_error !== undefined) {
      let thrown: unknown;
      try {
        validate();
      } catch (error) {
        thrown = error;
      }
      checkExpectError(thrown, step.expect_error, `${name} (step ${i + 1})`);
    } else {
      validate();
    }
  }
}

// Loaded eagerly at import time so a missing conformance root fails loudly.
const cases = loadSuite<ValidatorCase>('validator');

describe('conformance core/validator.yaml', () => {
  it('suite is not empty', () => {
    expect(cases.length).toBeGreaterThan(0);
  });

  for (const testCase of cases) {
    it(testCase.name, () => runCase(testCase));
  }
});

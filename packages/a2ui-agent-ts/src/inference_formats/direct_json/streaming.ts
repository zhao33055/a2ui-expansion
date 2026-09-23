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

/**
 * The streaming (incremental) A2UI parser.
 *
 * Feeds raw LLM output chunks into {@link DirectJsonStreamParser.processChunk}
 * and emits {@link ResponsePart}s as soon as enough of a message has arrived to
 * render it. Compared to the synchronous {@link DirectJsonParser}, it:
 *
 * - yields a `beginRendering` / `createSurface` immediately when it closes;
 * - yields partial component updates as each component object closes, substituting
 *   `loading_*` placeholders for children that have not streamed in yet;
 * - yields partial data-model updates as entries arrive;
 * - buffers component / delete messages until the surface's start message
 *   (beginRendering / createSurface) has been seen;
 * - detects self- and circular references while the component graph is still
 *   being assembled (raising {@link A2uiRecursionError}).
 *
 * Mirrors `a2ui.inference_formats.direct_json.streaming` (+ `streaming_v08` /
 * `streaming_v09`).
 */

import {
  A2UI_BEGIN_RENDERING_KEY,
  A2UI_CLOSE_TAG,
  A2UI_CREATE_SURFACE_KEY,
  A2UI_DELETE_SURFACE_KEY,
  A2UI_OPEN_TAG,
  A2UI_UPDATE_COMPONENTS_KEY,
  A2UI_UPDATE_DATA_MODEL_KEY,
  CATALOG_COMPONENTS_KEY,
  ROOT_ID,
  SURFACE_ID_KEY,
} from '../../schema/constants.js';
import {
  analyzeTopology,
  extractRefFields,
  extractRefFieldsV08,
  type RefFieldsMap,
} from '../../schema/integrity.js';
import type {A2uiCatalog} from '../../schema/catalog.js';
import {A2uiIntegrityError, A2uiParseError, A2uiRecursionError} from '../../errors.js';
import {VERSION_0_8, VERSION_0_9} from '../../version.js';
import {ResponsePart, type A2uiMessageValue} from '../../parser/response_part.js';
import {StreamSchemaValidator} from './streaming_validator.js';

type Json = unknown;

const BEGIN_RENDERING = A2UI_BEGIN_RENDERING_KEY; // 'beginRendering'
const SURFACE_UPDATE = 'surfaceUpdate';
const DATA_MODEL_UPDATE = 'dataModelUpdate';
const DELETE_SURFACE = A2UI_DELETE_SURFACE_KEY; // 'deleteSurface'
const CREATE_SURFACE = A2UI_CREATE_SURFACE_KEY; // 'createSurface'
const UPDATE_COMPONENTS = A2UI_UPDATE_COMPONENTS_KEY; // 'updateComponents'
const UPDATE_DATA_MODEL = A2UI_UPDATE_DATA_MODEL_KEY; // 'updateDataModel'
const VERSION_KEY = 'version';
const VALUE_0_9 = 'v0.9';

function clone<T>(v: T): T {
  return v === undefined ? v : (structuredClone(v) as T);
}

function isObj(v: Json): v is Record<string, Json> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function tryParseObject(fragment: string): Record<string, Json> | null {
  if (!fragment.startsWith('{') || !fragment.endsWith('}')) return null;
  try {
    const obj: Json = JSON.parse(fragment);
    return isObj(obj) ? obj : null;
  } catch {
    return null;
  }
}

/** Recursively reports whether `obj` contains (or is) an empty dictionary. */
function hasEmptyDict(obj: Json): boolean {
  if (isObj(obj)) {
    if (Object.keys(obj).length === 0) return true;
    return Object.values(obj).some(hasEmptyDict);
  }
  if (Array.isArray(obj)) return obj.some(hasEmptyDict);
  return false;
}

/**
 * Serializes `value` to JSON with object keys sorted at **every** nesting
 * level — the equivalent of Python's `json.dumps(value, sort_keys=True)` used
 * for component change-detection. (A `JSON.stringify` replacer would treat the
 * top-level key list as an allowlist for the whole tree, so we must recurse.)
 */
function sortedStringify(value: Json): string {
  if (isObj(value)) {
    const entries = Object.keys(value)
      .sort()
      .map(k => `${JSON.stringify(k)}:${sortedStringify(value[k])}`);
    return `{${entries.join(',')}}`;
  }
  if (Array.isArray(value)) return `[${value.map(sortedStringify).join(',')}]`;
  return JSON.stringify(value) ?? 'null';
}

// ── Base streaming parser ────────────────────────────────────────────────────

/**
 * Version-agnostic streaming parser. Construct one of {@link V08StreamParser}
 * or {@link V09StreamParser} (or use {@link createStreamParser}).
 */
export class DirectJsonStreamParser {
  readonly supportsStreaming = true;

  protected readonly version: string;
  protected readonly cuttableKeys: ReadonlySet<string>;
  protected readonly refFieldsMap: RefFieldsMap;
  protected readonly requiredFieldsMap: Map<string, string[]>;
  protected readonly validator: StreamSchemaValidator | null;

  protected foundDelimiter = false;
  protected buffer = '';
  protected jsonBuffer = '';
  protected braceStack: Array<[string, number]> = [];
  protected braceCount = 0;
  protected inTopLevelList = false;
  protected inString = false;
  protected stringEscaped = false;

  protected seenComponents: Map<string, Record<string, Json>> = new Map();

  protected yieldedDataModel: Record<string, Json> = {};
  protected deletedSurfaces: Set<string> = new Set();

  protected yieldedIds: Map<string, Set<string>> = new Map();
  protected yieldedContents: Map<string, string> = new Map();

  protected rootIds: Map<string, string> = new Map();
  protected defaultRootId: string | null = null;
  protected unboundRootId: string | null = null;
  protected _surfaceId: string | null = null;

  protected msgTypes: string[] = [];
  protected activeMsgType: string | null = null;

  protected pendingMessages: Map<string, A2uiMessageValue[]> = new Map();
  protected bufferedStartMessage: A2uiMessageValue | null = null;
  protected topologyDirty = false;
  protected foundValidJsonInBlock = false;

  protected yieldedSurfacesSet: Set<string>;
  protected yieldedStartMessages: Set<string> = new Set();

  constructor(
    catalog: A2uiCatalog,
    opts: {disableValidation?: boolean} = {},
    yieldedSurfaces: Set<string>,
  ) {
    this.version = catalog.version;
    this.cuttableKeys = catalog.cuttableKeys;
    this.refFieldsMap =
      catalog.version === VERSION_0_8
        ? extractRefFieldsV08(catalog.catalogSchema)
        : extractRefFields(catalog.catalogSchema);
    this.requiredFieldsMap = extractRequiredFieldsMap(catalog);
    this.validator = opts.disableValidation ? null : new StreamSchemaValidator(catalog);
    this.yieldedSurfacesSet = yieldedSurfaces;
  }

  // ── surface / root tracking (mirrors the Python properties) ────────────────

  get surfaceId(): string | null {
    return this._surfaceId;
  }

  set surfaceId(value: string | null) {
    this._surfaceId = value;
    if (value !== null && this.unboundRootId !== null) {
      this.rootIds.set(value, this.unboundRootId);
      this.unboundRootId = null;
    }
  }

  get rootId(): string | null {
    if (this._surfaceId) {
      return this.rootIds.get(this._surfaceId) ?? this.defaultRootId ?? null;
    }
    return this.unboundRootId ?? this.defaultRootId;
  }

  set rootId(value: string | null) {
    if (this._surfaceId) {
      if (value !== null) this.rootIds.set(this._surfaceId, value);
      else this.rootIds.delete(this._surfaceId);
    } else {
      this.unboundRootId = value;
    }
  }

  addMsgType(msgType: string): void {
    if (!this.msgTypes.includes(msgType)) this.msgTypes.push(msgType);
    if (msgType === SURFACE_UPDATE || msgType === UPDATE_COMPONENTS || msgType === CREATE_SURFACE) {
      this.activeMsgType = msgType;
    }
  }

  /**
   * Validates a message. In strict mode a schema violation re-throws. In relaxed
   * mode it does not raise but returns `false`, signalling the caller to skip
   * appending the message (mirrors Python's `_yield_messages` `continue`).
   *
   * @returns `true` when the message is valid (or validation is disabled), `false`
   *   when relaxed validation rejected it.
   */
  protected validateMessage(
    message: A2uiMessageValue,
    strict: boolean,
    onRelaxedFailure: 'skip' | 'throw' = 'skip',
  ): boolean {
    if (!this.validator) return true;
    try {
      this.validator.validate(message);
      return true;
    } catch (e) {
      if (strict || onRelaxedFailure === 'throw') throw e;
      // Relaxed partial/sniffed fragment failed validation — caller must skip it.
      return false;
    }
  }

  /** Placeholder component body (no `id`) for missing children. */
  protected get placeholderComponent(): Record<string, Json> {
    throw new Error('Subclasses must implement placeholderComponent');
  }

  protected get dataModelMsgType(): string {
    throw new Error('Subclasses must implement dataModelMsgType');
  }

  protected isProtocolMsg(_obj: Record<string, Json>): boolean {
    throw new Error('Subclasses must implement isProtocolMsg');
  }

  protected sniffMetadata(): void {
    throw new Error('Subclasses must implement sniffMetadata');
  }

  protected handleCompleteObject(
    _obj: Record<string, Json>,
    _sid: string | null,
    _messages: ResponsePart[],
  ): boolean {
    throw new Error('Subclasses must implement handleCompleteObject');
  }

  protected constructPartialMessage(
    _processedComponents: Record<string, Json>[],
    _activeMsgType: string,
  ): A2uiMessageValue {
    throw new Error('Subclasses must implement constructPartialMessage');
  }

  protected getActiveMsgTypeForComponents(): string | null {
    if (this.activeMsgType) return this.activeMsgType;
    for (const mt of this.msgTypes) {
      if (mt === SURFACE_UPDATE || mt === BEGIN_RENDERING || mt === CREATE_SURFACE) {
        this.activeMsgType = mt;
        return mt;
      }
    }
    return this.msgTypes[0] ?? null;
  }

  protected constructSniffedDataModelMessage(
    activeMsgType: string,
    deltaMsgPayload: Record<string, Json>,
  ): A2uiMessageValue {
    return {[activeMsgType]: deltaMsgPayload} as A2uiMessageValue;
  }

  protected deduplicateDataModel(_m: A2uiMessageValue): boolean {
    return true;
  }

  protected updateDataModel(_update: Record<string, Json>, _messages: ResponsePart[]): void {
    // Hook for subclasses.
  }

  // ── Entry point ────────────────────────────────────────────────────────────

  /**
   * Feeds a chunk of streamed text into the parser.
   *
   * @returns the {@link ResponsePart}s newly produced by this chunk (conversational
   *   text and/or A2UI messages). May throw {@link A2uiParseError} for a block
   *   containing no valid JSON, or {@link A2uiRecursionError} on a reference loop.
   */
  processChunk(chunk: string): ResponsePart[] {
    const messages: ResponsePart[] = [];
    this.buffer += chunk;

    for (;;) {
      if (!this.foundDelimiter) {
        // Hunting for the open tag.
        if (this.buffer.includes(A2UI_OPEN_TAG)) {
          const parts = this.buffer.split(A2UI_OPEN_TAG);
          const before = parts[0];
          this.buffer = parts.slice(1).join(A2UI_OPEN_TAG);
          if (before) messages.push(new ResponsePart(before));
          this.foundDelimiter = true;
          continue;
        }
        // Yield conversational text, holding back a partial open-tag prefix.
        let keepLen = 0;
        for (let i = A2UI_OPEN_TAG.length - 1; i >= 1; i--) {
          if (this.buffer.endsWith(A2UI_OPEN_TAG.slice(0, i))) {
            keepLen = i;
            break;
          }
        }
        if (this.buffer.length > keepLen) {
          const safe = this.buffer.length - keepLen;
          messages.push(new ResponsePart(this.buffer.slice(0, safe)));
          this.buffer = this.buffer.slice(safe);
        }
        break;
      }

      // Inside the block: hunting for the close tag.
      if (this.buffer.includes(A2UI_CLOSE_TAG)) {
        const parts = this.buffer.split(A2UI_CLOSE_TAG);
        const jsonFragment = parts[0];
        this.processJsonChunk(jsonFragment, messages);
        if (!this.foundValidJsonInBlock) {
          throw new A2uiParseError(
            'Failed to parse JSON: No valid JSON object found in A2UI block.',
          );
        }
        this.foundDelimiter = false;
        this.resetJsonState();
        this.buffer = parts.slice(1).join(A2UI_CLOSE_TAG);
        continue;
      }
      // Hold back a partial close-tag prefix before processing the rest.
      let keepLen = 0;
      for (let i = 1; i < A2UI_CLOSE_TAG.length; i++) {
        if (this.buffer.endsWith(A2UI_CLOSE_TAG.slice(0, i))) keepLen = i;
      }
      if (keepLen < this.buffer.length) {
        const toProcess = this.buffer.slice(0, this.buffer.length - keepLen);
        this.buffer = this.buffer.slice(this.buffer.length - keepLen);
        this.processJsonChunk(toProcess, messages);
      }
      break;
    }

    this.deduplicateSurfaceUpdates(messages);
    return messages;
  }

  /** Keep only the last `surfaceUpdate` per surface within a single chunk's parts. */
  private deduplicateSurfaceUpdates(messages: ResponsePart[]): void {
    for (const part of messages) {
      if (!part.a2uiJson) continue;
      const deduped: A2uiMessageValue[] = [];
      const seenSu = new Set<string>();
      for (let i = part.a2uiJson.length - 1; i >= 0; i--) {
        const m = part.a2uiJson[i];
        const su = (m as A2uiMessageValue)[SURFACE_UPDATE];
        if (isObj(su)) {
          const sid = su[SURFACE_ID_KEY];
          if (typeof sid === 'string') {
            if (!seenSu.has(sid)) {
              deduped.push(m);
              seenSu.add(sid);
            }
            continue;
          }
        }
        deduped.push(m);
      }
      deduped.reverse();
      part.a2uiJson = deduped;
    }
  }

  private resetJsonState(): void {
    this.jsonBuffer = '';
    this.braceStack = [];
    this.braceCount = 0;
    this.inTopLevelList = false;
    this.inString = false;
    this.stringEscaped = false;
    this.msgTypes = [];
    this.foundValidJsonInBlock = false;
    // Note: _activeMsgType / _yieldedContents are intentionally retained so
    // re-yielding still works across blocks in the same stream.
  }

  /** Closes unterminated strings (only for cuttable keys), commas, and containers. */
  private fixJson(fragment: string): string {
    let fixed = fragment.replace(/\s+$/, '');
    if (!fixed) return '';

    const stack: string[] = [];
    let inString = false;
    let escaped = false;
    let lastQuoteIdx = -1;

    for (let i = 0; i < fixed.length; i++) {
      const char = fixed[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (char === '\\') {
        escaped = true;
        continue;
      }
      if (char === '"') {
        inString = !inString;
        if (inString) lastQuoteIdx = i;
      } else if (!inString) {
        if (char === '{' || char === '[') stack.push(char);
        else if (char === '}' || char === ']') {
          if (stack.length) stack.pop();
        }
      }
    }

    // 1. Close an open string (healing) — only for cuttable keys.
    if (inString) {
      const prefix = fixed.slice(0, lastQuoteIdx).replace(/\s+$/, '');
      if (prefix.endsWith(':')) {
        const m = prefix.match(/"([^"]+)"\s*:\s*$/);
        if (m) {
          const key = m[1];
          if (!this.cuttableKeys.has(key)) return '';
          // Don't cut URL bindings (partial URLs break images/links).
          if (key === 'valueString') {
            const stringVal = fixed.slice(lastQuoteIdx + 1);
            if (
              stringVal.startsWith('http://') ||
              stringVal.startsWith('https://') ||
              stringVal.startsWith('data:') ||
              stringVal.startsWith('/')
            ) {
              return '';
            }
            const prevMatches = [...prefix.slice(-200).matchAll(/"key"\s*:\s*"([^"]+)"/g)];
            if (prevMatches.length > 0) {
              const dataKey = prevMatches[prevMatches.length - 1][1].toLowerCase();
              if (
                (['url', 'link', 'src', 'href', 'image'] as string[]).some(k => dataKey.includes(k))
              ) {
                return '';
              }
            }
          }
        }
      }
      fixed += '"';
    }

    // 2. Drop a trailing comma.
    fixed = fixed.replace(/\s+$/, '');
    if (fixed.endsWith(',')) fixed = fixed.slice(0, -1).replace(/\s+$/, '');

    // 3. Close open containers.
    while (stack.length) {
      const opening = stack.pop() as string;
      fixed += opening === '{' ? '}' : ']';
    }
    return fixed;
  }

  // ── Character-level JSON assembly ──────────────────────────────────────────

  private processJsonChunk(chunk: string, messages: ResponsePart[]): void {
    for (const char of chunk) {
      if (this.braceCount === 0) {
        if (char === '[') this.inTopLevelList = true;
        else if (char !== '{') continue;
      }

      if (this.inString) {
        if (this.stringEscaped) {
          this.stringEscaped = false;
          if (this.braceCount > 0) this.jsonBuffer += char;
        } else if (char === '\\') {
          this.stringEscaped = true;
          if (this.braceCount > 0) this.jsonBuffer += char;
        } else if (char === '"') {
          this.inString = false;
          if (this.braceCount > 0) this.jsonBuffer += char;
        } else if (this.braceCount > 0) {
          this.jsonBuffer += char;
        }
      } else if (char === '"') {
        this.inString = true;
        this.stringEscaped = false;
        if (this.braceCount > 0) this.jsonBuffer += char;
      } else if (char === '{') {
        if (this.braceCount === 0) this.msgTypes = [];
        this.braceStack.push(['{', this.jsonBuffer.length]);
        this.jsonBuffer += '{';
        this.braceCount += 1;
      } else if (char === '}') {
        if (this.braceStack.length > 0) {
          const entry = this.braceStack.pop() as [string, number];
          const startIdx = entry[1];
          this.jsonBuffer += '}';
          this.braceCount -= 1;

          const objBuffer = this.jsonBuffer.slice(startIdx);
          const obj = tryParseObject(objBuffer);
          if (obj) {
            this.foundValidJsonInBlock = true;

            const isProtocol = this.inTopLevelList && this.isProtocolMsg(obj);
            const isComp = typeof obj['id'] === 'string' && obj['id'] !== '' && 'component' in obj;
            const isTopLevel =
              this.braceStack.length === 0 ||
              (this.inTopLevelList &&
                this.braceStack.length === 1 &&
                this.braceStack[0][0] === '[');

            if (isComp) {
              this.handlePartialComponent(obj, messages);
            } else if (isTopLevel || isProtocol) {
              if (!this.handleCompleteObject(obj, this.surfaceId, messages)) {
                // Unrecognized message: validate (strict) to surface schema errors.
                this.yieldMessages([obj as A2uiMessageValue], messages, true);
              }
            }

            if (this.braceCount === 0 || (this.inTopLevelList && this.braceStack.length === 1)) {
              if (this.braceStack.length === 1 && this.braceStack[0][0] === '[') {
                this.jsonBuffer =
                  this.jsonBuffer.slice(0, startIdx) +
                  this.jsonBuffer.slice(startIdx + objBuffer.length);
              } else {
                this.jsonBuffer = this.jsonBuffer.slice(objBuffer.length);
                if (this.braceStack.length > 0) {
                  const shift = objBuffer.length;
                  this.braceStack = this.braceStack.map(
                    ([t, i]) => [t, i - shift] as [string, number],
                  );
                }
              }
            }
          }
        }
      } else if (char === '[') {
        this.braceStack.push(['[', this.jsonBuffer.length]);
        this.jsonBuffer += '[';
        this.braceCount += 1;
      } else if (char === ']') {
        if (this.braceStack.length > 0 && this.braceStack[this.braceStack.length - 1][0] === '[') {
          this.braceStack.pop();
          this.jsonBuffer += ']';
          this.braceCount -= 1;
          if (this.braceCount === 0) this.inTopLevelList = false;
        }
      } else if (this.braceCount > 0) {
        this.jsonBuffer += char;
      }

      if (
        this.braceCount > 0 &&
        (char === '"' || char === ':' || char === ',' || char === '}' || char === ']')
      ) {
        this.sniffMetadata();
      }
    }

    if (this.braceCount >= 1 && this.jsonBuffer) {
      this.sniffPartialComponent(messages);
      this.sniffPartialDataModel(messages);
    }

    if (this.topologyDirty) {
      this.yieldReachable(messages, false, false);
      this.topologyDirty = false;
    }
  }

  // ── Partial-object sniffing ────────────────────────────────────────────────

  protected sniffPartialComponent(messages: ResponsePart[]): void {
    if (!this.jsonBuffer.includes(`"${CATALOG_COMPONENTS_KEY}"`)) return;
    for (let i = this.braceStack.length - 1; i >= 0; i--) {
      const [bType, startIdx] = this.braceStack[i];
      if (bType !== '{') continue;
      const raw = this.jsonBuffer.slice(startIdx);
      if (!raw) continue;
      const obj = tryParseObject(this.fixJson(raw));
      if (!obj) continue;
      if (typeof obj['id'] !== 'string' || !obj['id'] || !('component' in obj)) continue;
      const comp = obj['component'];
      if (typeof comp === 'string') {
        this.handlePartialComponent(obj, messages);
      } else if (isObj(comp) && Object.keys(comp).length > 0) {
        this.handlePartialComponent(obj, messages);
      }
    }
  }

  protected sniffPartialDataModel(messages: ResponsePart[]): void {
    const msgType = this.dataModelMsgType;
    if (!this.jsonBuffer.includes(`"${msgType}"`)) return;

    let obj: Record<string, Json> | null = null;
    for (let i = this.braceStack.length - 1; i >= 0; i--) {
      const [bType, startIdx] = this.braceStack[i];
      if (bType !== '{') continue;
      const raw = this.jsonBuffer.slice(startIdx);
      if (!raw) continue;
      obj = tryParseObject(this.fixJson(raw));
      if (obj && msgType in obj) break;
      // Fallback: iteratively strip from the last comma.
      let trimmed = raw;
      while (!obj && trimmed.includes(',')) {
        const ci = trimmed.lastIndexOf(',');
        trimmed = trimmed.slice(0, ci);
        obj = tryParseObject(this.fixJson(trimmed));
        if (obj && msgType in obj) break;
      }
      if (obj && msgType in obj) break;
    }
    if (!obj || !(msgType in obj)) return;

    const dmObj = obj[msgType];
    if (!isObj(dmObj)) return;

    const sid = (dmObj[SURFACE_ID_KEY] as string | undefined) || this._surfaceId || 'default';
    const delta = this.dataModelDelta(dmObj);
    if (Object.keys(delta).length === 0) return;

    const payload = this.dataModelDeltaPayload(dmObj, delta, sid);
    const msg = this.constructSniffedDataModelMessage(msgType, payload);
    this.yieldMessages([msg], messages, false);
    Object.assign(this.yieldedDataModel, delta);
    this.updateDataModel(dmObj as Record<string, Json>, messages);
  }

  /** Computes the not-yet-yielded portion of a data-model payload. */
  private dataModelDelta(dmObj: Record<string, Json>): Record<string, Json> {
    if (this.version === VERSION_0_8) {
      const contentsDict = this.parseContentsToDict(dmObj['contents']);
      const delta: Record<string, Json> = {};
      for (const [k, v] of Object.entries(contentsDict)) {
        if (this.yieldedDataModel[k] !== v) delta[k] = v;
      }
      return delta;
    }
    // v0.9: `value` is a plain object.
    const value = dmObj['value'];
    const delta: Record<string, Json> = {};
    if (isObj(value)) {
      for (const [k, v] of Object.entries(value)) {
        if (this.yieldedDataModel[k] !== v) delta[k] = v;
      }
    }
    return delta;
  }

  /** Builds the payload for a (partial) data-model message. */
  private dataModelDeltaPayload(
    dmObj: Record<string, Json>,
    delta: Record<string, Json>,
    sid: string,
  ): Record<string, Json> {
    if (this.version === VERSION_0_8) {
      const rawContents = dmObj['contents'];
      let deltaContents: Json;
      if (Array.isArray(rawContents)) {
        const listContents: Json[] = [];
        const seenKeys = new Set<string>();
        const contentsDict = this.parseContentsToDict(rawContents);
        for (let i = rawContents.length - 1; i >= 0; i--) {
          const entry = rawContents[i];
          if (!isObj(entry)) continue;
          const entryKey = entry['key'];
          if (typeof entryKey === 'string' && entryKey in contentsDict && !seenKeys.has(entryKey)) {
            listContents.unshift(entry);
            seenKeys.add(entryKey);
          }
        }
        deltaContents = this.pruneIncompleteDataModelEntries(listContents);
      } else {
        deltaContents = delta;
      }
      const payload: Record<string, Json> = {
        [SURFACE_ID_KEY]: sid,
        contents: deltaContents,
      };
      if ('path' in dmObj) payload['path'] = dmObj['path'];
      return payload;
    }
    return {
      [SURFACE_ID_KEY]: sid,
      value: delta,
    };
  }

  /** Recursively parses a list of A2UI contents into a flat dictionary. */
  private parseContentsToDict(rawContents: Json): Record<string, Json> {
    if (isObj(rawContents)) return rawContents;
    if (!Array.isArray(rawContents)) return {};
    const res: Record<string, Json> = {};
    for (const entry of rawContents) {
      if (!isObj(entry)) continue;
      const key = entry['key'];
      let val: Json = null;
      for (const vkey of ['value', 'valueString', 'valueNumber', 'valueBoolean']) {
        if (vkey in entry) {
          val = entry[vkey];
          break;
        }
      }
      if (val === null && 'valueMap' in entry) {
        val = this.parseContentsToDict(entry['valueMap']);
      }
      if (key && val !== null) res[key as string] = val;
    }
    return res;
  }

  /** Recursively removes data-model entries that only carry a `key` and no value. */
  protected pruneIncompleteDataModelEntries(entries: Json): Json {
    if (!Array.isArray(entries)) return entries;
    const pruned: Json[] = [];
    for (const entry of entries) {
      if (!isObj(entry)) {
        pruned.push(entry);
        continue;
      }
      let hasVal = false;
      for (const vkey of ['value', 'valueString', 'valueNumber', 'valueBoolean']) {
        if (vkey in entry) {
          hasVal = true;
          break;
        }
      }
      if ('valueMap' in entry) {
        const prunedMap = this.pruneIncompleteDataModelEntries(entry['valueMap']);
        if (Array.isArray(prunedMap)) {
          const wasNonEmpty = Array.isArray(entry['valueMap']) && entry['valueMap'].length > 0;
          if (!prunedMap.length && wasNonEmpty) {
            delete entry['valueMap'];
          } else {
            entry['valueMap'] = prunedMap;
            hasVal = true;
          }
        }
      }
      if (hasVal && 'key' in entry) pruned.push(entry);
    }
    return pruned;
  }

  // ── Component handling ─────────────────────────────────────────────────────

  protected handlePartialComponent(comp: Record<string, Json>, _messages: ResponsePart[]): void {
    const compId = comp['id'];
    if (typeof compId !== 'string' || !compId) return;

    const componentDef = comp['component'];
    if (typeof componentDef === 'string') {
      // v0.9 flat style: the whole object is checked for empty dicts.
      if (hasEmptyDict(comp)) return;
    } else if (isObj(componentDef)) {
      if (hasEmptyDict(componentDef)) return;
      // v0.8 nested style: enforce required component properties.
      const compType = Object.keys(componentDef)[0];
      if (compType) {
        const props = componentDef[compType];
        if (isObj(props)) {
          const required = this.requiredFieldsMap.get(compType) ?? [];
          for (const req of required) {
            if (!(req in props)) return;
          }
        }
      }
    }

    this.seenComponents.set(compId, comp);
    this.topologyDirty = true;
  }

  /**
   * Yields all reachable seen components (with `loading_*` placeholders for
   * missing children) as a partial surface-update message.
   */
  yieldReachable(messages: ResponsePart[], checkRoot = false, raiseOnOrphans = false): void {
    const activeMsgType = this.getActiveMsgTypeForComponents();
    if (!this.rootId || !activeMsgType) return;
    if (!this.surfaceId) return;

    const sid = this.surfaceId;
    if (!this.yieldedSurfacesSet.has(sid) && !this.bufferedStartMessage) return;

    try {
      const componentsToAnalyze = [...this.seenComponents.values()];
      if (checkRoot && !this.seenComponents.has(this.rootId as string)) {
        throw new A2uiIntegrityError(
          `No root component (id='${this.rootId}') found in ${activeMsgType}`,
        );
      }

      const reachableIds = analyzeTopology(componentsToAnalyze, this.refFieldsMap, {
        rootId: this.rootId,
        allowOrphanComponents: !raiseOnOrphans,
      });

      const availableReachable: string[] = [...this.seenComponents.keys()].filter(id =>
        reachableIds.has(id),
      );
      if (checkRoot && availableReachable.length === 0) {
        throw new A2uiIntegrityError(
          `No root component (id='${this.rootId}') found in ${activeMsgType}`,
        );
      }

      const extraComponents: Record<string, Json>[] = [];
      const processedComponents: Record<string, Json>[] = [];
      for (const rid of [...availableReachable].sort()) {
        const comp = clone(this.seenComponents.get(rid) as Record<string, Json>);
        this.processComponentTopology(comp, extraComponents);
        processedComponents.push(comp);
      }
      processedComponents.push(...extraComponents);

      if (!this.surfaceId || this.deletedSurfaces.has(this.surfaceId)) return;

      const yieldedForSurface = this.yieldedIds.get(this.surfaceId) ?? new Set<string>();
      let shouldYield = availableReachable.some(id => !yieldedForSurface.has(id));
      if (!shouldYield) {
        for (const comp of processedComponents) {
          const cid = String(comp['id']);
          const contentStr = sortedStringify(comp);
          const stateKey = `${this.surfaceId}\u0000${cid}`;
          if (this.yieldedContents.get(stateKey) !== contentStr) {
            shouldYield = true;
            break;
          }
        }
      }

      if (shouldYield) {
        const currentSid = this.surfaceId;
        if (this.bufferedStartMessage && currentSid && !this.yieldedStartMessages.has(currentSid)) {
          this.yieldMessages([this.bufferedStartMessage], messages, true);
          this.yieldedStartMessages.add(currentSid);
          this.yieldedSurfacesSet.add(currentSid);
        }

        const partialMsg = this.constructPartialMessage(processedComponents, activeMsgType);
        this.yieldMessages([partialMsg], messages, false);
        if (!this.yieldedIds.has(currentSid as string)) {
          this.yieldedIds.set(currentSid as string, new Set());
        }
        for (const id of availableReachable) {
          this.yieldedIds.get(currentSid as string)?.add(id);
        }
        for (const comp of processedComponents) {
          const cid = String(comp['id']);
          const contentStr = sortedStringify(comp);
          this.yieldedContents.set(`${this.surfaceId}\u0000${cid}`, contentStr);
        }
      }
    } catch (e) {
      if (e instanceof A2uiRecursionError) throw e;
      const msg = e instanceof Error ? e.message : String(e);
      if (
        raiseOnOrphans ||
        msg.includes('Circular') ||
        msg.includes('Self-reference') ||
        msg.toLowerCase().includes('recursion') ||
        checkRoot
      ) {
        throw e;
      }
      // Other topology errors (orphans) are ignored: dependencies may still be on the wire.
    }
  }

  private placeholderIdFor(childId: string): string {
    return `loading_${childId}`;
  }

  protected processComponentTopology(
    comp: Record<string, Json>,
    extraComponents: Record<string, Json>[],
  ): void {
    const compId = (comp['id'] as string) ?? 'unknown';
    const componentDef = comp['component'];
    if (isObj(componentDef)) {
      this.traverseComponentTopology(componentDef, extraComponents, compId, null);
    } else {
      this.traverseComponentTopology(comp, extraComponents, compId, null);
    }
  }

  private traverseComponentTopology(
    obj: Json,
    extraComponents: Record<string, Json>[],
    compId: string,
    _parentKey: string | null = null,
  ): void {
    if (isObj(obj)) {
      // 1. Path normalization (v0.8: ensure a leading "/").
      if ('path' in obj) {
        const p = obj['path'];
        if (typeof p === 'string' && p.startsWith('/')) {
          const key = p.replace(/^\/+/, '');
          if (this.version !== VERSION_0_9) {
            if (!('componentId' in obj)) {
              for (const k of Object.keys(obj)) delete obj[k];
            }
            obj['path'] = `/${key}`;
          }
        } else if (this.version !== VERSION_0_9 && p !== null && p !== undefined) {
          if (typeof p !== 'string' || !p.startsWith('/')) obj['path'] = `/${p}`;
        }
      }

      // 2. Child pruning / placeholder substitution.
      for (const field of [
        'children',
        'explicitList',
        'child',
        'contentChild',
        'entryPointChild',
        'componentId',
      ]) {
        if (!(field in obj)) continue;
        const val = obj[field];
        if (Array.isArray(val)) {
          const validChildren: string[] = [];
          for (const childId of val) {
            if (typeof childId === 'string' && this.seenComponents.has(childId)) {
              validChildren.push(childId);
            } else if (typeof childId === 'string') {
              const placeholderId = this.placeholderIdFor(childId);
              validChildren.push(placeholderId);
              this.addPlaceholder(placeholderId, extraComponents);
            }
          }
          if (validChildren.length === 0 && (field === 'children' || field === 'explicitList')) {
            const term = `"${field}"`;
            if (this.jsonBuffer.includes(term)) {
              const afterField = this.jsonBuffer.split(term).slice(-1)[0];
              const firstBrace = afterField.indexOf('[');
              const firstBracket = afterField.indexOf(']');
              if (firstBrace !== -1 && firstBracket < firstBrace) {
                const placeholderId = `loading_children_${compId}`;
                validChildren.push(placeholderId);
                this.addPlaceholder(placeholderId, extraComponents);
              }
            }
          }
          obj[field] = validChildren;
        } else if (typeof val === 'string') {
          if (!this.seenComponents.has(val)) {
            const placeholderId = this.placeholderIdFor(val);
            obj[field] = placeholderId;
            this.addPlaceholder(placeholderId, extraComponents);
          }
        }
      }

      for (const [k, v] of Object.entries(obj)) {
        this.traverseComponentTopology(v, extraComponents, compId, k);
      }
    } else if (Array.isArray(obj)) {
      for (const item of obj) {
        this.traverseComponentTopology(item, extraComponents, compId, _parentKey);
      }
    }
  }

  private addPlaceholder(placeholderId: string, extraComponents: Record<string, Json>[]): void {
    if (extraComponents.some(ec => ec['id'] === placeholderId)) return;
    extraComponents.push({
      id: placeholderId,
      ...clone(this.placeholderComponent),
    });
  }

  // ── Yielding ───────────────────────────────────────────────────────────────

  protected yieldMessages(
    toYield: A2uiMessageValue[],
    messages: ResponsePart[],
    strict: boolean,
  ): void {
    for (const m of toYield) {
      if (!this.deduplicateDataModel(m)) continue;
      // Relaxed validation failure skips the message (does not raise).
      if (!this.validateMessage(m, strict)) continue;

      const last = messages.length > 0 ? messages[messages.length - 1] : null;
      if (last && last.a2uiJson === null) {
        last.a2uiJson = [m];
      } else if (last && Array.isArray(last.a2uiJson)) {
        last.a2uiJson.push(m);
      } else {
        messages.push(new ResponsePart('', null, [m]));
      }
    }
  }

  protected deleteSurface(sid: string): void {
    this.pendingMessages.delete(sid);
    this.yieldedIds.delete(sid);
    this.yieldedContents = new Map(
      [...this.yieldedContents.entries()].filter(([k]) => !k.startsWith(`${sid}\u0000`)),
    );
    this.yieldedSurfacesSet.delete(sid);
    this.yieldedStartMessages.delete(sid);
    this.deletedSurfaces.add(sid);
  }
}

// ── v0.8 ─────────────────────────────────────────────────────────────────────

/** Streaming parser for the A2UI v0.8 protocol. */
export class V08StreamParser extends DirectJsonStreamParser {
  constructor(catalog: A2uiCatalog, opts: {disableValidation?: boolean} = {}) {
    super(catalog, opts, new Set<string>());
  }

  protected get placeholderComponent(): Record<string, Json> {
    return {
      component: {Row: {children: {explicitList: []}}},
    };
  }

  protected get dataModelMsgType(): string {
    return DATA_MODEL_UPDATE;
  }

  protected isProtocolMsg(obj: Record<string, Json>): boolean {
    return (
      BEGIN_RENDERING in obj ||
      SURFACE_UPDATE in obj ||
      DATA_MODEL_UPDATE in obj ||
      DELETE_SURFACE in obj
    );
  }

  protected sniffMetadata(): void {
    const getLatest = (key: string): string | null => {
      const buf = this.jsonBuffer;
      let idx = buf.length;
      for (;;) {
        idx = buf.lastIndexOf(`"${key}"`, idx - 1);
        if (idx === -1) return null;
        const m = buf.slice(idx).match(new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`));
        if (m) return m[1];
      }
    };

    this.surfaceId = getLatest('surfaceId');
    const parsedRoot = getLatest('root');
    if (parsedRoot !== null) this.rootId = parsedRoot;

    if (this.jsonBuffer.includes(`"${BEGIN_RENDERING}":`)) this.addMsgType(BEGIN_RENDERING);
    if (this.jsonBuffer.includes(`"${SURFACE_UPDATE}":`)) this.addMsgType(SURFACE_UPDATE);
    if (this.jsonBuffer.includes(`"${DATA_MODEL_UPDATE}":`)) this.addMsgType(DATA_MODEL_UPDATE);
    if (this.jsonBuffer.includes(`"${DELETE_SURFACE}":`)) this.addMsgType(DELETE_SURFACE);
  }

  protected handleCompleteObject(
    obj: Record<string, Json>,
    _sid: string | null,
    messages: ResponsePart[],
  ): boolean {
    this.validateMessage(obj as A2uiMessageValue, false, 'throw');

    let surfaceId: string | null = (obj[SURFACE_ID_KEY] as string | undefined) ?? this.surfaceId;
    if (SURFACE_UPDATE in obj && isObj(obj[SURFACE_UPDATE])) {
      surfaceId =
        ((obj[SURFACE_UPDATE] as Record<string, Json>)[SURFACE_ID_KEY] as string | null) ||
        surfaceId;
    } else if (BEGIN_RENDERING in obj && isObj(obj[BEGIN_RENDERING])) {
      surfaceId =
        ((obj[BEGIN_RENDERING] as Record<string, Json>)[SURFACE_ID_KEY] as string | null) ||
        surfaceId;
    } else if (DELETE_SURFACE in obj) {
      const val = obj[DELETE_SURFACE];
      if (typeof val === 'string') surfaceId = val;
      else if (isObj(val)) {
        surfaceId = (val[SURFACE_ID_KEY] as string | null) || surfaceId;
      }
    }

    this.surfaceId = surfaceId;
    const sid = this.surfaceId ?? 'unknown';

    if (DELETE_SURFACE in obj) {
      if (this.yieldedSurfacesSet.has(sid) || this.bufferedStartMessage) {
        this.deleteSurface(sid);
      }
    }
    if (this.deletedSurfaces.has(sid)) return true;

    if (
      (SURFACE_UPDATE in obj || DELETE_SURFACE in obj) &&
      !this.yieldedSurfacesSet.has(sid) &&
      !this.bufferedStartMessage
    ) {
      if (!this.pendingMessages.has(sid)) this.pendingMessages.set(sid, []);
      this.pendingMessages.get(sid)?.push(obj as A2uiMessageValue);
      return true;
    }

    if (BEGIN_RENDERING in obj) {
      const brVal = obj[BEGIN_RENDERING];
      if (isObj(brVal))
        this.surfaceId = (brVal[SURFACE_ID_KEY] as string | undefined) ?? this.surfaceId;
      this.rootId =
        ((brVal as Record<string, Json> | null)?.['root'] as string | null) ??
        this.rootId ??
        ROOT_ID;
      this.bufferedStartMessage = obj as A2uiMessageValue;

      if (!this.yieldedStartMessages.has(sid)) {
        this.yieldMessages([obj as A2uiMessageValue], messages, true);
        this.yieldedStartMessages.add(sid);
        this.yieldedSurfacesSet.add(sid);
        this.bufferedStartMessage = null;
      }

      const pending = this.pendingMessages.get(sid);
      if (pending) {
        this.pendingMessages.delete(sid);
        for (const pendingMsg of pending) this.handleCompleteObject(pendingMsg, sid, messages);
      }

      this.yieldReachable(messages, false, false);
      return true;
    }

    if (SURFACE_UPDATE in obj) {
      this.addMsgType(SURFACE_UPDATE);
      const suVal = obj[SURFACE_UPDATE];
      if (isObj(suVal) && Array.isArray(suVal[CATALOG_COMPONENTS_KEY])) {
        for (const comp of suVal[CATALOG_COMPONENTS_KEY] as Json[]) {
          if (isObj(comp) && typeof comp['id'] === 'string') {
            this.seenComponents.set(comp['id'], comp);
          }
        }
      }
      this.yieldReachable(messages, true, false);
      return true;
    }

    if (DATA_MODEL_UPDATE in obj) {
      this.addMsgType(DATA_MODEL_UPDATE);
      const dmVal = obj[DATA_MODEL_UPDATE];
      if (isObj(dmVal)) this.updateDataModel(dmVal, messages);
      this.yieldMessages([obj as A2uiMessageValue], messages, true);
      this.yieldReachable(messages, false, false);
      return true;
    }

    if (DELETE_SURFACE in obj) {
      this.yieldMessages([obj as A2uiMessageValue], messages, true);
      return true;
    }

    this.yieldMessages([obj as A2uiMessageValue], messages, true);
    return true;
  }

  protected constructPartialMessage(
    processedComponents: Record<string, Json>[],
    _activeMsgType: string,
  ): A2uiMessageValue {
    return {
      [SURFACE_UPDATE]: {
        [SURFACE_ID_KEY]: this.surfaceId,
        [CATALOG_COMPONENTS_KEY]: processedComponents,
      },
    } as A2uiMessageValue;
  }

  protected deduplicateDataModel(m: A2uiMessageValue): boolean {
    const dm = m[DATA_MODEL_UPDATE];
    if (!isObj(dm)) return true;
    const rawContents = dm['contents'];
    const contentsDict: Record<string, Json> = {};
    if (Array.isArray(rawContents)) {
      for (const entry of rawContents) {
        if (isObj(entry) && 'key' in entry) {
          const key = entry['key'];
          const val =
            entry['valueString'] ??
            entry['valueNumber'] ??
            entry['valueBoolean'] ??
            entry['valueMap'];
          if (key && val !== null && val !== undefined) contentsDict[key as string] = val;
        }
      }
    } else if (isObj(rawContents)) {
      Object.assign(contentsDict, rawContents);
    }
    if (Object.keys(contentsDict).length > 0) {
      let isNew = false;
      for (const [k, v] of Object.entries(contentsDict)) {
        if (this.yieldedDataModel[k] !== v) {
          isNew = true;
          break;
        }
      }
      if (!isNew) return false;
      Object.assign(this.yieldedDataModel, contentsDict);
    }
    return true;
  }
}

// ── v0.9 ─────────────────────────────────────────────────────────────────────

/** Streaming parser for the A2UI v0.9+ protocol. */
export class V09StreamParser extends DirectJsonStreamParser {
  constructor(catalog: A2uiCatalog, opts: {disableValidation?: boolean} = {}) {
    super(catalog, opts, new Set<string>());
    this.defaultRootId = ROOT_ID;
  }

  protected get placeholderComponent(): Record<string, Json> {
    return {
      component: 'Row',
      children: [],
    };
  }

  protected get dataModelMsgType(): string {
    return UPDATE_DATA_MODEL;
  }

  protected isProtocolMsg(obj: Record<string, Json>): boolean {
    return CREATE_SURFACE in obj || UPDATE_COMPONENTS in obj || UPDATE_DATA_MODEL in obj;
  }

  protected sniffMetadata(): void {
    const getLatest = (key: string): string | null => {
      const buf = this.jsonBuffer;
      let idx = buf.length;
      for (;;) {
        idx = buf.lastIndexOf(`"${key}"`, idx - 1);
        if (idx === -1) return null;
        const m = buf.slice(idx).match(new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`));
        if (m) return m[1];
      }
    };

    this.surfaceId = getLatest('surfaceId');
    const parsedRoot = getLatest('root');
    if (parsedRoot !== null) this.rootId = parsedRoot;

    if (this.jsonBuffer.includes(`"${CREATE_SURFACE}":`)) this.addMsgType(CREATE_SURFACE);
    if (this.jsonBuffer.includes(`"${UPDATE_COMPONENTS}":`)) this.addMsgType(UPDATE_COMPONENTS);
    if (this.jsonBuffer.includes(`"${UPDATE_DATA_MODEL}":`)) this.addMsgType(UPDATE_DATA_MODEL);
  }

  protected handleCompleteObject(
    obj: Record<string, Json>,
    _sid: string | null,
    messages: ResponsePart[],
  ): boolean {
    this.validateMessage(obj as A2uiMessageValue, false, 'throw');

    let surfaceId: string | null = (obj[SURFACE_ID_KEY] as string | undefined) ?? this.surfaceId;
    if (UPDATE_COMPONENTS in obj && isObj(obj[UPDATE_COMPONENTS])) {
      surfaceId =
        ((obj[UPDATE_COMPONENTS] as Record<string, Json>)[SURFACE_ID_KEY] as string | null) ||
        surfaceId;
    } else if (CREATE_SURFACE in obj && isObj(obj[CREATE_SURFACE])) {
      surfaceId =
        ((obj[CREATE_SURFACE] as Record<string, Json>)[SURFACE_ID_KEY] as string | null) ||
        surfaceId;
    }

    this.surfaceId = surfaceId;
    const sid = this.surfaceId ?? 'unknown';

    if (CREATE_SURFACE in obj) {
      const val = obj[CREATE_SURFACE];
      if (isObj(val)) this.rootId = (val['root'] as string | undefined) ?? this.rootId ?? ROOT_ID;
      this.bufferedStartMessage = obj as A2uiMessageValue;

      if (!this.yieldedStartMessages.has(sid)) {
        this.yieldMessages([obj as A2uiMessageValue], messages, true);
        this.yieldedStartMessages.add(sid);
        this.yieldedSurfacesSet.add(sid);
        this.bufferedStartMessage = null;
      }
      this.pendingMessages.delete(sid);
      this.yieldReachable(messages, false, false);
      return true;
    }

    if (UPDATE_COMPONENTS in obj) {
      this.addMsgType(UPDATE_COMPONENTS);
      const uc = obj[UPDATE_COMPONENTS] as Record<string, Json>;
      this.rootId = (uc['root'] as string | undefined) ?? this.rootId ?? ROOT_ID;
      if (Array.isArray(uc[CATALOG_COMPONENTS_KEY])) {
        for (const comp of uc[CATALOG_COMPONENTS_KEY] as Json[]) {
          if (isObj(comp) && typeof comp['id'] === 'string') {
            this.seenComponents.set(comp['id'], comp);
          }
        }
      }
      this.yieldReachable(messages, true, false);
      return true;
    }

    if (DELETE_SURFACE in obj) {
      if (!this.yieldedStartMessages.has(sid)) {
        if (!this.pendingMessages.has(sid)) this.pendingMessages.set(sid, []);
        this.pendingMessages.get(sid)?.push(obj as A2uiMessageValue);
        return true;
      }
      this.addMsgType(DELETE_SURFACE);
      this.yieldMessages([obj as A2uiMessageValue], messages, true);
      return true;
    }

    if (UPDATE_DATA_MODEL in obj) {
      this.addMsgType(UPDATE_DATA_MODEL);
      const dm = obj[UPDATE_DATA_MODEL];
      if (isObj(dm)) this.updateDataModel(dm, messages);
      this.yieldMessages([obj as A2uiMessageValue], messages, true);
      return true;
    }

    return false;
  }

  protected constructSniffedDataModelMessage(
    activeMsgType: string,
    deltaMsgPayload: Record<string, Json>,
  ): A2uiMessageValue {
    return {[VERSION_KEY]: VALUE_0_9, [activeMsgType]: deltaMsgPayload} as A2uiMessageValue;
  }

  protected constructPartialMessage(
    processedComponents: Record<string, Json>[],
    _activeMsgType: string,
  ): A2uiMessageValue {
    const payload: Record<string, Json> = {
      [CATALOG_COMPONENTS_KEY]: processedComponents,
    };
    if (this.surfaceId) payload[SURFACE_ID_KEY] = this.surfaceId;
    return {[VERSION_KEY]: VALUE_0_9, [UPDATE_COMPONENTS]: payload} as A2uiMessageValue;
  }

  protected deduplicateDataModel(m: A2uiMessageValue): boolean {
    const udm = m[UPDATE_DATA_MODEL];
    if (!isObj(udm)) return true;
    let isNew = false;
    for (const [k, v] of Object.entries(udm)) {
      if (k !== SURFACE_ID_KEY && k !== 'root' && this.yieldedDataModel[k] !== v) {
        isNew = true;
        break;
      }
    }
    if (!isNew) return false;
    for (const [k, v] of Object.entries(udm)) {
      if (k !== SURFACE_ID_KEY && k !== 'root') this.yieldedDataModel[k] = v;
    }
    return true;
  }
}

// ── Required-fields extraction ───────────────────────────────────────────────

/** Builds a `{componentType: requiredPropertyNames[]}` map from the catalog. */
function extractRequiredFieldsMap(catalog: A2uiCatalog): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const components = catalog.catalogSchema[CATALOG_COMPONENTS_KEY];
  if (!isObj(components)) return map;
  for (const [compName, raw] of Object.entries(components)) {
    if (!isObj(raw)) continue;
    const required = raw['required'];
    if (Array.isArray(required)) {
      const reqs = required.filter((r): r is string => typeof r === 'string' && r !== 'component');
      if (reqs.length > 0) map.set(compName, reqs);
    }
  }
  return map;
}

// ── Factory ──────────────────────────────────────────────────────────────────

/**
 * Creates the appropriate streaming parser for a catalog's version.
 *
 * @param catalog - The catalog (its `version` selects v0.8 vs v0.9 handling).
 * @param opts - `disableValidation: true` turns off schema validation.
 */
export function createStreamParser(
  catalog: A2uiCatalog,
  opts: {disableValidation?: boolean} = {},
): DirectJsonStreamParser {
  if (catalog.version === VERSION_0_8) return new V08StreamParser(catalog, opts);
  return new V09StreamParser(catalog, opts);
}

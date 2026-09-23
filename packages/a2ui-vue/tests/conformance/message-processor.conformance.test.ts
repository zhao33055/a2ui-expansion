/**
 * Conformance runner: `core/message_processor.yaml` against `MessageProcessor`.
 *
 * Ported from the web_core harness `message-processor.conformance.test.ts`,
 * adapted to vitest and — per the analyst's flag — STRICTER: the reference
 * harness registers an empty `Catalog(id, [])` under the id the messages use,
 * which skips component schema validation entirely. Here we instead register
 * our shipping `basicCatalog`'s real component + function implementations
 * under that id, so `createSurface`/`updateComponents` run the genuine
 * `TextApi` zod validation. The corpus hardcodes `catalogId: "test-catalog"`,
 * which our `basicCatalog` (id = the spec URL) does not provide, so we rebuild
 * a `Catalog` under `"test-catalog"` reusing the same real implementations —
 * the surfaces therefore validate against exactly what ships.
 *
 * The two cases pin **cross-surface state isolation**: components and data
 * model writes must land on the named surface only. `expect.surfaces` maps to
 * `processor.model.getSurface(id)` state.
 */
import {describe, it, expect} from 'vitest';
import {
  Catalog,
  MessageProcessor,
  type A2uiMessage,
  type SurfaceModel,
} from '@a2ui/web_core/v0_9';
import {basicCatalog} from '../../src/v0_9/catalog/basic';
import type {VueComponentImplementation} from '../../src/v0_9/index';
import {checkExpectError, loadSuite, type ExpectError} from './harness';

/** One component's flattened properties: `id`, `component`, and the rest. */
type ComponentExpectation = Record<string, unknown> & {id: string};

interface SurfaceExpectation {
  exists?: boolean;
  catalogId?: string;
  sendDataModel?: boolean;
  components?: ComponentExpectation[];
  dataModel?: unknown;
}

interface ConformanceCase {
  name: string;
  catalogPaths?: string[];
  messages?: Array<Record<string, unknown>> | {messages: Array<Record<string, unknown>>};
  expect?: {surfaces?: Record<string, SurfaceExpectation>};
  expectError?: ExpectError;
}

/**
 * The catalog the surfaces bind to. We ship `basicCatalog` (id = spec URL) but
 * the corpus names `catalogId: "test-catalog"`, so rebuild a Catalog under that
 * id reusing the real component + function implementations — this keeps the
 * real zod validation in the loop rather than an empty catalog.
 */
const testCatalog = new Catalog<VueComponentImplementation>(
  'test-catalog',
  [...basicCatalog.components.values()],
  [...basicCatalog.functions.values()],
);

function buildProcessor(): MessageProcessor<VueComponentImplementation> {
  // Register both: `basicCatalog` (what ships, for the id it actually owns)
  // and `testCatalog` (the id the corpus messages reference).
  return new MessageProcessor([basicCatalog, testCatalog]);
}

/** The messages a case processes (bare list or `{messages: [...]}` wrapper). */
function messagesOf(testCase: ConformanceCase): Array<Record<string, unknown>> {
  const raw = testCase.messages ?? [];
  return Array.isArray(raw) ? raw : raw.messages;
}

/**
 * Checks the surface's component graph. The expected list is exhaustive, so an
 * empty one asserts the surface holds no components at all.
 */
function checkComponents(
  surface: SurfaceModel<VueComponentImplementation>,
  expected: ComponentExpectation[],
  reason: string,
): void {
  const ids = [...surface.componentsModel.entries].map(([id]) => id).sort();
  expect(ids, `${reason}: component ids`).toEqual(expected.map(e => e.id).sort());

  for (const entry of expected) {
    const component = surface.componentsModel.get(entry.id);
    expect(component, `${reason}: component ${entry.id}`).toBeDefined();

    for (const [key, value] of Object.entries(entry)) {
      if (key === 'id') continue;
      if (key === 'component') {
        expect(component!.type, `${reason}: ${entry.id} type`).toBe(value);
        continue;
      }
      expect(component!.properties[key], `${reason}: ${entry.id}.${key}`).toEqual(value);
    }
  }
}

function runCase(testCase: ConformanceCase): void {
  const processor = buildProcessor();
  const name = testCase.name;
  const messages = messagesOf(testCase);

  if (testCase.expectError !== undefined) {
    let thrown: unknown;
    try {
      processor.processMessages(messages as unknown as A2uiMessage[]);
    } catch (error) {
      thrown = error;
    }
    checkExpectError(thrown, testCase.expectError, name);
    return;
  }

  processor.processMessages(messages as unknown as A2uiMessage[]);
  const expected = testCase.expect ?? {};

  for (const [surfaceId, expectation] of Object.entries(expected.surfaces ?? {})) {
    const surface = processor.model.getSurface(surfaceId);

    if (expectation.exists === false) {
      expect(surface, `${name}: surface ${surfaceId} is closed`).toBeUndefined();
      continue;
    }
    expect(surface, `${name}: surface ${surfaceId} is open`).toBeDefined();

    if (expectation.catalogId !== undefined) {
      expect(surface!.catalog.id, `${name}: ${surfaceId} catalogId`).toBe(expectation.catalogId);
    }
    if (expectation.sendDataModel !== undefined) {
      expect(surface!.sendDataModel, `${name}: ${surfaceId} sendDataModel`).toBe(
        expectation.sendDataModel,
      );
    }
    if (expectation.dataModel !== undefined) {
      expect(surface!.dataModel.get('/'), `${name}: ${surfaceId} data model`).toEqual(
        expectation.dataModel,
      );
    }
    if (expectation.components !== undefined) {
      checkComponents(surface!, expectation.components, `${name}: ${surfaceId}`);
    }
  }
}

// Loaded eagerly at import time so a missing conformance root fails loudly.
const cases = loadSuite<ConformanceCase>('message_processor');

describe('conformance core/message_processor.yaml', () => {
  it('suite is not empty', () => {
    expect(cases.length).toBeGreaterThan(0);
  });

  for (const testCase of cases) {
    it(testCase.name, () => runCase(testCase));
  }
});

/**
 * Conformance runner: `core/data_model.yaml` against web_core's `DataModel`.
 *
 * Ported from the web_core harness `data-model.conformance.test.ts`, adapting
 * `node:test`/`node:assert` to vitest. The step mapping is identical to the
 * reference harness — `get` reads, `set` writes, `delete` maps to
 * `set(path, undefined)` (web_core removes a key when its value becomes
 * `undefined`), `dispose` detaches every observer. `expect_notified` counts
 * one entry per fired observer; `expect_values` reads each watched path's
 * subscription value afterwards.
 *
 * All protocol behaviour (JSON Pointer resolution, auto-vivification,
 * notification routing, the `DataError` throws) comes from the installed
 * `@a2ui/web_core@0.10.7` — this file only drives the shared dataset.
 */
import {describe, it, expect} from 'vitest';
import {DataModel, type DataSubscription} from '@a2ui/web_core/v0_9';
import {checkExpectError, loadSuite, type ExpectError} from './harness';

interface ConformanceStep {
  op: 'get' | 'set' | 'delete' | 'dispose';
  path?: string;
  value?: unknown;
  expect?: unknown;
  expect_absent?: boolean;
  expect_type?: 'list' | 'object';
  expect_values?: Record<string, unknown>;
  expect_notified?: string[];
  expect_error?: ExpectError;
}

interface ConformanceCase {
  name: string;
  initial?: Record<string, unknown>;
  watch?: string[];
  steps: ConformanceStep[];
}

interface Observer {
  path: string;
  subscription: DataSubscription<unknown>;
  count: number;
}

/** The suite is parsed once and shared; deep-copy before the model mutates it. */
function deepCopy<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

function applyOp(model: DataModel, step: ConformanceStep): void {
  switch (step.op) {
    case 'get': {
      const actual = model.get(step.path!);
      if (step.expect_absent === true) {
        expect(actual).toBeUndefined();
      }
      if (step.expect_type !== undefined) {
        expect(Array.isArray(actual) ? 'list' : 'object').toBe(step.expect_type);
      }
      if ('expect' in step) {
        expect(actual).toEqual(step.expect);
      }
      break;
    }
    case 'set':
      model.set(step.path!, step.value);
      break;
    case 'delete':
      // web_core removes a key when its value becomes `undefined`.
      model.set(step.path!, undefined);
      break;
    case 'dispose':
      model.dispose();
      break;
    default:
      throw new Error(`Unknown data_model op: ${String(step.op)}`);
  }
}

function runCase(testCase: ConformanceCase): void {
  const model = new DataModel(deepCopy(testCase.initial) ?? {});
  const observers: Observer[] = (testCase.watch ?? []).map(watchPath => {
    const observer: Observer = {path: watchPath, count: 0, subscription: undefined!};
    observer.subscription = model.subscribe(watchPath, () => observer.count++);
    return observer;
  });

  testCase.steps.forEach((step, index) => {
    const reason = `${testCase.name} step ${index} (${step.op})`;
    for (const observer of observers) {
      observer.count = 0;
    }

    if (step.expect_error !== undefined) {
      // Capture the thrown error so the harness can check both the message
      // regex and the conformance category (0.10.7 throws `A2uiDataError`).
      let thrown: unknown;
      try {
        applyOp(model, step);
      } catch (error) {
        thrown = error;
      }
      checkExpectError(thrown, step.expect_error, reason);
      return;
    }

    applyOp(model, step);

    if (step.expect_notified !== undefined) {
      const notified: string[] = [];
      for (const observer of observers) {
        for (let i = 0; i < observer.count; i++) {
          notified.push(observer.path);
        }
      }
      expect(notified.sort(), `${reason}: notified observers`).toEqual(
        [...step.expect_notified].sort(),
      );
    }

    for (const [path, expected] of Object.entries(step.expect_values ?? {})) {
      const observer = observers.find(o => o.path === path);
      expect(observer, `${reason}: ${path} is not watched`).toBeDefined();
      expect(observer!.subscription.value, `${reason}: ${path}`).toEqual(expected);
    }
  });
}

// Loaded eagerly at import time: a missing conformance root throws here, so
// the whole suite fails loudly with one clear error.
const cases = loadSuite<ConformanceCase>('data_model');

describe('conformance core/data_model.yaml', () => {
  it('suite is not empty', () => {
    expect(cases.length).toBeGreaterThan(0);
  });

  for (const testCase of cases) {
    it(testCase.name, () => runCase(testCase));
  }
});

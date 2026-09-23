/**
 * Conformance harness (Phase 4 Layer L0).
 *
 * Language-SDK plumbing required by `conformance/README`: loads the shared YAML
 * case corpus and matches `expectError` entries against the error classes the
 * installed `@a2ui/web_core` (0.10.7) actually throws. It does not implement
 * any protocol behaviour — parsing, dispatch and state all come from web_core.
 *
 * Ported from `renderers/web_core/tests/conformance/harness.ts` in the A2UI
 * reference checkout. One deliberate deviation: that harness walks up the
 * monorepo tree to find `conformance/`, but this package is standalone, so the
 * root is the fixed reference checkout path (overridable via
 * `A2UI_CONFORMANCE_ROOT`) and fails loudly if it is missing.
 */

import {existsSync, readFileSync} from 'node:fs';
import * as path from 'node:path';
import {expect} from 'vitest';
import {
  A2uiDataError,
  A2uiError,
  A2uiStateError,
  A2uiValidationError,
} from '@a2ui/web_core/v0_9';
import {parse as parseYaml} from 'yaml';

/** Local read-only reference checkout of the A2UI repo. */
const DEFAULT_CONFORMANCE_ROOT = 'C:/Users/Jason/Documents/github/a2ui/conformance';

/**
 * Locates the `conformance/` directory. Fails loudly (no silent skip) when the
 * reference checkout is absent, mirroring the web_core harness behaviour.
 */
export function conformanceRoot(): string {
  const root = process.env.A2UI_CONFORMANCE_ROOT ?? DEFAULT_CONFORMANCE_ROOT;
  if (!existsSync(path.join(root, 'conformance_schema.json'))) {
    throw new Error(
      `Conformance root not found: "${root}" does not contain conformance_schema.json. ` +
        'Expected the A2UI reference checkout at the default path, or set the ' +
        'A2UI_CONFORMANCE_ROOT environment variable to a checkout that has a ' +
        'conformance/ directory.',
    );
  }
  return root;
}

/**
 * Loads a conformance suite, for example `data_model` (reads
 * `core/data_model.yaml`).
 */
export function loadSuite<T>(name: string): T[] {
  const file = path.join(conformanceRoot(), 'core', `${name}.yaml`);
  if (!existsSync(file)) {
    throw new Error(`Conformance suite not found: ${file}`);
  }
  const parsed = parseYaml(readFileSync(file, 'utf8'));
  if (!Array.isArray(parsed)) {
    throw new Error(`Conformance suite ${name} must be a list of cases.`);
  }
  return parsed as T[];
}

/**
 * The `ExpectError` shape from conformance_schema.json: a bare string (treated
 * as a message regex) or an object with a conformance `category`, an optional
 * `message` regex, and optional `details`.
 */
export type ExpectError =
  | string
  | {category?: string; message?: string; details?: Array<{path: string; code: string}>};

/**
 * Maps conformance error categories to the error classes web_core 0.10.7
 * actually throws. 0.10.7's taxonomy is flatter than the conformance enum
 * (classes carry a machine-readable `code`): DataModel path errors throw
 * `A2uiDataError`, zod / message validation throws `A2uiValidationError`, and
 * structural problems (unknown catalog, missing or duplicate surface) throw
 * `A2uiStateError`.
 *
 * Only `DataError` occurs in the L0 suites (data_model + message_processor);
 * `ParseError` / `RecursionError` / `CompileError` have no dedicated 0.10.7
 * class yet (they predate MessageProcessor) — add entries here when the L1
 * validator cases land.
 */
const CATEGORY_CHECKS: Record<string, (error: Error) => boolean> = {
  DataError: error => error instanceof A2uiDataError,
  ValidationError: error => error instanceof A2uiValidationError,
  CatalogError: error => error instanceof A2uiStateError && /catalog/i.test(error.message),
  IntegrityError: error => error instanceof A2uiStateError,
};

/**
 * Asserts that `error.details` (0.10.7's `A2uiValidationError.details`)
 * contains an entry for every `{path, code}` pair the case expects. The codes
 * come from the Python agent SDK vocabulary (`missing_field` /
 * `type_mismatch` / `invalid_value` / …) — each language harness translates
 * its native schema-finding vocabulary into these at its own boundary.
 */
export function checkDetails(
  error: A2uiValidationError,
  expected: Array<{path: string; code: string}> | undefined,
  reason: string,
): void {
  const details: Array<{path?: unknown; code?: unknown}> = (error.details ?? []) as Array<
    {path?: unknown; code?: unknown}
  >;
  for (const entry of expected ?? []) {
    const found = details.find(d => d.path === entry.path && d.code === entry.code);
    expect(
      found,
      `${reason}: details must contain {path: "${entry.path}", code: "${entry.code}"}; ` +
        `got ${JSON.stringify(details)}`,
    ).toBeDefined();
  }
}

/**
 * Asserts that `thrown` satisfies an `ExpectError` expectation: it must be an
 * Error, its message must match the expected regex, and (for object form) its
 * class must satisfy the mapped category. An unknown category still requires
 * an `A2uiError` so an unrelated throw cannot pass silently.
 */
export function checkExpectError(thrown: unknown, expected: ExpectError, reason: string): void {
  expect(thrown, `${reason}: expected an error to be thrown`).toBeInstanceOf(Error);
  const error = thrown as Error;

  const message = typeof expected === 'string' ? expected : (expected.message ?? '');
  if (message) {
    expect(error.message, `${reason}: error message`).toMatch(new RegExp(message));
  }

  const details = typeof expected === 'string' ? undefined : expected.details;
  if (details) {
    expect(
      error,
      `${reason}: expected details on an A2uiValidationError`,
    ).toBeInstanceOf(A2uiValidationError);
    checkDetails(error as A2uiValidationError, details, reason);
  }

  const category = typeof expected === 'string' ? undefined : expected.category;
  if (category) {
    const check = CATEGORY_CHECKS[category];
    if (check) {
      expect(check(error), `${reason}: expected category "${category}", got ${error.name}`).toBe(
        true,
      );
    } else {
      expect(error, `${reason}: expected an A2uiError for category "${category}"`).toBeInstanceOf(
        A2uiError,
      );
    }
  }
}

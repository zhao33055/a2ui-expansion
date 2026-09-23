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

import {deepStrictEqual, ok} from 'node:assert/strict';

import {A2uiError, A2uiErrorDetail, CATEGORY_TO_ERROR, alignErrorMatch} from '../../src/errors.js';
import type {ResponsePart} from '../../src/parser/response_part.js';
import type {ExpectedPart, ExpectError} from './types.js';

/** Thrown by the runner when a case fails. */
export class ConformanceAssertionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConformanceAssertionError';
  }
}

/**
 * Assert that `fn` throws an error whose type and message match
 * `expectError`. Mirrors the Python `assert_raises` context manager.
 */
export function assertRaises(expectError: ExpectError, fn: () => unknown): void {
  let expectedClass: typeof A2uiError = A2uiError;
  let message: string | undefined;
  let details: Array<{path: string; code: string}> | undefined;

  if (typeof expectError === 'string') {
    expectedClass = A2uiError;
    message = expectError;
  } else {
    const category = expectError.category;
    expectedClass = (CATEGORY_TO_ERROR as Record<string, typeof A2uiError>)[category] ?? A2uiError;
    message = expectError.message;
    details = expectError.details;
  }

  let thrown: unknown;
  try {
    fn();
  } catch (e) {
    thrown = e;
  }

  if (thrown === undefined) {
    throw new ConformanceAssertionError('Expected an error to be thrown but none was.');
  }
  if (!(thrown instanceof expectedClass)) {
    throw new ConformanceAssertionError(
      `Expected error type ${expectedClass.name} but got ` +
        `${thrown instanceof Error ? thrown.constructor.name : typeof thrown}.`,
    );
  }

  const actualMessage = thrown instanceof Error ? String(thrown) : String(thrown);
  if (message) {
    const re = alignErrorMatch(message);
    if (!re.test(actualMessage)) {
      throw new ConformanceAssertionError(
        `Expected error message to match /${re}/ but was: ${actualMessage}`,
      );
    }
  }

  if (details) {
    const actualDetails: A2uiErrorDetail[] = (thrown as A2uiError).details ?? [];
    for (const expected of details) {
      const found = actualDetails.some(d => d.path === expected.path && d.code === expected.code);
      if (!found) {
        throw new ConformanceAssertionError(
          `Expected validation detail path='${expected.path}' code='${
            expected.code
          }' not found in: ` + JSON.stringify(actualDetails),
        );
      }
    }
  }
}

/**
 * Assert that actual response parts deep-match the expected parts.
 *
 * - `text` is compared after trimming both sides.
 * - `a2uiJson` is compared for deep equality against `a2ui` (defaulting to
 *   `undefined` on either side).
 */
export function assertPartsMatch(actualParts: ResponsePart[], expectedParts: ExpectedPart[]): void {
  deepStrictEqual(
    actualParts.length,
    expectedParts.length,
    `parts length mismatch: got ${actualParts.length}, want ${expectedParts.length}`,
  );
  for (let i = 0; i < actualParts.length; i++) {
    const actual = actualParts[i];
    const expected = expectedParts[i];
    const expText = expected.text ?? '';
    deepStrictEqual(
      actual.text.trim(),
      expText.trim(),
      `part[${i}].text: got '${actual.text}', want '${expText}'`,
    );
    deepStrictEqual(actual.a2uiJson ?? null, expected.a2ui ?? null, `part[${i}].a2ui mismatch`);
  }
}

/** Collapse all whitespace, for substring-containment checks. */
function normalizeWhitespace(s: string): string {
  return s.replace(/\s+/g, '');
}

/**
 * Assert that `output` contains every substring in `substrings`, comparing
 * after whitespace normalization.
 */
export function assertContains(output: string, substrings: string[]): void {
  const normalizedOutput = normalizeWhitespace(output);
  for (const sub of substrings) {
    const normalizedSub = normalizeWhitespace(sub);
    ok(
      normalizedOutput.includes(normalizedSub),
      'Expected output to contain (after whitespace normalization): ' + `${JSON.stringify(sub)}`,
    );
  }
}

/** Assert that `output` contains none of the substrings. */
export function assertNotContains(output: string, substrings: string[]): void {
  const normalizedOutput = normalizeWhitespace(output);
  for (const sub of substrings) {
    const normalizedSub = normalizeWhitespace(sub);
    ok(
      !normalizedOutput.includes(normalizedSub),
      'Expected output NOT to contain (after whitespace normalization): ' +
        `${JSON.stringify(sub)}`,
    );
  }
}

/** Generic deep-equality assertion. */
export function assertDeepEqual(actual: unknown, expected: unknown, msg?: string): void {
  deepStrictEqual(actual, expected, msg);
}

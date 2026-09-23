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

import {describe, expect, it} from 'vitest';

import {loadCases} from './loader.js';
import {handlers} from './handlers.js';
import {printReport, summarize} from './reporter.js';
import {runCase} from './runner.js';

const SUITE = 'inference_format';
const cases = loadCases('agent/inference_format.yaml');

describe(`${SUITE} conformance`, () => {
  it('loads the vector file', () => {
    expect(cases.length).toBeGreaterThan(0);
  });

  for (const testCase of cases) {
    it(`[${testCase.action}] ${testCase.name}`, () => {
      const result = runCase(testCase, handlers);
      // Skip is a valid state while a phase is unimplemented; only failures
      // should fail the suite.
      expect(result.status, result.detail ?? result.reason).not.toBe('fail');
    });
  }

  it('reports the suite summary', () => {
    const summary = summarize(
      SUITE,
      cases.map(tc => runCase(tc, handlers)),
    );
    expect(printReport(summary)).toBe(true);
  });
});

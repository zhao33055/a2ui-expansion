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

import {
  assertContains,
  assertDeepEqual,
  assertNotContains,
  assertPartsMatch,
  assertRaises,
  ConformanceAssertionError,
} from './assertions.js';
import type {CaseResult, CatalogSetup, ExpectedPart, StreamStep, TestCase} from './types.js';
import type {ResponsePart} from '../../src/parser/response_part.js';

/** The shape a streaming parser handler must return. */
export interface StreamParser {
  processChunk(chunk: string): ResponsePart[];
}

/**
 * The conformance handler registry. Each optional member is implemented in a
 * later phase; while a member is absent the runner reports the corresponding
 * cases as `skip`.
 */
export interface ConformanceHandlers {
  // ── P2: inference_format.yaml ──
  selectCatalog?: (args: Record<string, unknown>) => {
    catalogId?: string;
    catalogSchema?: Record<string, unknown>;
  };
  loadCatalog?: (
    catalogConfigs: Array<{name: string; path: string}>,
    modifiers: string[],
  ) => {
    catalogSchema?: Record<string, unknown>;
    supportedCatalogIds?: string[];
  };
  generatePrompt?: (args: Record<string, unknown>) => string;

  // ── P3: parser.yaml ──
  parseFull?: (content: string) => ResponsePart[];
  fixPayload?: (payload: string) => Record<string, unknown>[];
  hasParts?: (content: string) => boolean;

  // ── P4: streaming_parser.yaml ──
  createStreamParser?: (
    catalog: CatalogSetup,
    opts?: {disableValidation?: boolean},
  ) => StreamParser;
}

/** Map of the skip-reason per action, used to explain unimplemented cases. */
const SKIP_REASON: Record<string, string> = {
  select_catalog: 'P2: selectCatalog not implemented',
  load_catalog: 'P2: loadCatalog not implemented',
  generate_prompt: 'P2: generatePrompt not implemented',
  parse_full: 'P3: parseFull not implemented',
  fix_payload: 'P3: fixPayload not implemented',
  has_parts: 'P3: hasParts not implemented',
  process_chunk: 'P4: createStreamParser not implemented',
};

function skip(name: string, action: string, reason: string): CaseResult {
  return {name, action, status: 'skip', reason};
}

function fail(name: string, action: string, error: unknown): CaseResult {
  return {
    name,
    action,
    status: 'fail',
    detail:
      error instanceof ConformanceAssertionError
        ? error.message
        : error instanceof Error
          ? `${error.name}: ${error.message}`
          : String(error),
  };
}

function pass(name: string, action: string): CaseResult {
  return {name, action, status: 'pass'};
}

/**
 * Execute a single case against the handler registry. Returns a `skip` result
 * when the action's handler has not yet been registered.
 */
export function runCase(testCase: TestCase, handlers: ConformanceHandlers): CaseResult {
  const {name, action} = testCase;
  try {
    switch (action) {
      case 'select_catalog':
        return runSelectCatalog(testCase, handlers, name);
      case 'load_catalog':
        return runLoadCatalog(testCase, handlers, name);
      case 'generate_prompt':
        return runGeneratePrompt(testCase, handlers, name);
      case 'parse_full':
        return runParseFull(testCase, handlers, name);
      case 'fix_payload':
        return runFixPayload(testCase, handlers, name);
      case 'has_parts':
        return runHasParts(testCase, handlers, name);
      case 'process_chunk':
        return runProcessChunk(testCase, handlers, name);
      default:
        return skip(name, action, `unknown action: ${action}`);
    }
  } catch (e) {
    return fail(name, action, e);
  }
}

function runSelectCatalog(
  testCase: TestCase,
  handlers: ConformanceHandlers,
  name: string,
): CaseResult {
  const handler = handlers.selectCatalog;
  if (!handler) return skip(name, testCase.action, SKIP_REASON.select_catalog);
  const args = (testCase.args ?? {}) as Record<string, unknown>;
  if (testCase.expect_error) {
    assertRaises(testCase.expect_error, () => handler(args));
    return pass(name, testCase.action);
  }
  const result = handler(args);
  if (testCase.expect_selected) {
    assertDeepEqual(result.catalogId, testCase.expect_selected, 'expect_selected mismatch');
  }
  if (testCase.expect_catalog_schema) {
    assertDeepEqual(
      result.catalogSchema,
      testCase.expect_catalog_schema,
      'expect_catalog_schema mismatch',
    );
  }
  return pass(name, testCase.action);
}

function runLoadCatalog(
  testCase: TestCase,
  handlers: ConformanceHandlers,
  name: string,
): CaseResult {
  const handler = handlers.loadCatalog;
  if (!handler) return skip(name, testCase.action, SKIP_REASON.load_catalog);
  const catalogConfigs = testCase.catalog_configs ?? [];
  const modifiers = testCase.modifiers ?? [];
  const result = handler(catalogConfigs, modifiers);
  const expect = (testCase.expect ?? {}) as {
    catalog_schema?: Record<string, unknown>;
    supported_catalog_ids?: string[];
  };
  if (expect.catalog_schema) {
    assertDeepEqual(result.catalogSchema, expect.catalog_schema, 'catalog_schema mismatch');
  }
  if (expect.supported_catalog_ids) {
    assertDeepEqual(
      result.supportedCatalogIds,
      expect.supported_catalog_ids,
      'supported_catalog_ids mismatch',
    );
  }
  return pass(name, testCase.action);
}

function runGeneratePrompt(
  testCase: TestCase,
  handlers: ConformanceHandlers,
  name: string,
): CaseResult {
  const handler = handlers.generatePrompt;
  if (!handler) return skip(name, testCase.action, SKIP_REASON.generate_prompt);
  const args = (testCase.args ?? {}) as Record<string, unknown>;
  const output = handler(args);
  if (testCase.expect_contains) {
    assertContains(output, testCase.expect_contains);
  }
  if (testCase.expect_not_contains) {
    assertNotContains(output, testCase.expect_not_contains);
  }
  return pass(name, testCase.action);
}

function runParseFull(testCase: TestCase, handlers: ConformanceHandlers, name: string): CaseResult {
  const handler = handlers.parseFull;
  if (!handler) return skip(name, testCase.action, SKIP_REASON.parse_full);
  const content = testCase.input ?? '';
  if (testCase.expect_error) {
    assertRaises(testCase.expect_error, () => handler(content));
    return pass(name, testCase.action);
  }
  const parts = handler(content);
  assertPartsMatch(parts, (testCase.expect ?? []) as ExpectedPart[]);
  return pass(name, testCase.action);
}

function runFixPayload(
  testCase: TestCase,
  handlers: ConformanceHandlers,
  name: string,
): CaseResult {
  const handler = handlers.fixPayload;
  if (!handler) return skip(name, testCase.action, SKIP_REASON.fix_payload);
  const content = testCase.input ?? '';
  if (testCase.expect_error) {
    assertRaises(testCase.expect_error, () => handler(content));
    return pass(name, testCase.action);
  }
  const result = handler(content);
  assertDeepEqual(result, testCase.expect, 'fix_payload mismatch');
  return pass(name, testCase.action);
}

function runHasParts(testCase: TestCase, handlers: ConformanceHandlers, name: string): CaseResult {
  const handler = handlers.hasParts;
  if (!handler) return skip(name, testCase.action, SKIP_REASON.has_parts);
  const content = testCase.input ?? '';
  const result = handler(content);
  assertDeepEqual(result, testCase.expect, 'has_parts mismatch');
  return pass(name, testCase.action);
}

function runProcessChunk(
  testCase: TestCase,
  handlers: ConformanceHandlers,
  name: string,
): CaseResult {
  const factory = handlers.createStreamParser;
  if (!factory) {
    return skip(name, testCase.action, SKIP_REASON.process_chunk);
  }
  const catalog = testCase.catalog;
  if (!catalog) {
    throw new ConformanceAssertionError(`process_chunk case ${name} is missing a catalog config`);
  }
  const streamParser = factory(catalog, {
    disableValidation: testCase.disable_validation,
  });

  const steps: StreamStep[] =
    testCase.steps ??
    (testCase.input !== undefined
      ? [
          {
            input: testCase.input as string,
            expect: (testCase.expect as ExpectedPart[]) ?? [],
            expect_error: testCase.expect_error,
          },
        ]
      : []);

  for (const step of steps) {
    const expectError = step.expect_error;
    if (expectError) {
      assertRaises(expectError, () => streamParser.processChunk(step.input));
    } else {
      const parts = streamParser.processChunk(step.input);
      assertPartsMatch(parts, step.expect ?? []);
    }
  }
  return pass(name, testCase.action);
}

/**
 * Run an entire suite of cases through the handler registry.
 */
export function runSuite(
  _suite: string,
  testCases: TestCase[],
  handlers: ConformanceHandlers,
): CaseResult[] {
  return testCases.map(tc => runCase(tc, handlers));
}

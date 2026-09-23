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
 * TypeScript types for the conformance YAML vectors.
 *
 * The vectors are intentionally permissive: the loader passes YAML through
 * with only a little post-processing (string schema paths are resolved to
 * inline objects). Any fields not explicitly typed fall through to the
 * index signature.
 */

/** `expect_error` — either a bare regex string or a category + message object. */
export type ExpectError =
  | string
  | {
      category: string;
      message?: string;
      details?: Array<{path: string; code: string}>;
    };

/** A single expected response part (text and/or a2ui messages). */
export interface ExpectedPart {
  text?: string;
  a2ui?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

/** One step of a streaming `process_chunk` case. */
export interface StreamStep {
  input: string;
  expect?: ExpectedPart[];
  expect_error?: ExpectError;
}

/** Catalog configuration block (streaming / validator cases). */
export interface CatalogSetup {
  version: string;
  name?: string;
  s2c_schema?: Record<string, unknown>;
  catalog_schema?: Record<string, unknown>;
  common_types_schema?: Record<string, unknown>;
  custom_cuttable_keys?: string[];
}

/**
 * A single conformance test case. The concrete shape depends on `action`;
 * the fields below are the union of all known fields across the three
 * agent-side suites.
 */
export interface TestCase {
  name: string;
  description?: string;
  action: string;
  catalog?: CatalogSetup;
  args?: Record<string, unknown>;
  input?: string;
  steps?: StreamStep[];
  expect?: unknown;
  expect_selected?: string;
  expect_catalog_schema?: Record<string, unknown>;
  expect_contains?: string[];
  expect_not_contains?: string[];
  expect_output?: string;
  expect_error?: ExpectError;
  disable_validation?: boolean;
  catalog_configs?: Array<{name: string; path: string}>;
  modifiers?: string[];
  [key: string]: unknown;
}

/** The result of executing a single case. */
export interface CaseResult {
  name: string;
  action: string;
  status: 'pass' | 'fail' | 'skip';
  /** Skip reason (when status === 'skip'). */
  reason?: string;
  /** Failure detail: expected vs actual (when status === 'fail'). */
  detail?: string;
}

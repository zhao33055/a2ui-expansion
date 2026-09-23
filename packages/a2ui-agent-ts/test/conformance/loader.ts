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

import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parse as parseYaml} from 'yaml';

import type {TestCase} from './types.js';

/** Directory of this module, derived from `import.meta.url` (ESM-safe). */
const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));

/** Name of the sentinel file that marks the monorepo `conformance/` directory. */
const SENTINEL = 'conformance_schema.json';
/** Name of the subdirectory that holds the sentinel. */
const CONFORMANCE_SUBDIR = 'conformance';

/**
 * Local read-only reference checkout of the A2UI repo. This workspace is a
 * standalone checkout (no sibling `conformance/` dir), so the conformance
 * vectors live in the reference checkout instead. Override with the
 * `A2UI_CONFORMANCE_ROOT` environment variable for a different path.
 */
const DEFAULT_CONFORMANCE_ROOT = 'C:/Users/Jason/Documents/github/a2ui/conformance';

/**
 * Locates the `conformance/` directory. First tries the `A2UI_CONFORMANCE_ROOT`
 * env var (defaulting to the local reference checkout); if that is absent or
 * invalid, falls back to walking upward from `startDir` (the monorepo layout,
 * where `test/` and `conformance/` are siblings under the repo root). Fails
 * loudly (no silent skip) when neither is found.
 */
export function findConformanceDir(startDir: string): string {
  // 1. Explicit / default reference-checkout root (standalone workspaces).
  const root = process.env.A2UI_CONFORMANCE_ROOT ?? DEFAULT_CONFORMANCE_ROOT;
  if (existsSync(path.join(root, SENTINEL))) {
    return root;
  }

  // 2. Fall back to the monorepo layout: walk upward from `startDir`.
  let dir = path.resolve(startDir);
  for (;;) {
    const candidate = path.join(dir, CONFORMANCE_SUBDIR);
    if (
      existsSync(path.join(candidate, SENTINEL)) ||
      // Allow startDir itself to already be the conformance dir.
      existsSync(path.join(dir, SENTINEL))
    ) {
      return existsSync(path.join(dir, SENTINEL)) ? dir : candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error(
        `Could not locate conformance dir (no conformance/${SENTINEL} found above ${startDir})`,
      );
    }
    dir = parent;
  }
}

/** Resolve a `conformance/`-relative path to an absolute filesystem path. */
export function conformancePath(relative: string, conformanceDir: string): string {
  return path.resolve(conformanceDir, relative);
}

/** Read and parse a JSON file. */
function readJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, 'utf-8'));
}

/**
 * If `value` is a string, treat it as a `conformance/`-relative path and load
 * the referenced JSON, returning the parsed object. Non-string values pass
 * through unchanged.
 */
function maybeLoadSchema(value: unknown, conformanceDir: string): unknown {
  if (typeof value === 'string') {
    return readJson(conformancePath(value, conformanceDir));
  }
  return value ?? {};
}

/**
 * Post-process a raw YAML case: resolve string schema paths inside the
 * `catalog` block to inline schema objects.
 */
function resolveCaseSchemas(testCase: TestCase, conformanceDir: string): TestCase {
  const catalog = testCase.catalog;
  if (catalog) {
    catalog.s2c_schema = maybeLoadSchema(catalog.s2c_schema, conformanceDir) as
      Record<string, unknown> | undefined;
    catalog.catalog_schema = maybeLoadSchema(catalog.catalog_schema, conformanceDir) as
      Record<string, unknown> | undefined;
    catalog.common_types_schema = maybeLoadSchema(catalog.common_types_schema, conformanceDir) as
      Record<string, unknown> | undefined;
  }
  return testCase;
}

/**
 * Load a conformance vector file and return its test cases.
 *
 * @param relative - Path to the vector file, relative to `conformance/`
 *   (e.g. `"agent/parser.yaml"`).
 * @param startDir - Directory used to anchor the upward search for the
 *   conformance root (default: this file's directory).
 */
export function loadCases(relative: string, startDir: string = THIS_DIR): TestCase[] {
  const conformanceDir = findConformanceDir(startDir);
  const filePath = conformancePath(relative, conformanceDir);
  const raw = parseYaml(readFileSync(filePath, 'utf-8')) as TestCase[];
  return raw.map(tc => resolveCaseSchemas(tc, conformanceDir));
}

/**
 * Resolve an arbitrary `conformance/`-relative path (used by handlers for
 * example directories, catalog files, etc.).
 */
export function resolveConformanceRef(relative: string, startDir: string = THIS_DIR): string {
  const conformanceDir = findConformanceDir(startDir);
  return conformancePath(relative, conformanceDir);
}

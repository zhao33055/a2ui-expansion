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
 *
 * Ported to TypeScript and modified by JasonZhao <heqizhao@aliyun.com>.
 */

import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import {A2uiCatalogError} from '../errors.js';
import {
  COMMON_TYPES_SCHEMA_KEY,
  SPECIFICATION_DIR,
  SPEC_VERSION_MAP,
  type CatalogSchema,
} from './constants.js';

/** Directory of this module, derived from `import.meta.url` (ESM-safe). */
const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));

/**
 * Local read-only reference checkout of the A2UI repo. This package is built as
 * a standalone workspace (no `specification/` dir alongside `src/`), so the
 * bundled spec schemas live in the reference checkout. Override with the
 * `A2UI_REPO_ROOT` environment variable for a different path.
 */
const DEFAULT_REPO_ROOT = 'C:/Users/Jason/Documents/github/a2ui';

/**
 * Locates the repository root (the directory containing `specification/`).
 *
 * Resolution order:
 * 1. The `A2UI_REPO_ROOT` env var (defaulting to the local reference checkout)
 *    — used when the package is consumed as a standalone workspace.
 * 2. Walking upward from `startDir` — the monorepo layout, where this package
 *    sits under the A2UI repo and `specification/` is a sibling of `src/`.
 *
 * Returns `null` only when neither resolves, so callers keep their existing
 * "could not locate" error.
 */
export function findRepoRoot(startDir: string): string | null {
  // 1. Explicit / default reference-checkout root (standalone workspaces).
  const root = process.env.A2UI_REPO_ROOT ?? DEFAULT_REPO_ROOT;
  if (existsSync(path.join(root, SPECIFICATION_DIR))) {
    return root;
  }

  // 2. Fall back to the monorepo layout: walk upward from `startDir`.
  let dir = path.resolve(startDir);
  for (;;) {
    if (existsSync(path.join(dir, SPECIFICATION_DIR))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      return null;
    }
    dir = parent;
  }
}

function readJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, 'utf-8'));
}

/**
 * Loads a bundled spec schema (server-to-client or common-types) for the given
 * protocol version from the source repository. Mirrors
 * `load_from_bundled_resource` in the Python SDK (repo-source fallback only,
 * which is the path relevant for a source-tree build).
 *
 * @param version - Protocol version (e.g. `"0.9.1"`).
 * @param resourceKey - `SERVER_TO_CLIENT_SCHEMA_KEY` or
 *   `COMMON_TYPES_SCHEMA_KEY`.
 * @param startDir - Directory used to anchor the repo-root search.
 */
export function loadFromBundledResource(
  version: string,
  resourceKey: string,
  startDir: string = THIS_DIR,
): CatalogSchema {
  const specMap = SPEC_VERSION_MAP[version];
  if (!specMap) {
    throw new A2uiCatalogError(`Unknown A2UI version: ${version}`);
  }
  const relPath = specMap[resourceKey];
  if (!relPath) {
    if (resourceKey === COMMON_TYPES_SCHEMA_KEY) return {};
    throw new A2uiCatalogError(
      `Resource key '${resourceKey}' not found in specification map for version ${version}`,
    );
  }
  const repoRoot = findRepoRoot(startDir);
  if (!repoRoot) {
    throw new A2uiCatalogError(
      `Could not locate the '${SPECIFICATION_DIR}/' directory above ${startDir}`,
    );
  }
  const sourcePath = path.join(repoRoot, relPath);
  if (!existsSync(sourcePath)) {
    throw new A2uiCatalogError(`Could not load schema: ${sourcePath} not found`);
  }
  return readJson(sourcePath) as CatalogSchema;
}

/** Resolves the absolute path to a repo-relative file (e.g. a catalog JSON). */
export function resolveSpecPath(relPath: string, startDir: string = THIS_DIR): string {
  const repoRoot = findRepoRoot(startDir);
  if (!repoRoot) {
    throw new A2uiCatalogError(
      `Could not locate the '${SPECIFICATION_DIR}/' directory above ${startDir}`,
    );
  }
  return path.join(repoRoot, relPath);
}

/** Convenience alias: resolve any repo-relative file to an absolute path. */
export const resolveRepoFile = resolveSpecPath;

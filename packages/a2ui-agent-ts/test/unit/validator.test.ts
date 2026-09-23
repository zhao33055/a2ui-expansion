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

import {globSync, readFileSync} from 'node:fs';
import path from 'node:path';

import {describe, expect, it, beforeAll} from 'vitest';

import {A2uiIntegrityError, A2uiValidationError, A2uiCatalogError} from '../../src/errors.js';
import {CATEGORY_TO_ERROR} from '../../src/errors.js';
import {A2uiCatalog, CatalogConfig} from '../../src/schema/catalog.js';
import {resolveRepoFile} from '../../src/schema/spec_loader.js';

const BASIC_CATALOG_REL = 'specification/v0_9_1/catalogs/basic/catalog.json';
const EXAMPLES_REL = 'specification/v0_9_1/catalogs/basic/examples/*.json';

let catalog: A2uiCatalog;
let exampleFiles: string[];

beforeAll(() => {
  const catalogPath = resolveRepoFile(BASIC_CATALOG_REL);
  const config = CatalogConfig.fromPath('basic', catalogPath);
  catalog = A2uiCatalog.fromConfig(config, '0.9.1');
  exampleFiles = globSync(resolveRepoFile(EXAMPLES_REL)).filter(f => f.endsWith('.json'));
});

describe('A2uiValidator — official basic examples', () => {
  it('loads the basic catalog', () => {
    expect(catalog.catalogId).toContain('basic/catalog.json');
    expect(catalog.version).toBe('0.9.1');
  });

  it('validates all official examples', () => {
    expect(exampleFiles.length).toBeGreaterThan(0);
    for (const file of exampleFiles) {
      const raw = JSON.parse(readFileSync(file, 'utf-8')) as {messages: unknown};
      const messages = raw.messages;
      expect(Array.isArray(messages), `example has no messages array: ${path.basename(file)}`).toBe(
        true,
      );
      // Should not throw.
      catalog.validate(messages as Record<string, unknown>[]);
    }
  }, 30000);
});

describe('A2uiValidator — deliberate errors', () => {
  const surfaceId = 'test-surface';

  it('reports missing root as IntegrityError', () => {
    // A full payload (has createSurface) whose component tree lacks id:"root".
    const payload = [
      {version: 'v0.9.1', createSurface: {surfaceId, catalogId: 'std'}},
      {
        version: 'v0.9.1',
        updateComponents: {
          surfaceId,
          components: [{id: 'c1', component: 'Text', text: 'hi'}],
        },
      },
    ];
    expect(() => catalog.validate(payload as Record<string, unknown>[])).toThrow(
      A2uiIntegrityError,
    );
    expect(() => catalog.validate(payload as Record<string, unknown>[])).toThrow(/root/);
  });

  it('reports a dangling reference as IntegrityError', () => {
    // root references 'missing' which is never defined.
    const payload = [
      {version: 'v0.9.1', createSurface: {surfaceId, catalogId: 'std'}},
      {
        version: 'v0.9.1',
        updateComponents: {
          surfaceId,
          components: [{id: 'root', component: 'Column', children: ['missing']}],
        },
      },
    ];
    expect(() => catalog.validate(payload as Record<string, unknown>[])).toThrow(
      A2uiIntegrityError,
    );
    expect(() => catalog.validate(payload as Record<string, unknown>[])).toThrow(/non-existent/);
  });

  it('reports an unknown envelope as ValidationError with a field path', () => {
    const payload = [{version: 'v0.9.1', unknownMessage: {}}];
    expect(() => catalog.validate(payload)).toThrow(A2uiValidationError);
    let details: {path: string; code: string}[] = [];
    try {
      catalog.validate(payload);
    } catch (e) {
      details = (e as A2uiValidationError).details;
    }
    expect(details.length).toBeGreaterThan(0);
    expect(details.some(d => d.path.length > 0)).toBe(true);
  });
});

describe('CATEGORY_TO_ERROR mapping', () => {
  it('maps ValidationError and IntegrityError to their classes', () => {
    expect(CATEGORY_TO_ERROR['ValidationError']).toBe(A2uiValidationError);
    expect(CATEGORY_TO_ERROR['IntegrityError']).toBe(A2uiIntegrityError);
    expect(CATEGORY_TO_ERROR['CatalogError']).toBe(A2uiCatalogError);
  });
});

describe('A2uiCatalog — pruning and rendering', () => {
  it('renderAsLlmInstructions emits a bounded schema block', () => {
    const text = catalog.renderAsLlmInstructions();
    expect(text).toContain('---BEGIN A2UI JSON SCHEMA---');
    expect(text).toContain('---END A2UI JSON SCHEMA---');
    expect(text).toContain('### Server To Client Schema:');
    expect(text).toContain('### Catalog Schema:');
  });

  it('withPruning keeps only the requested components', () => {
    const pruned = catalog.withPruning(['Text']);
    const components = pruned.catalogSchema['components'] as Record<string, unknown>;
    expect(components).toHaveProperty('Text');
    expect(Object.keys(components).length).toBe(1);
  });

  it('exposes cuttable keys (default fallback)', () => {
    expect(catalog.cuttableKeys.has('literalString')).toBe(true);
  });
});

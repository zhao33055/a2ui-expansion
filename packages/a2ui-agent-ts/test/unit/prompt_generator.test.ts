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

import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {afterAll, beforeAll, describe, expect, it} from 'vitest';

import {BasicCatalog} from '../../src/basic_catalog/index.js';
import {DirectJsonFormat} from '../../src/inference_formats/direct_json/index.js';
import {A2uiCatalogError} from '../../src/errors.js';

const VERSION = '0.9.1';

function makeFormat(examplesPath: string | null): DirectJsonFormat {
  return new DirectJsonFormat({
    version: VERSION,
    catalogs: [BasicCatalog.getConfig(VERSION, examplesPath)],
  });
}

/** A minimal, schema-valid v0.9.1 payload (root Column + a Text child). */
const VALID_PAYLOAD = [
  {version: 'v0.9.1', createSurface: {surfaceId: 's1', catalogId: 'basic'}},
  {
    version: 'v0.9.1',
    updateComponents: {
      surfaceId: 's1',
      components: [
        {id: 'root', component: 'Column', children: ['t1']},
        {id: 't1', component: 'Text', text: 'Hello'},
      ],
    },
  },
];

/** A payload that violates integrity: root references an undefined id. */
const INVALID_PAYLOAD = [
  {version: 'v0.9.1', createSurface: {surfaceId: 's1', catalogId: 'basic'}},
  {
    version: 'v0.9.1',
    updateComponents: {
      surfaceId: 's1',
      components: [{id: 'root', component: 'Column', children: ['ghost']}],
    },
  },
];

describe('DirectJsonPromptGenerator', () => {
  let examplesDir: string;

  beforeAll(() => {
    examplesDir = mkdtempSync(path.join(os.tmpdir(), 'a2ui-prompt-examples-'));
    writeFileSync(path.join(examplesDir, 'example1.json'), JSON.stringify(VALID_PAYLOAD));
    writeFileSync(path.join(examplesDir, 'example2.json'), JSON.stringify(VALID_PAYLOAD));
  });

  afterAll(() => {
    rmSync(examplesDir, {recursive: true, force: true});
  });

  it('produces a stable (deterministic) prompt for fixed input', () => {
    const format = makeFormat(examplesDir);
    const args = {
      roleDescription: 'You are a helpful assistant.',
      workflowDescription: 'Always render a card.',
      uiDescription: 'Use a clean layout.',
      includeSchema: true,
      includeExamples: true,
    };
    const first = format.generateSystemPrompt(args);
    const second = format.generateSystemPrompt(args);
    expect(first).toBe(second);

    // And it carries the expected structural markers.
    expect(first).toContain('You are a helpful assistant.');
    expect(first).toContain('## Workflow Description:');
    expect(first).toContain('The generated response MUST follow these rules:');
    expect(first).toContain('Always render a card.');
    expect(first).toContain('## UI Description:');
    expect(first).toContain('Use a clean layout.');
    expect(first).toContain('---BEGIN A2UI JSON SCHEMA---');
    expect(first).toContain('### Server To Client Schema:');
    expect(first).toContain('### Common Types Schema:');
    expect(first).toContain('### Catalog Schema:');
    expect(first).toContain('---END A2UI JSON SCHEMA---');
    expect(first).toContain('### Examples:');
    expect(first).toContain('---BEGIN example1---');
    expect(first).toContain('---END example1---');
  });

  it('includes only the allowed components in the rendered schema', () => {
    const format = makeFormat(null);
    const prompt = format.generateSystemPrompt({
      roleDescription: 'Role',
      includeSchema: true,
      allowedComponents: ['Text'],
    });
    // After pruning to `Text`, no other component name should appear as a
    // catalog schema key inside the schema block.
    expect(prompt).toContain('### Catalog Schema:');
    const schemaBlock = prompt.split('### Catalog Schema:')[1].split('###')[0];
    expect(schemaBlock).toContain('"Text"');
    expect(schemaBlock).not.toContain('"Column"');
  });

  it('validates examples through the P1 validator when validateExamples=true', () => {
    const format = makeFormat(examplesDir);
    // Valid examples must pass.
    expect(() =>
      format.generateSystemPrompt({
        roleDescription: 'Role',
        includeExamples: true,
        validateExamples: true,
      }),
    ).not.toThrow();
  });

  it('rejects invalid examples when validateExamples=true', () => {
    const badDir = mkdtempSync(path.join(os.tmpdir(), 'a2ui-prompt-bad-'));
    try {
      writeFileSync(path.join(badDir, 'broken.json'), JSON.stringify(INVALID_PAYLOAD));
      const format = makeFormat(badDir);
      expect(() =>
        format.generateSystemPrompt({
          roleDescription: 'Role',
          includeExamples: true,
          validateExamples: true,
        }),
      ).toThrow(A2uiCatalogError);
    } finally {
      rmSync(badDir, {recursive: true, force: true});
    }
  });
});

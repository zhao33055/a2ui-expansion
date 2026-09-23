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

import {defineConfig} from 'rolldown';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Entry points. Keys map 1:1 to subpath exports in `package.json`:
 *   "."        -> index
 *   "./parser" -> parser (emitted as parser/index.*)
 *   "./schema" -> schema (emitted as schema/index.*)
 *   "./a2a"    -> a2a    (emitted as a2a/index.*)
 *
 * The subpath entries are emitted under their directory so that later-phase
 * modules (e.g. `inference_formats/direct_json/parser.ts`) can be bundled to
 * sibling paths without colliding with the top-level entry file names.
 */
const entries = {
  'index.js': path.resolve(__dirname, 'src/index.ts'),
  'parser/index.js': path.resolve(__dirname, 'src/parser/index.ts'),
  'schema/index.js': path.resolve(__dirname, 'src/schema/index.ts'),
  'a2a/index.js': path.resolve(__dirname, 'src/a2a/index.ts'),
};

export default defineConfig([
  {
    input: entries,
    output: {
      dir: path.resolve(__dirname, 'dist/esm'),
      format: 'esm',
      entryFileNames: '[name]',
      chunkFileNames: 'chunks/[name]-[hash].js',
    },
    external: [/^node:/],
  },
  {
    input: entries,
    output: {
      dir: path.resolve(__dirname, 'dist/cjs'),
      format: 'cjs',
      entryFileNames: '[name]',
      chunkFileNames: 'chunks/[name]-[hash].js',
    },
    external: [/^node:/],
  },
]);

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

import {readFileSync} from 'node:fs';

import {A2uiCatalogError} from '../errors.js';
import type {CatalogSchema} from './constants.js';

export type {CatalogSchema};

/**
 * Builds a catalog provider from a path or URI. Supports plain local paths and
 * the `file://` scheme; other schemes are rejected.
 */
function providerFromUrl(url: string): A2uiCatalogProvider {
  // Only treat as a URI when it carries one of the schemes we recognize. This
  // avoids Windows drive-letter paths (e.g. `C:\...`) being parsed as `c:` URLs.
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url) && !/^[a-zA-Z]:[\\/]/.test(url)) {
    const parsed = new URL(url);
    if (parsed.protocol === 'file:') {
      return new FileSystemCatalogProvider(parsed.pathname);
    }
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      throw new A2uiCatalogError('HTTP catalog support is coming soon.');
    }
    throw new A2uiCatalogError(`Unsupported catalog URL scheme: ${url}`);
  }
  return new FileSystemCatalogProvider(url);
}

/** Abstract base class for providing A2UI catalog schemas. */
export abstract class A2uiCatalogProvider {
  /** Loads a catalog definition. */
  abstract load(): CatalogSchema;

  /** Builds a provider from a path or `file://`/`http(s)://` URI. */
  static fromUrl(url: string): A2uiCatalogProvider {
    return providerFromUrl(url);
  }
}

/** Loads a catalog definition from the local filesystem. */
export class FileSystemCatalogProvider extends A2uiCatalogProvider {
  constructor(readonly path: string) {
    super();
  }

  override load(): CatalogSchema {
    let content: string;
    try {
      content = readFileSync(this.path, 'utf-8');
    } catch (e) {
      throw new A2uiCatalogError(
        `Could not load schema from ${this.path}: ` + (e instanceof Error ? e.message : String(e)),
      );
    }
    try {
      return JSON.parse(content) as CatalogSchema;
    } catch (e) {
      throw new A2uiCatalogError(
        `Could not parse JSON from ${this.path}: ` + (e instanceof Error ? e.message : String(e)),
      );
    }
  }
}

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

/**
 * Helper for accessing the bundled "basic" A2UI catalog.
 *
 * Mirrors `a2ui.basic_catalog.provider.BasicCatalog`.
 */

import {readFileSync} from 'node:fs';

import {A2uiCatalogError} from '../errors.js';
import {CatalogConfig} from '../schema/catalog.js';
import {
  BASE_SCHEMA_URL,
  CATALOG_ID_KEY,
  CATALOG_SCHEMA_KEY,
  type CatalogSchema,
} from '../schema/constants.js';
import {A2uiCatalogProvider} from '../schema/catalog_provider.js';
import {resolveSpecPath} from '../schema/spec_loader.js';

export const BASIC_CATALOG_NAME = 'basic';

/** Maps a protocol version to the repo-relative basic-catalog schema path. */
const BASIC_CATALOG_PATHS: Record<string, Record<string, string>> = {
  '0.8': {
    [CATALOG_SCHEMA_KEY]: 'specification/v0_8/json/standard_catalog_definition.json',
  },
  '0.9': {
    [CATALOG_SCHEMA_KEY]: 'specification/v0_9/catalogs/basic/catalog.json',
  },
  '0.9.1': {
    [CATALOG_SCHEMA_KEY]: 'specification/v0_9_1/catalogs/basic/catalog.json',
  },
};

/**
 * Loads the basic catalog schema from the bundled spec resources, deriving a
 * `catalogId` when the source file does not declare one.
 */
class BundledCatalogProvider extends A2uiCatalogProvider {
  constructor(readonly version: string) {
    super();
  }

  override load(): CatalogSchema {
    const relPath = BASIC_CATALOG_PATHS[this.version]?.[CATALOG_SCHEMA_KEY];
    if (!relPath) {
      throw new A2uiCatalogError(`Unsupported version: ${this.version}`);
    }
    const raw = JSON.parse(readFileSync(resolveSpecPath(relPath), 'utf-8')) as CatalogSchema;
    const resource = structuredClone(raw ?? {});
    if (!(CATALOG_ID_KEY in resource)) {
      // Derive the catalog id from the spec file path, e.g.
      // `specification/v0_8/json/standard_catalog_definition.json` →
      // `.../v0_8/standard_catalog_definition.json`.
      const catalogFile = relPath.replace('/json/', '/');
      resource[CATALOG_ID_KEY] = BASE_SCHEMA_URL + catalogFile;
    }
    return resource;
  }
}

/** Helper for accessing the basic A2UI catalog. */
export class BasicCatalog {
  /** Returns a {@link CatalogConfig} for the basic bundled catalog. */
  static getConfig(version: string, examplesPath: string | null = null): CatalogConfig {
    return new CatalogConfig(BASIC_CATALOG_NAME, new BundledCatalogProvider(version), examplesPath);
  }

  /** Returns the basic catalog id for a specification version. */
  static getCatalogId(version: string): string {
    const relPath = BASIC_CATALOG_PATHS[version]?.[CATALOG_SCHEMA_KEY];
    if (!relPath) {
      throw new A2uiCatalogError(`Unsupported version: ${version}`);
    }
    const catalogFile = relPath.replace('/json/', '/');
    return BASE_SCHEMA_URL + catalogFile;
  }
}

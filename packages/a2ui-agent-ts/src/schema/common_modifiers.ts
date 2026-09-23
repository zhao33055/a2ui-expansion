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
 * Schema modifiers applied to catalogs before validation or prompt rendering.
 */

type Json = unknown;

/**
 * Strip strict-validation markers from a schema tree: removes
 * `additionalProperties: false` and `unevaluatedProperties: false` so the
 * schema tolerates extra fields. Mirrors `remove_strict_validation`.
 */
export function removeStrictValidation(schema: Json): Json {
  if (Array.isArray(schema)) {
    return schema.map(item => removeStrictValidation(item));
  }
  if (isPlainObject(schema)) {
    const out: Record<string, Json> = {};
    for (const [k, v] of Object.entries(schema)) {
      out[k] = removeStrictValidation(v);
    }
    if (out['additionalProperties'] === false) delete out['additionalProperties'];
    if (out['unevaluatedProperties'] === false) delete out['unevaluatedProperties'];
    return out;
  }
  return schema;
}

function isPlainObject(v: unknown): v is Record<string, Json> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

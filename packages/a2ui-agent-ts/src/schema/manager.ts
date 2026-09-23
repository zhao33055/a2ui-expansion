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
 * Deprecated compatibility redirect for {@link A2uiSchemaManager}.
 *
 * Mirrors `a2ui.schema.manager` (Python). New code should use
 * {@link DirectJsonFormat} from `a2ui/inference_formats/direct_json` instead.
 */

import {
  DirectJsonFormat,
  type DirectJsonFormatOptions,
} from '../inference_formats/direct_json/format.js';

/**
 * Deprecated wrapper around {@link DirectJsonFormat}.
 *
 * @deprecated Use {@link DirectJsonFormat} instead.
 */
export class A2uiSchemaManager extends DirectJsonFormat {
  constructor(options: DirectJsonFormatOptions) {
    super(options);
  }
}

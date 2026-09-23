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
 * Public API barrel for `@a2ui/agent-sdk`.
 */

// Errors
export * from './errors.js';

// Version constants
export * from './version.js';

// Core message types
export * from './core/index.js';

// Parser (response parts + parser ABC)
export * from './parser/index.js';

// Prompt + inference format abstractions
export {PromptGenerator} from './prompt/generator.js';
export type {GeneratePromptOptions} from './prompt/generator.js';
export {InferenceFormat} from './inference_format.js';

// Direct-JSON inference format (P2)
export {DirectJsonFormat} from './inference_formats/direct_json/format.js';
export type {
  ClientCapabilities,
  DirectJsonFormatOptions,
  SchemaModifier,
} from './inference_formats/direct_json/format.js';
export {DirectJsonPromptGenerator} from './inference_formats/direct_json/prompt_generator.js';
export {
  DirectJsonParser,
  unwrapResponse,
  parseResponse,
} from './inference_formats/direct_json/parser.js';
export {
  DirectJsonStreamParser,
  V08StreamParser,
  V09StreamParser,
  createStreamParser,
} from './inference_formats/direct_json/streaming.js';

// Basic catalog (P2)
export {BasicCatalog, BASIC_CATALOG_NAME} from './basic_catalog/index.js';

// Schema constants + catalogs + validator (+ deprecated A2uiSchemaManager)
export * from './schema/index.js';

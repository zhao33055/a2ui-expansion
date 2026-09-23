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

import type {GeneratePromptOptions, PromptGenerator} from './prompt/generator.js';
import type {Parser} from './parser/parser.js';

/**
 * Unified interface coordinating prompt generation and response parsing for
 * a single inference format.
 */
export abstract class InferenceFormat {
  /** The PromptGenerator associated with this inference format. */
  abstract get promptGenerator(): PromptGenerator;

  /** The Parser associated with this inference format. */
  abstract get parser(): Parser;

  /** Whether this inference format supports streaming chunk parsing. */
  get supportsStreaming(): boolean {
    return this.parser.supportsStreaming;
  }

  /**
   * Generates a complete system prompt for LLM requests.
   *
   * @deprecated Use {@link promptGenerator}.`generate(...)` directly.
   */
  generateSystemPrompt(options: GeneratePromptOptions): string {
    return this.promptGenerator.generate(options);
  }
}

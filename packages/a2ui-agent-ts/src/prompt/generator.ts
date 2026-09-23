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
 * Options accepted by {@link PromptGenerator.generate}.
 */
export interface GeneratePromptOptions {
  roleDescription: string;
  workflowDescription?: string;
  uiDescription?: string;
  clientUiCapabilities?: Record<string, unknown>;
  allowedComponents?: string[];
  allowedMessages?: string[];
  includeSchema?: boolean;
  includeExamples?: boolean;
  validateExamples?: boolean;
}

/**
 * Abstract interface for generating a system prompt that teaches an LLM to
 * emit the bound inference format.
 */
export abstract class PromptGenerator {
  /** Generates the complete system prompt string. */
  abstract generate(options: GeneratePromptOptions): string;
}

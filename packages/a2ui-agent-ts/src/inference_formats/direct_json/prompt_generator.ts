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
 * Generates system-prompt instructions for the standard A2UI Direct-JSON
 * format.
 *
 * Mirrors `a2ui.inference_formats.direct_json.prompt_generator.DirectJsonPromptGenerator`.
 */

import type {A2uiCatalog} from '../../schema/catalog.js';
import {DEFAULT_WORKFLOW_RULES} from '../../schema/constants.js';
import {PromptGenerator, type GeneratePromptOptions} from '../../prompt/generator.js';
import type {ClientCapabilities, DirectJsonFormat} from './format.js';

/** Formats standard JSON-schema system-prompt instructions (Direct JSON Format). */
export class DirectJsonPromptGenerator extends PromptGenerator {
  private readonly format: DirectJsonFormat;
  selectedCatalog?: A2uiCatalog;

  constructor(format: DirectJsonFormat) {
    super();
    this.format = format;
  }

  /** Returns the default JSON workflow rules. */
  generateBaseRules(): string {
    return DEFAULT_WORKFLOW_RULES;
  }

  /** Returns LLM instructions for a catalog (or the currently selected one). */
  generateCatalogInstructions(includeSchema = true, catalog?: A2uiCatalog | null): string {
    if (!includeSchema) return '';
    if (catalog) return catalog.renderAsLlmInstructions();
    if (this.selectedCatalog) return this.selectedCatalog.renderAsLlmInstructions();
    const instructions = this.format.supportedCatalogsList
      .map(c => c.renderAsLlmInstructions())
      .filter((inst: string) => inst.length > 0);
    return instructions.join('\n\n');
  }

  /** Loads and formats few-shot examples for a catalog. */
  generateExamples(catalog?: A2uiCatalog | null, validate = false): string {
    const target = catalog ?? this.selectedCatalog ?? this.format.supportedCatalogsList[0] ?? null;
    if (!target) return '';
    return this.format.loadExamples(target, validate);
  }

  /** Assembles the prompt-instruction contract for standard JSON. */
  override generate(options: GeneratePromptOptions): string {
    const {
      roleDescription,
      workflowDescription = '',
      uiDescription = '',
      clientUiCapabilities = null,
      allowedComponents = null,
      allowedMessages = null,
      includeSchema = false,
      includeExamples = false,
      validateExamples = false,
    } = options;

    const selectedCatalog = this.format.getSelectedCatalog(
      clientUiCapabilities as ClientCapabilities | null,
      allowedComponents,
      allowedMessages,
    );
    this.selectedCatalog = selectedCatalog;

    const examplesStr = includeExamples
      ? this.format.loadExamples(selectedCatalog, validateExamples)
      : '';

    const parts: string[] = [roleDescription];

    let rules = DEFAULT_WORKFLOW_RULES;
    if (workflowDescription) {
      rules += `\n${workflowDescription}`;
    }
    parts.push(`## Workflow Description:\n${rules}`);

    if (uiDescription) {
      parts.push(`## UI Description:\n${uiDescription}`);
    }

    if (includeSchema) {
      const instructions = this.generateCatalogInstructions(true, selectedCatalog);
      if (instructions) parts.push(instructions);
    }

    if (examplesStr) {
      parts.push(`### Examples:\n${examplesStr}`);
    }

    return parts.join('\n\n');
  }
}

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
 * Parser/compiler for standard A2UI JSON schema responses (Direct JSON Format).
 *
 * Mirrors `a2ui.inference_formats.direct_json.parser` (`unwrap_response`,
 * `parse_response`, and `DirectJsonParser`).
 */

import {A2uiParseError} from '../../errors.js';
import {Parser} from '../../parser/parser.js';
import {parseAndFix} from '../../parser/payload_fixer.js';
import {BlockLexer} from '../../parser/lexer.js';
import type {A2uiMessageValue, ResponsePart} from '../../parser/response_part.js';
import type {A2uiCatalog} from '../../schema/catalog.js';
import type {A2uiValidator} from '../../schema/validator.js';
import {A2UI_CLOSE_TAG, A2UI_OPEN_TAG} from '../../schema/constants.js';

/**
 * Tokenizes the LLM response into ResponseParts, extracting raw format content.
 * Raises {@link A2uiParseError} when no A2UI block is present, a block is
 * unclosed, or a block is empty.
 */
export function unwrapResponse(content: string): ResponsePart[] {
  const lexer = new BlockLexer({
    openTag: A2UI_OPEN_TAG,
    closeTag: A2UI_CLOSE_TAG,
    stringDelimiters: new Set(['"', "'"]),
    singleLineComments: new Set(),
  });

  const parts = lexer.tokenize(content);
  const validParts: ResponsePart[] = [];
  let hasBlocks = false;

  for (const part of parts) {
    if (part.a2uiRaw !== null) {
      if (!part.isFinal) {
        throw new A2uiParseError(`A2UI close tag '${A2UI_CLOSE_TAG}' not found in response.`);
      }
      if (!part.a2uiRaw) {
        throw new A2uiParseError('A2UI JSON part is empty.');
      }
      validParts.push(part);
      hasBlocks = true;
    } else if (part.text) {
      validParts.push(part);
    }
  }

  if (!hasBlocks) {
    throw new A2uiParseError(
      `A2UI tags '${A2UI_OPEN_TAG}' and '${A2UI_CLOSE_TAG}' not found in response.`,
    );
  }
  return validParts;
}

/**
 * Parses the full LLM response into standard JSON payload parts (no schema
 * validation) — the legacy entry point.
 *
 * @deprecated Use {@link DirectJsonParser.parseResponse} on an
 *   {@link InferenceFormat} instance instead.
 */
export function parseResponse(content: string): ResponsePart[] {
  const parts = unwrapResponse(content);
  for (const part of parts) {
    if (part.a2uiRaw !== null) {
      part.a2uiJson = parseAndFix(part.a2uiRaw) as A2uiMessageValue[];
    }
  }
  return parts;
}

/** Parser for standard A2UI JSON schema responses. */
export class DirectJsonParser extends Parser {
  private readonly catalog: A2uiCatalog;
  private readonly validator: A2uiValidator | null;

  constructor(catalog: A2uiCatalog, validator: A2uiValidator | null = null) {
    super();
    this.catalog = catalog;
    this.validator = validator;
  }

  /** The catalog this parser validates against. */
  get catalogInstance(): A2uiCatalog {
    return this.catalog;
  }

  override hasFormatContent(content: string, complete = false): boolean {
    if (complete) {
      return content.includes(A2UI_OPEN_TAG) && content.includes(A2UI_CLOSE_TAG);
    }
    return content.includes(A2UI_OPEN_TAG);
  }

  override unwrap(content: string): ResponsePart[] {
    return unwrapResponse(content);
  }

  override compile(formatContent: string, isFinal = true): A2uiMessageValue[] {
    void isFinal;
    const json = parseAndFix(formatContent);
    if (this.validator) {
      this.validator.validate(json as A2uiMessageValue[]);
    }
    return json;
  }

  override decompile(val: A2uiMessageValue): string {
    return JSON.stringify(val, null, 2);
  }

  /** Wraps decompiled blocks with the format's enclosing tags. */
  override wrapDecomposedBlocks(blocks: string[]): string {
    return `${A2UI_OPEN_TAG}\n${blocks.join('\n')}\n${A2UI_CLOSE_TAG}`;
  }

  override get supportsStreaming(): boolean {
    return true;
  }
}

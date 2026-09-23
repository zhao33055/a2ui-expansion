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

import {A2uiCompilationError} from '../errors.js';
import {A2UI_CLOSE_TAG, A2UI_OPEN_TAG} from '../schema/constants.js';
import type {A2uiMessageValue, ResponsePart} from './response_part.js';

/**
 * Abstract interface defining a response parser and compiler for a single
 * inference format.
 */
export abstract class Parser {
  /**
   * Checks whether `content` contains blocks belonging to this parser's
   * format.
   *
   * @param content - The raw LLM response.
   * @param complete - When true, also require the block to be closed.
   */
  abstract hasFormatContent(content: string, complete?: boolean): boolean;

  /**
   * Tokenizes `content` into raw format-content parts.
   */
  abstract unwrap(content: string): ResponsePart[];

  /**
   * Compiles raw format-content into structured A2UI messages.
   */
  abstract compile(formatContent: string, isFinal?: boolean): A2uiMessageValue[];

  /**
   * Decomiles a structured A2UI payload back into this format's raw notation.
   */
  abstract decompile(val: A2uiMessageValue): string;

  /**
   * Whether this parser supports streaming token-chunk compilation.
   */
  get supportsStreaming(): boolean {
    return false;
  }

  /**
   * Processes a streamed token chunk (incremental parsing). The default
   * implementation is unsupported; streaming parsers override it.
   */
  processChunk(_chunk: string): ResponsePart[] {
    throw new Error(`Streaming is not supported by ${this.constructor.name}`);
  }

  /** Wraps multiple decompiled blocks with the format's enclosing markers. */
  wrapDecomposedBlocks(blocks: string[]): string {
    return blocks.join('\n');
  }

  /**
   * Parses a full response into standard JSON payload parts by unwrapping and
   * compiling each format-content part.
   */
  parseResponse(content: string): ResponsePart[] {
    const parts = this.unwrap(content);
    const parsedSoFar: ResponsePart[] = [];
    for (const part of parts) {
      if (part.a2uiRaw !== null) {
        try {
          part.a2uiJson = this.compile(part.a2uiRaw, part.isFinal);
        } catch (e) {
          if (e instanceof A2uiCompilationError) {
            e.partialResults = parsedSoFar;
            throw e;
          }
          throw new A2uiCompilationError(e instanceof Error ? e.message : String(e), part.a2uiRaw, {
            partialResults: parsedSoFar,
          });
        }
      }
      parsedSoFar.push(part);
    }
    return parts;
  }
}

/**
 * Checks whether `content` contains both open and close A2UI tags.
 *
 * @deprecated Use `parser.hasFormatContent(content, true)` on an
 *   {@link InferenceFormat} instance instead.
 */
export function hasA2uiParts(content: string): boolean {
  return content.includes(A2UI_OPEN_TAG) && content.includes(A2UI_CLOSE_TAG);
}

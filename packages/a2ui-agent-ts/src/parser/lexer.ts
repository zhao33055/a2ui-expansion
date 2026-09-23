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
 * A state-machine scanner that extracts structured format blocks from text.
 *
 * Correctly handles nested string literals and comments to prevent premature
 * close-tag detection, and strips Markdown code-block wrapping artifacts.
 *
 * Mirrors `a2ui.parser.lexer.BlockLexer`.
 */

import {ResponsePart} from './response_part.js';

/** Scanner states. */
enum LexerState {
  /** Outside the tag (conversational text). */
  NORMAL = 0,
  /** Inside the tag (scanning format content). */
  IN_A2UI = 1,
  /** Inside a string literal. */
  IN_STRING = 2,
  /** Inside a single-line comment. */
  IN_COMMENT = 3,
}

export interface BlockLexerOptions {
  /** Open tag, e.g. `<a2ui-json>`. */
  openTag: string;
  /** Close tag, e.g. `</a2ui-json>`. */
  closeTag: string;
  /** Characters that delimit string literals. */
  stringDelimiters?: Set<string>;
  /** Characters/markers that begin a single-line comment. */
  singleLineComments?: Set<string>;
}

/** A generic state-machine scanner to extract structured format blocks. */
export class BlockLexer {
  private readonly openTagPattern: RegExp;
  private readonly closeTagPattern: RegExp;
  private readonly stringDelimiters: Set<string>;
  private readonly singleLineComments: Set<string>;

  constructor(options: BlockLexerOptions) {
    const {openTag, closeTag} = options;
    const openName = openTag.replace(/^<\/?/, '').replace(/[^a-zA-Z0-9_-]*$/, '');
    this.openTagPattern = new RegExp(`<${openName}\\b[^>]*>`, 'iy');
    const closeName = closeTag.replace(/^<\/?/, '').replace(/[^a-zA-Z0-9_-]*$/, '');
    this.closeTagPattern = new RegExp(`</${closeName}\\s*>`, 'iy');
    this.stringDelimiters = options.stringDelimiters ?? new Set(["'", '"']);
    this.singleLineComments = options.singleLineComments ?? new Set(['#']);
  }

  /**
   * Strips Markdown code-block wrapping from a text or raw-content fragment.
   * The leading ``` fence is dropped entirely; the trailing fence is dropped
   * along with any surrounding whitespace.
   */
  private cleanMarkdown(text: string): string {
    if (!text) return '';
    return text
      .trim()
      .replace(/^```[a-zA-Z-]*\s*/, '')
      .replace(/\s*```[a-zA-Z-]*$/, '')
      .trim();
  }

  /**
   * Matches the (sticky) `pattern` at exactly `position` in `content`, returning
   * the match, or `null` if the tag does not start there.
   */
  private matchAt(pattern: RegExp, content: string, position: number): RegExpMatchArray | null {
    pattern.lastIndex = position;
    return pattern.exec(content);
  }

  /** Scans response content character-by-character to extract format blocks. */
  tokenize(content: string): ResponsePart[] {
    const parts: ResponsePart[] = [];
    const n = content.length;
    let i = 0;

    let state = LexerState.NORMAL;
    let currentText: string[] = [];
    let currentRaw: string[] = [];
    let stringDelim = '';
    let tripleQuote = false;

    while (i < n) {
      if (state === LexerState.NORMAL) {
        const match = this.matchAt(this.openTagPattern, content, i);
        if (match) {
          i += match[0].length;
          state = LexerState.IN_A2UI;
          currentRaw = [];
          continue;
        }
        currentText.push(content[i]);
        i += 1;
        continue;
      }

      if (state === LexerState.IN_A2UI) {
        const match = this.matchAt(this.closeTagPattern, content, i);
        if (match) {
          const rawContent = this.cleanMarkdown(currentRaw.join(''));
          const textPart = this.cleanMarkdown(currentText.join(''));
          parts.push(new ResponsePart(textPart, rawContent, null, true));
          currentText = [];
          currentRaw = [];
          state = LexerState.NORMAL;
          i += match[0].length;
          continue;
        }

        const ch = content[i];

        // String literal start (single or triple quoted).
        if (this.stringDelimiters.has(ch)) {
          if (i + 2 < n && content.slice(i, i + 3) === ch + ch + ch) {
            stringDelim = ch + ch + ch;
            tripleQuote = true;
            currentRaw.push(stringDelim);
            i += 3;
          } else {
            stringDelim = ch;
            tripleQuote = false;
            currentRaw.push(ch);
            i += 1;
          }
          state = LexerState.IN_STRING;
          continue;
        }

        // Single-line comment start.
        let commentStart = false;
        for (const cm of this.singleLineComments) {
          if (content.startsWith(cm, i)) {
            currentRaw.push(cm);
            i += cm.length;
            state = LexerState.IN_COMMENT;
            commentStart = true;
            break;
          }
        }
        if (commentStart) continue;

        currentRaw.push(ch);
        i += 1;
        continue;
      }

      if (state === LexerState.IN_STRING) {
        if (content[i] === '\\') {
          if (i + 1 < n) {
            currentRaw.push(content.slice(i, i + 2));
            i += 2;
          } else {
            currentRaw.push(content[i]);
            i += 1;
          }
          continue;
        }
        if (tripleQuote) {
          if (content.startsWith(stringDelim, i)) {
            currentRaw.push(stringDelim);
            i += 3;
            state = LexerState.IN_A2UI;
            continue;
          }
        } else if (content[i] === stringDelim) {
          currentRaw.push(stringDelim);
          i += 1;
          state = LexerState.IN_A2UI;
          continue;
        }
        currentRaw.push(content[i]);
        i += 1;
        continue;
      }

      // IN_COMMENT
      const ch = content[i];
      currentRaw.push(ch);
      i += 1;
      if (ch === '\n' || ch === '\r') {
        state = LexerState.IN_A2UI;
      }
    }

    // Post-loop: handle unclosed / truncated tags, or trailing text.
    if (
      state === LexerState.IN_A2UI ||
      state === LexerState.IN_STRING ||
      state === LexerState.IN_COMMENT
    ) {
      const rawContent = this.cleanMarkdown(currentRaw.join(''));
      const textPart = this.cleanMarkdown(currentText.join(''));
      parts.push(new ResponsePart(textPart, rawContent, null, false));
    } else {
      const trailing = this.cleanMarkdown(currentText.join(''));
      if (trailing) {
        parts.push(new ResponsePart(trailing, null, null));
      }
    }

    return parts;
  }
}

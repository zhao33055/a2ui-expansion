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
 * Lightweight JSON autofixes for LLM output: smart-quote normalization,
 * trailing-comma removal, and single-object auto-wrapping.
 *
 * Mirrors `a2ui.parser.payload_fixer.parse_and_fix`.
 */

import {A2uiParseError} from '../errors.js';
import type {A2uiMessageValue} from './response_part.js';

/**
 * Normalizes smart (curly) quotes to straight quotes.
 */
function normalizeSmartQuotes(jsonStr: string): string {
  return jsonStr.replace(/“/g, '"').replace(/”/g, '"').replace(/‘/g, "'").replace(/’/g, "'");
}

/**
 * Removes trailing commas: a comma followed (across whitespace) by a closing
 * `}` or `]`.
 */
function removeTrailingCommas(jsonStr: string): string {
  return jsonStr.replace(/,(?=\s*[\]}])/g, '');
}

/**
 * Parses a payload into a list of A2UI message objects, wrapping a lone object
 * in a list. Throws {@link A2uiParseError} on unparseable input.
 */
function parse(payload: string): A2uiMessageValue[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const hint =
      msg.includes('Invalid \\escape') || msg.includes('Unexpected token')
        ? ' - Help: unescaped character found; in JSON strings all special characters must be escaped.'
        : '';
    throw new A2uiParseError(`Failed to parse JSON: ${msg}${hint}`);
  }
  if (!Array.isArray(parsed)) {
    // A single object (or other scalar) is wrapped in a list for consistency.
    return [parsed as A2uiMessageValue];
  }
  return parsed as A2uiMessageValue[];
}

/**
 * Validates and applies autofixes to a raw JSON string, returning the parsed
 * payload as a list of message objects.
 *
 * Throws {@link A2uiParseError} if the payload cannot be repaired.
 */
export function parseAndFix(payload: string): A2uiMessageValue[] {
  const normalized = normalizeSmartQuotes(payload);
  try {
    return parse(normalized);
  } catch (e) {
    if (!(e instanceof A2uiParseError)) throw e;
    // Retry after stripping trailing commas.
    return parse(removeTrailingCommas(normalized));
  }
}

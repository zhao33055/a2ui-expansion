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
 * Error hierarchy for the A2UI Agent SDK.
 *
 * Every error carries an optional list of structured {@link A2uiErrorDetail}
 * items. Conformance vectors name an error by `category` (e.g. `"ParseError"`)
 * and an expected message; see {@link CATEGORY_TO_ERROR} and {@link
 * alignErrorMatch} which bridge the category names and the cross-backend
 * message wording differences.
 */

/** A single structured error / diagnostic detail. */
export interface A2uiErrorDetail {
  /** JSON-pointer-ish path of the offending field. */
  path: string;
  /** Machine-readable error code (e.g. `"missing_required_property"`). */
  code: string;
  /** Human-readable message for the detail. */
  message: string;
}

/** Base error class for all A2UI SDK failures. */
export class A2uiError extends Error {
  readonly details: A2uiErrorDetail[];

  constructor(message: string, details: A2uiErrorDetail[] = []) {
    super(message);
    this.name = new.target.name;
    this.details = details;
  }
}

/** Raised when failing to parse or extract A2UI payloads. */
export class A2uiParseError extends A2uiError {}

/** Raised when an A2UI payload violates schema constraints. */
export class A2uiValidationError extends A2uiError {}

/** Raised during catalog management or loading. */
export class A2uiCatalogError extends A2uiError {}

/** Raised when layout graph integrity or relationship checks fail. */
export class A2uiIntegrityError extends A2uiError {}

/** Raised when recursive or traversal limits are exceeded. */
export class A2uiRecursionError extends A2uiError {}

/** Raised when compiling or translating an alternative UI format / DSL. */
export class A2uiCompileError extends A2uiError {}

/**
 * Carries source location and partial results for a failed
 * compile/parse of an A2UI format block.
 */
export class A2uiCompilationError extends A2uiCompileError {
  readonly rawContent: string;
  readonly line?: number;
  readonly column?: number;
  readonly helpMessage?: string;
  /** Parts compiled before the failure; populated incrementally. */
  partialResults: unknown[];

  constructor(
    message: string,
    rawContent: string,
    opts: {
      line?: number;
      column?: number;
      helpMessage?: string;
      partialResults?: unknown[];
    } = {},
  ) {
    super(message);
    this.rawContent = rawContent;
    this.line = opts.line;
    this.column = opts.column;
    this.helpMessage = opts.helpMessage;
    this.partialResults = opts.partialResults ?? [];
  }

  override toString(): string {
    const parts = [super.toString()];
    if (this.line !== undefined) {
      const loc =
        this.column !== undefined ? `Line ${this.line}, Col ${this.column}` : `Line ${this.line}`;
      parts.push(loc);
    }
    if (this.helpMessage) {
      parts.push(`Help: ${this.helpMessage}`);
    }
    return parts.join(' - ');
  }
}

/**
 * Maps a conformance error `category` string to the corresponding error
 * class. The conformance runner uses this to verify the *type* of the raised
 * error.
 */
export const CATEGORY_TO_ERROR = {
  ParseError: A2uiParseError,
  ValidationError: A2uiValidationError,
  CatalogError: A2uiCatalogError,
  IntegrityError: A2uiIntegrityError,
  RecursionError: A2uiRecursionError,
  CompileError: A2uiCompileError,
} as const;

export type ErrorCategory = keyof typeof CATEGORY_TO_ERROR;

/**
 * Build a regular expression that matches a conformance `expect_error.message`
 * across backends.
 *
 * The input is treated as a regex (mirroring the Python harness). A small set
 * of known wording differences between validation backends is folded into
 * alternatives so the same vector passes regardless of which JSON-Schema
 * validator produced the message.
 */
export function alignErrorMatch(expected: string): RegExp {
  if (!expected) return new RegExp('');
  let pattern = expected;
  if (pattern.includes('required property')) {
    pattern = `(${pattern}|Field required)`;
  }
  if (pattern.includes("'v0.9' was expected")) {
    pattern = `(${pattern}|Input should be 'v0.9')`;
  }
  if (pattern.includes('is not of type')) {
    pattern = `(${pattern}|Input should be a valid)`;
  }
  if (pattern.includes('Validation failed')) {
    pattern = `(${pattern}|Field required|Extra inputs are not permitted)`;
  }
  return new RegExp(pattern);
}

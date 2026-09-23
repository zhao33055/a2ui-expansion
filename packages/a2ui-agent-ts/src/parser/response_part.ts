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

/** A single A2UI message (a server-to-client envelope). */
export type A2uiMessageValue = Record<string, unknown>;

/**
 * Represents a part of an LLM response.
 *
 * A response is a sequence of alternating conversational text and A2UI
 * format-content blocks. Each {@link ResponsePart} captures one such segment.
 */
export class ResponsePart {
  /** The conversational text part. May be an empty string. */
  text: string;
  /**
   * The raw, uncompiled format-content string (e.g. raw JSON). `null` when
   * this part only contains conversational text.
   */
  a2uiRaw: string | null;
  /**
   * The parsed / compiled A2UI JSON data. Always an array of message objects
   * when it contains A2UI messages. `null` when this part only contains text.
   */
  a2uiJson: A2uiMessageValue[] | null;
  /** Whether this format-content block is complete (not truncated). */
  isFinal: boolean;

  constructor(
    text = '',
    a2uiRaw: string | null = null,
    a2uiJson: A2uiMessageValue[] | null = null,
    isFinal = true,
  ) {
    this.text = text;
    this.a2uiRaw = a2uiRaw;
    this.a2uiJson = a2uiJson;
    this.isFinal = isFinal;
  }

  /** True when this part carries A2UI content. */
  get hasA2ui(): boolean {
    return this.a2uiRaw !== null;
  }
}

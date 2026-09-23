/*
 * Copyright 2026 JasonZhao <heqizhao@aliyun.com>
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
 */

/**
 * Markdown renderer provide/inject (← React `MarkdownContext.tsx`).
 *
 * The host app provides a `MarkdownRenderer` so `Text` can render rich text.
 * When absent, `Text` degrades to plain text with a `no-markdown-renderer`
 * class (and a one-time warning) — the behavior web_core's Text.test.ts asserts.
 */

import {inject} from 'vue';
import type {InjectionKey} from 'vue';
import type {MarkdownRenderer} from '@a2ui/web_core/types/types';

export const MARKDOWN_RENDERER_KEY: InjectionKey<MarkdownRenderer | undefined> = Symbol(
  'a2uiMarkdownRenderer',
);

/** Retrieves the enclosing markdown renderer, or undefined if none is provided. */
export function useMarkdownRenderer(): MarkdownRenderer | undefined {
  return inject(MARKDOWN_RENDERER_KEY, undefined);
}

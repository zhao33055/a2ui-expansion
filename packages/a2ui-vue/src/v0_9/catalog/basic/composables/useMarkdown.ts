/*
 * Copyright 2024 Google LLC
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
 *
 * This file is adapted from @a2ui/react (A2UI, https://github.com/a2ui-project/a2ui) and modified by JasonZhao <heqizhao@aliyun.com>.
 */

/**
 * Markdown rendering composable (← React `hooks/useMarkdown.ts`).
 *
 * Renders `text` through the host-provided `MarkdownRenderer`. When no renderer
 * is configured it degrades to `null` (the caller falls back to plain text) and
 * warns once. Async results are race-guarded so a stale render cannot overwrite
 * a newer one; the guard is reset each time the watcher re-runs and on unmount.
 */

import {ref, toValue, watch} from 'vue';
import type {MaybeRefOrGetter} from 'vue';
import type {MarkdownRendererOptions} from '@a2ui/web_core/types/types';
import {useMarkdownRenderer} from '../context/markdownContext';

let warningLogged = false;

export function useMarkdown(
  text: MaybeRefOrGetter<string>,
  options?: MarkdownRendererOptions,
) {
  const renderer = useMarkdownRenderer();
  const html = ref<string | null>(null);

  watch(
    () => [toValue(text), renderer] as const,
    () => {
      const t = toValue(text);
      if (!renderer) {
        if (!warningLogged) {
          // Faithful to the React renderer's one-time warning.
          // eslint-disable-next-line no-console
          console.warn(
            '[useMarkdown]',
            "can't render markdown because no markdown renderer is configured.\n",
            'Use `@a2ui/markdown-it`, or your own markdown renderer.',
          );
          warningLogged = true;
        }
        html.value = null;
        return;
      }

      let active = true;
      renderer(t, options)
        .then(result => {
          if (active) {
            html.value = result;
          }
        })
        .catch(err => {
          // eslint-disable-next-line no-console
          console.error('[useMarkdown] Render failed:', err);
        });

      // Cleanup runs before the next watcher invocation and on unmount.
      return () => {
        active = false;
      };
    },
    {immediate: true},
  );

  return html;
}

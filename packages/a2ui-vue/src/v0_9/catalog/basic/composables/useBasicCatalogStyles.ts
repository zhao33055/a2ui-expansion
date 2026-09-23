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
 * Injects the basic catalog styles (← React `useBasicCatalogStyles`).
 *
 * Two sheets, both idempotent:
 *  - web_core's `:root` theme variables (`injectBasicCatalogStyles`), and
 *  - this package's consolidated structural stylesheet
 *    (`basicCatalogCss`), which Rolldown cannot ship as SFC `<style>` blocks.
 *
 * Called once per component setup to match the React hook; the `Set` dedupes so
 * a document is styled exactly once no matter how many components mount.
 */

import {onMounted} from 'vue';
import {injectBasicCatalogStyles} from '@a2ui/web_core/v0_9/basic_catalog';
import {basicCatalogCss} from '../styles/basicCatalogStyles';

const injected = new Set<Document>();

export function useBasicCatalogStyles(): void {
  onMounted(() => {
    if (typeof document === 'undefined' || !('adoptedStyleSheets' in document)) {
      return;
    }
    if (injected.has(document)) {
      return;
    }
    injected.add(document);
    injectBasicCatalogStyles();
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(basicCatalogCss);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  });
}

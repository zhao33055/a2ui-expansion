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
 * Divider (← React `catalog-components.test.tsx` → "Divider renders a themed line").
 *
 * The horizontal line's thickness comes from the `--a2ui-border-width` variable,
 * so assert the resolved `height` style carries that token.
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {Divider} from '../index';

describe('Divider', () => {
  it('renders a themed horizontal line', () => {
    const {view} = renderA2uiComponent(Divider, {axis: 'horizontal'});
    const el = view.element as HTMLElement;
    expect(el.getAttribute('style')).toContain('height: var(--a2ui-border-width, 1px)');
    expect(el.getAttribute('style')).toContain('background-color: var(--a2ui-color-border, #ccc)');
  });

  it('renders a vertical line (width from the border-width token)', () => {
    const {view} = renderA2uiComponent(Divider, {axis: 'vertical'});
    const el = view.element as HTMLElement;
    expect(el.getAttribute('style')).toContain('width: var(--a2ui-border-width, 1px)');
    expect(el.getAttribute('style')).toContain('height: 100%');
  });
});

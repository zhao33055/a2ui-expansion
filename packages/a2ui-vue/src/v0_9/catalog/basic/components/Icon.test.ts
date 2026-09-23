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
 * Icon (← React `catalog-components.test.tsx` → "Icon" describe block).
 *
 * Covers: rendering by name, camelCase → snake_case conversion, and the
 * override table (play/rewind/favoriteOff/starOff).
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {Icon} from '../index';

describe('Icon', () => {
  it('renders material icon by name', () => {
    const {view} = renderA2uiComponent(Icon, {name: 'settings'});
    expect(view.element.textContent).toContain('settings');
    expect(view.find('.material-symbols-outlined').exists()).toBe(true);
  });

  it('converts camelCase icon names to snake_case', () => {
    const {view} = renderA2uiComponent(Icon, {name: 'shoppingCart'});
    expect(view.element.textContent).toContain('shopping_cart');
  });

  it.each([
    ['play', 'play_arrow'],
    ['rewind', 'fast_rewind'],
    ['favoriteOff', 'favorite_border'],
    ['starOff', 'star_border'],
  ])('maps "%s" to "%s"', (specName, materialName) => {
    const {view} = renderA2uiComponent(Icon, {name: specName});
    expect(view.element.textContent).toContain(materialName);
  });

  it('carries the a11y bridge id on both rendered roots (svg + font glyph)', () => {
    // Icon is a multi-root SFC: an inline <svg> for a `{svgPath}` name, else a
    // font-glyph <span>. The fragment-root fix binds data-a2ui-id to each branch.
    const glyph = renderA2uiComponent(Icon, {name: 'settings'});
    expect(glyph.view.find('span[data-a2ui-id="root"]').exists()).toBe(true);

    const svg = renderA2uiComponent(Icon, {name: {svgPath: 'M0 0h24v24H0z'}});
    expect(svg.view.find('svg[data-a2ui-id="root"]').exists()).toBe(true);
  });
});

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
 * List (← React `catalog-components.test.tsx` → "List supports dynamic
 * templates with scoped data context").
 *
 * A List whose `children` is a scoped `{componentId, path}` template spawns one
 * child per data-model array entry, each bound to its own scope (`/items/0`,
 * `/items/1`, ...). Here the template `itemComp` is a Text bound to `n`, so the
 * two array entries render as "A" and "B".
 */

import {describe, it, expect} from 'vitest';
import {ComponentModel} from '@a2ui/web_core/v0_9';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {List, Text} from '../index';

describe('List', () => {
  it('supports dynamic templates with scoped data context', () => {
    const {view} = renderA2uiComponent(
      List,
      {
        children: {componentId: 'itemComp', path: '/items'},
      },
      {
        initialData: {items: [{n: 'A'}, {n: 'B'}]},
        additionalImpls: [Text],
        additionalComponents: [new ComponentModel('itemComp', 'Text', {text: {path: 'n'}})],
      },
    );

    expect(view.text()).toContain('A');
    expect(view.text()).toContain('B');
  });

  it('renders an array of child ids horizontally when direction is horizontal', () => {
    const {view} = renderA2uiComponent(List, {
      children: ['c1', 'c2'],
      direction: 'horizontal',
    });
    const el = view.element as HTMLElement;
    expect(el.getAttribute('style')).toContain('flex-direction: row');
    expect(view.find('[data-testid="child-c1"]').exists()).toBe(true);
    expect(view.find('[data-testid="child-c2"]').exists()).toBe(true);
  });
});

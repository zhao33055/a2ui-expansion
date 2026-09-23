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
 * Row (← React `catalog-components.test.tsx` → "Row renders multiple children").
 *
 * Asserts the horizontal flex style and that both referenced children resolve
 * to nodes (rendered here as the test stub's `data-testid="child-<id>"`).
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {Row} from '../index';

describe('Row', () => {
  it('renders multiple children horizontally', () => {
    const {view} = renderA2uiComponent(Row, {children: ['c1', 'c2']});
    const el = view.element as HTMLElement;
    expect(el.getAttribute('style')).toContain('display: flex');
    expect(el.getAttribute('style')).toContain('flex-direction: row');
    expect(view.find('[data-testid="child-c1"]').exists()).toBe(true);
    expect(view.find('[data-testid="child-c2"]').exists()).toBe(true);
  });
});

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
 * Column (← React `catalog-components.test.tsx` → "Column renders children
 * vertically").
 *
 * Asserts the flex column style and that referenced children are resolved to
 * nodes (rendered here as the test stub's `data-testid="child-<id>"`).
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {Column} from '../index';

describe('Column', () => {
  it('renders children vertically', () => {
    const {view} = renderA2uiComponent(Column, {children: ['c1']});
    // The first <div> in document order is the Column's flex container.
    const container = view.find('div');
    expect(container.attributes('style')).toContain('flex-direction: column');
    expect(view.find('[data-testid="child-c1"]').exists()).toBe(true);
  });
});

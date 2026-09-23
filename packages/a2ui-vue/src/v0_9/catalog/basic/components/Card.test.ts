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
 * Card (← React `catalog-components.test.tsx` → "Card renders its child").
 *
 * Asserts the `.a2ui-card` container and that the single `child` resolves to a
 * node (rendered here as the test stub's `data-testid="child-<id>"`).
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {Card} from '../index';

describe('Card', () => {
  it('renders its child', () => {
    const {view} = renderA2uiComponent(Card, {child: 'c1'});
    expect(view.find('.a2ui-card').exists()).toBe(true);
    expect(view.find('[data-testid="child-c1"]').exists()).toBe(true);
  });
});

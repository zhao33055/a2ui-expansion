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
 * Tabs (← React `catalog-components.test.tsx` → "Tabs switches active tab
 * content").
 *
 * Only the active tab's child renders. Clicking a header switches the active
 * index (local UI state) and swaps which child is in the tree.
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {Tabs} from '../index';

describe('Tabs', () => {
  it('switches active tab content on header click', async () => {
    const {view} = renderA2uiComponent(Tabs, {
      tabs: [
        {title: 'Home', child: 'home_c'},
        {title: 'Settings', child: 'settings_c'},
      ],
    });

    // Home is active by default; Settings is not rendered.
    expect(view.find('[data-testid="child-home_c"]').exists()).toBe(true);
    expect(view.find('[data-testid="child-settings_c"]').exists()).toBe(false);

    // The Settings header is the second tab button.
    const settingsButton = view.findAll('button').at(1);
    expect(settingsButton).toBeTruthy();
    await settingsButton!.trigger('click');

    expect(view.find('[data-testid="child-home_c"]').exists()).toBe(false);
    expect(view.find('[data-testid="child-settings_c"]').exists()).toBe(true);
  });
});

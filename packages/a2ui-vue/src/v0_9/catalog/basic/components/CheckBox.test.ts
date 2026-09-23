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
 * CheckBox (← React `catalog-components.test.tsx` → "CheckBox updates data").
 *
 * Ticking the checkbox writes back through `setValue`, landing in the data model
 * at the bound path.
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {CheckBox} from '../index';

describe('CheckBox', () => {
  it('updates the data model when checked', async () => {
    const {surface, view} = renderA2uiComponent(CheckBox, {
      label: 'Agree',
      value: {path: '/agreed'},
    });

    const input = view.find('input[type="checkbox"]').element as HTMLInputElement;
    input.checked = true;
    await input.dispatchEvent(new Event('change'));

    expect(surface.dataModel.get('/agreed')).toBe(true);
  });
});

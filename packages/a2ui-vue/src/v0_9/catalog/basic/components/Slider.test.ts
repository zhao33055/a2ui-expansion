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
 * Slider (← React `catalog-components.test.tsx` → "Slider updates data").
 *
 * Moving the range input writes the parsed number back through `setValue`,
 * landing in the data model at the bound path. The `.value` is set before
 * dispatching `input` (jsdom does not recompute a range's value from `min/max`).
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {Slider} from '../index';

describe('Slider', () => {
  it('updates the data model on change', async () => {
    const {surface, view} = renderA2uiComponent(Slider, {
      label: 'Volume',
      value: {path: '/vol'},
      max: 100,
    });

    const input = view.find('input[type="range"]').element as HTMLInputElement;
    input.value = '75';
    await input.dispatchEvent(new Event('input'));

    expect(surface.dataModel.get('/vol')).toBe(75);
  });
});

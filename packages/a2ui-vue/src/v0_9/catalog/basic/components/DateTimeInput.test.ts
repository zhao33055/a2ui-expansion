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
 * DateTimeInput (← React `catalog-components.test.tsx` → "DateTimeInput handles
 * date changes").
 *
 * `enableDate` yields a `date` input; changing it writes the value back through
 * `setValue` to the bound path.
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {DateTimeInput} from '../index';

describe('DateTimeInput', () => {
  it('handles date changes', async () => {
    const {surface, view} = renderA2uiComponent(DateTimeInput, {
      label: 'When',
      value: {path: '/date'},
      enableDate: true,
    });

    const input = view.find('input[type="date"]').element as HTMLInputElement;
    input.value = '2026-03-20';
    await input.dispatchEvent(new Event('input'));

    expect(surface.dataModel.get('/date')).toBe('2026-03-20');
  });
});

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
 * ChoicePicker (← React `catalog-components.test.tsx` → "Input Components").
 *
 * Ported the three core behaviors: mutually-exclusive (radio) selection, the
 * filterable box, and chip selection. Writes land in the data model via
 * `setValue` (always a `string[]`, single-element for mutuallyExclusive).
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {ChoicePicker} from '../index';

describe('ChoicePicker', () => {
  it('mutuallyExclusive selection replaces the value', async () => {
    const {surface, view} = renderA2uiComponent(ChoicePicker, {
      label: 'Pick',
      options: [
        {label: 'A', value: 'a'},
        {label: 'B', value: 'b'},
      ],
      value: {path: '/picked'},
      variant: 'mutuallyExclusive',
    });

    const radios = view.findAll('input[type="radio"]');
    await radios.at(0)!.trigger('change');
    expect(surface.dataModel.get('/picked')).toEqual(['a']);

    await radios.at(1)!.trigger('change');
    expect(surface.dataModel.get('/picked')).toEqual(['b']);
  });

  it('filters options by the filter box', async () => {
    const {view} = renderA2uiComponent(ChoicePicker, {
      label: 'Pick',
      options: [
        {label: 'Apple', value: 'apple'},
        {label: 'Banana', value: 'banana'},
      ],
      value: {path: '/picked'},
      filterable: true,
    });

    expect(view.text()).toContain('Apple');
    expect(view.text()).toContain('Banana');

    const filter = view.find('input[type="text"]').element as HTMLInputElement;
    filter.value = 'App';
    await filter.dispatchEvent(new Event('input'));

    expect(view.text()).toContain('Apple');
    expect(view.text()).not.toContain('Banana');
  });

  it('renders chips and handles selection', async () => {
    const {surface, view} = renderA2uiComponent(ChoicePicker, {
      label: 'Pick',
      options: [
        {label: 'A', value: 'a'},
        {label: 'B', value: 'b'},
      ],
      value: {path: '/picked'},
      displayStyle: 'chips',
    });

    const chipA = view
      .findAll('button.a2ui-choicepicker-chip')
      .find(b => b.text() === 'A');
    expect(chipA).toBeTruthy();
    await chipA!.trigger('click');

    expect(surface.dataModel.get('/picked')).toEqual(['a']);
  });
});

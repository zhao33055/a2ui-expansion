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
 * TextField (← React `catalog-components.test.tsx` → "TextField" describe).
 *
 * Ported with the 0.10.7 `checks` shape `{condition, message}` (not the older
 * `{call, args, message}` the React test used). `condition: {path}` evaluates
 * the bound value, so an empty value is invalid (error shown) and a filled
 * value is valid (error cleared).
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {TextField} from '../index';

describe('TextField', () => {
  it('updates the data model on change', async () => {
    const {surface, view} = renderA2uiComponent(TextField, {
      label: 'Name',
      value: {path: '/user/name'},
    });

    const input = view.find('input').element as HTMLInputElement;
    input.value = 'Bob';
    await input.dispatchEvent(new Event('input'));

    expect(surface.dataModel.get('/user/name')).toBe('Bob');
  });

  it('shows the validation error, then clears it when satisfied', async () => {
    const {updateData, view} = renderA2uiComponent(
      TextField,
      {
        label: 'Email',
        value: {path: '/email'},
        checks: [{condition: {path: '/email'}, message: 'Required!'}],
      },
      {initialData: {email: ''}},
    );

    expect(view.find('.a2ui-textfield-error').text()).toBe('Required!');

    await updateData('/email', 'test@test.com');

    expect(view.find('.a2ui-textfield-error').exists()).toBe(false);
  });
});

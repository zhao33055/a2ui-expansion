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
 * Button (← React `catalog-components.test.tsx` → `describe('Button')`).
 *
 * Ports the three React Button cases. Note the `checks` shape: the published
 * web_core 0.10.7 `ButtonApi` uses `{condition, message}` (the React test was
 * written against an earlier `{call, args, message}` form). `isValid` is derived
 * by web_core's binder from the condition's truthiness — the Vue Button only
 * reads the resolved `isValid` prop, exactly as the React Button does.
 */

import {describe, it, expect, vi, type Mock} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {Button} from '../index';

describe('Button', () => {
  it('dispatches action on click', async () => {
    const {view, surface} = renderA2uiComponent(Button, {
      action: {event: {name: 'submit_clicked'}},
      child: 'label1',
    });

    const actionSpy: Mock = vi.fn();
    const sub = surface.onAction.subscribe(actionSpy);
    try {
      await view.find('button').trigger('click');
    } finally {
      sub.unsubscribe();
    }

    expect(actionSpy).toHaveBeenCalledWith(expect.objectContaining({name: 'submit_clicked'}));
  });

  it('is disabled when isValid is false (via checks)', async () => {
    const {view, updateData} = renderA2uiComponent(
      Button,
      {
        action: {event: {name: 'submit'}},
        checks: [{condition: {path: '/name'}, message: 'Name is required'}],
      },
      {initialData: {name: ''}},
    );

    const button = view.find('button');
    expect(button.attributes('disabled')).toBeDefined();

    await updateData('/name', 'Alice');

    expect(button.attributes('disabled')).toBeUndefined();
  });

  it('renders its child', () => {
    const {view} = renderA2uiComponent(Button, {child: 'inner1'});
    expect(view.find('[data-testid="child-inner1"]').exists()).toBe(true);
  });
});

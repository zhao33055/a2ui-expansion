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
 * Modal (← React `catalog-components.test.tsx` → "Modal opens content on
 * trigger click").
 *
 * The trigger child renders immediately; the content child only mounts once the
 * trigger is clicked (local `isOpen` state).
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {Modal} from '../index';

describe('Modal', () => {
  it('opens content on trigger click', async () => {
    const {view} = renderA2uiComponent(Modal, {
      trigger: 't1',
      content: 'c1',
    });

    // Trigger is present; content is not rendered until opened.
    expect(view.find('[data-testid="child-t1"]').exists()).toBe(true);
    expect(view.find('[data-testid="child-c1"]').exists()).toBe(false);

    await view.find('[data-testid="child-t1"]').trigger('click');

    expect(view.find('[data-testid="child-c1"]').exists()).toBe(true);
  });

  it('closes on overlay background click', async () => {
    const {view} = renderA2uiComponent(Modal, {
      trigger: 't1',
      content: 'c1',
    });

    await view.find('[data-testid="child-t1"]').trigger('click');
    expect(view.find('[data-testid="child-c1"]').exists()).toBe(true);

    // Clicking the overlay (not the panel) closes the modal.
    await view.find('.a2ui-modal-overlay').trigger('click');
    expect(view.find('[data-testid="child-c1"]').exists()).toBe(false);
  });

  it('carries the a11y bridge id on the trigger only (no duplicate when open)', async () => {
    // Modal is a two-root SFC (always-present trigger + conditional overlay).
    // The bridge id is bound to the trigger — the stable anchor — and NOT to
    // the overlay, so opening must not emit a second data-a2ui-id (the
    // accessibility locator is keyed by id and a duplicate would break it).
    const {view} = renderA2uiComponent(Modal, {trigger: 't1', content: 'c1'});

    expect(view.find('.a2ui-modal-trigger[data-a2ui-id="root"]').exists()).toBe(true);
    expect(view.findAll('[data-a2ui-id="root"]').length).toBe(1);

    await view.find('[data-testid="child-t1"]').trigger('click');
    // Overlay is now open, but still exactly one element carries the id.
    expect(view.find('.a2ui-modal-overlay').exists()).toBe(true);
    expect(view.findAll('[data-a2ui-id="root"]').length).toBe(1);
  });
});

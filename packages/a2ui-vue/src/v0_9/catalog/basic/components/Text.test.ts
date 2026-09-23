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
 * Text (← React `catalog-components.test.tsx` → `describe('Text')`).
 *
 * Ports the three React Text cases to `@vue/test-utils`. No markdown renderer
 * is configured, so the body variant falls back to plain text (the exact branch
 * the React test exercises).
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {Text} from '../index';

describe('Text', () => {
  it('renders static text', () => {
    const {view} = renderA2uiComponent(Text, {text: 'Hello World'});
    expect(view.text()).toContain('Hello World');
  });

  it('renders reactive text from data model', async () => {
    const {view, updateData} = renderA2uiComponent(
      Text,
      {text: {path: '/msg'}},
      {initialData: {msg: 'Initial'}},
    );

    expect(view.text()).toContain('Initial');

    await updateData('/msg', 'Updated');

    expect(view.text()).toContain('Updated');
  });

  it('renders with correct heading tag based on variant', () => {
    const {view} = renderA2uiComponent(Text, {text: 'Title', variant: 'h1'});
    const h1 = view.find('h1');
    expect(h1.exists()).toBe(true);
    expect(h1.text()).toBe('Title');
  });

  it('carries the a11y bridge id on each (per-branch) rendered root', () => {
    // Text is a multi-root SFC (caption→<span>, h1-h5/markdown→<div>). The
    // fragment-root fix binds data-a2ui-id explicitly to whichever branch
    // renders; this guards against a regression back to an un-inheritable
    // fragment (which would drop the id and break the accessibility locator).
    const caption = renderA2uiComponent(Text, {text: 'Hi', variant: 'caption'});
    expect(caption.view.find('[data-a2ui-id="root"]').exists()).toBe(true);

    const heading = renderA2uiComponent(Text, {text: 'Hi', variant: 'h1'});
    expect(heading.view.find('[data-a2ui-id="root"]').exists()).toBe(true);
  });
});

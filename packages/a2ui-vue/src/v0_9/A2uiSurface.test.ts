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
 * A2uiSurface end-to-end.
 *
 * Mounts the real surface entry point against a real web_core `SurfaceModel`
 * with a small multi-component tree (Column → two Texts) and verifies:
 *  1. the resolved tree renders (column + both children) — the "minimal loop";
 *  2. a data-model update re-renders only the bound Text;
 *  3. unmount tears the NodeResolver/effect down cleanly and later data changes
 *     are inert (no re-entrant updates, no throw) — the React renderer's
 *     "unmounts cleanly and later data changes are inert" guarantee.
 */

import {describe, it, expect} from 'vitest';
import {mount, flushPromises} from '@vue/test-utils';
import {nextTick} from 'vue';
import {SurfaceModel, ComponentModel} from '@a2ui/web_core/v0_9';
import A2uiSurface from './A2uiSurface.vue';
import {type VueComponentImplementation} from './adapter';
import {basicCatalog} from './catalog/basic';

function buildSurface() {
  const surface = new SurfaceModel<VueComponentImplementation>('test-surface', basicCatalog);
  surface.dataModel.set('/', {title: 'Initial', body: 'Body text'});

  surface.componentsModel.addComponent(
    new ComponentModel('root', 'Column', {children: ['title', 'body']}),
  );
  surface.componentsModel.addComponent(
    new ComponentModel('title', 'Text', {text: {path: '/title'}, variant: 'h1'}),
  );
  surface.componentsModel.addComponent(
    new ComponentModel('body', 'Text', {text: {path: '/body'}}),
  );
  return surface;
}

describe('A2uiSurface', () => {
  it('renders a resolved component tree end-to-end', async () => {
    const surface = buildSurface();
    const view = mount(A2uiSurface, {props: {surface}});
    await nextTick();

    expect(view.find('h1').text()).toBe('Initial');
    expect(view.text()).toContain('Body text');
    view.unmount();
  });

  it('re-renders a bound child on data-model change', async () => {
    const surface = buildSurface();
    const view = mount(A2uiSurface, {props: {surface}});
    await nextTick();

    expect(view.find('h1').text()).toBe('Initial');

    surface.dataModel.set('/title', 'Updated title');
    await flushPromises();
    await nextTick();

    expect(view.find('h1').text()).toBe('Updated title');
    view.unmount();
  });

  it('unmounts cleanly and later data changes are inert', async () => {
    const surface = buildSurface();
    const view = mount(A2uiSurface, {props: {surface}});
    await nextTick();
    expect(view.find('h1').exists()).toBe(true);

    view.unmount();

    // After teardown the resolver/effect are gone; a data change must not throw
    // and must not reach the (removed) DOM.
    expect(() => surface.dataModel.set('/title', 'post-unmount')).not.toThrow();
    await nextTick();
  });
});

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
 * Adapter `render` path (← React `tests/v0_9/adapter.test.tsx`).
 *
 * The `render` entry is the GenericBinder self-binding fallback used when an
 * impl has no `view`. This test drives it directly — mounting `impl.render`
 * with a `context` prop, exactly as the node surface's `RenderFallback` does —
 * and swaps the `ComponentContext` reference between two surfaces to prove the
 * binder is REBUILT on context reference change: its data subscriptions are
 * re-scoped to the new surface's data model (the old surface no longer drives
 * the component), which the pre-fix `!binder` guard never allowed.
 */

import {describe, it, expect} from 'vitest';
import {defineComponent, h} from 'vue';
import {mount} from '@vue/test-utils';
import {
  Catalog,
  CommonSchemas,
  ComponentContext,
  ComponentModel,
  SurfaceModel,
} from '@a2ui/web_core/v0_9';
import {z} from 'zod';
import {createComponentImplementation, type VueComponentImplementation} from './adapter';
import type {ResolvedProps} from './types';

const TestApi = {
  name: 'BridgedText',
  schema: z.object({text: CommonSchemas.DynamicString}),
} as const;

const TestSFC = defineComponent({
  name: 'BridgedTextSfc',
  props: {
    props: {type: Object, required: true},
    buildChild: {type: Function, required: true},
    context: {type: Object, required: true},
  },
  setup(props) {
    const p = props as unknown as {props: ResolvedProps<typeof TestApi>};
    return () => h('span', {class: 'bridged-text'}, String(p.props.text ?? ''));
  },
});

/** A host that forwards a mutable `context` prop to the impl's render entry. */
function renderEntry(impl: VueComponentImplementation, context: ComponentContext) {
  return mount(
    defineComponent({
      name: 'RenderHost',
      props: {context: {type: Object, required: true}},
      setup(props) {
        return () => h(impl.render, {context: props.context, buildChild: () => null});
      },
    }),
    {props: {context}},
  );
}

function buildSurface(impl: VueComponentImplementation, id: string, greeting: string) {
  const surface = new SurfaceModel('surface-' + id, new Catalog('test-catalog', [impl]));
  surface.dataModel.set('/', {greeting});
  surface.componentsModel.addComponent(
    new ComponentModel('c1', TestApi.name, {text: {path: '/greeting'}}),
  );
  return surface;
}

describe('adapter render path', () => {
  it('rebuilds the binder when the context reference changes (re-scopes data)', async () => {
    const impl = createComponentImplementation(TestApi, TestSFC);
    const surfaceA = buildSurface(impl, 'a', 'from surface A');
    const surfaceB = buildSurface(impl, 'b', 'from surface B');

    const view = renderEntry(impl, new ComponentContext(surfaceA, 'c1', '/'));
    await view.vm.$nextTick();
    expect(view.find('.bridged-text').text()).toBe('from surface A');

    // A new context reference (the component moved to another surface / model)
    // must rebuild the binder so its subscriptions re-scope to the new surface.
    const ctxB = new ComponentContext(surfaceB, 'c1', '/');
    await view.setProps({context: ctxB});
    await view.vm.$nextTick();
    expect(view.find('.bridged-text').text()).toBe('from surface B');

    // The old surface is now detached: changing its data must NOT re-render the
    // component — proof the first binder's subscription was dropped, not reused.
    surfaceA.dataModel.set('/greeting', 'stale surface A');
    await view.vm.$nextTick();
    expect(view.find('.bridged-text').text()).toBe('from surface B');

    // ...and the new surface's data model now drives it.
    surfaceB.dataModel.set('/greeting', 're-scoped to B');
    await view.vm.$nextTick();
    expect(view.find('.bridged-text').text()).toBe('re-scoped to B');

    view.unmount();
  });
});

/*
 * Copyright 2024 Google LLC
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
 *
 * This file is adapted from @a2ui/react (A2UI, https://github.com/a2ui-project/a2ui) and modified by JasonZhao <heqizhao@aliyun.com>.
 */

/**
 * In-tree placeholder components (← React `LoadingPlaceholder` and
 * `UnresolvedChildReference` in node-view.tsx).
 *
 * These are render-layer stand-ins, not protocol code — they render web_core
 * nodes that are not (yet) resolvable.
 */

import {defineComponent, h, onMounted} from 'vue';
import type {PropType} from 'vue';
import type {SurfaceModel} from '@a2ui/web_core/v0_9';
import type {VueComponentImplementation} from './adapter';

type Surface = SurfaceModel<VueComponentImplementation>;

/** Stands in for a component that has not arrived, or has just been removed. */
export const LoadingPlaceholder = defineComponent({
  name: 'A2uiLoadingPlaceholder',
  props: {
    componentId: {type: String, required: true},
  },
  setup(props) {
    return () =>
      h('div', {style: {color: 'gray', padding: '4px'}}, `[Loading ${props.componentId}...]`);
  },
});

/** Unresolved-reference reports already dispatched, per surface. */
const reportedUnresolved = new WeakMap<Surface, Set<string>>();

/**
 * The in-tree notice for a child reference the resolver built no node for.
 * Also reports it through the surface's error channel once per (id, path) so
 * agents see it too. The report runs in an effect (onMounted): dispatching
 * during render would invoke onError subscribers while Vue is patching.
 */
export const UnresolvedChildReference = defineComponent({
  name: 'A2uiUnresolvedChildReference',
  props: {
    surface: {type: Object as PropType<Surface>, required: false, default: null},
    id: {type: String, required: true},
    requestedPath: {type: String, required: true},
    detail: {type: String, required: true},
  },
  setup(props) {
    const message = `Unresolved child reference '${props.id}' at '${props.requestedPath}': ${props.detail}`;
    onMounted(() => {
      const surface = props.surface;
      if (!surface) {
        return;
      }
      let seen = reportedUnresolved.get(surface);
      if (!seen) {
        seen = new Set();
        reportedUnresolved.set(surface, seen);
      }
      const key = JSON.stringify([props.id, props.requestedPath]);
      if (!seen.has(key)) {
        seen.add(key);
        void surface.dispatchError({code: 'UNRESOLVED_CHILD_REFERENCE', message});
      }
    });
    return () => h('div', {style: {color: 'red'}}, message);
  },
});

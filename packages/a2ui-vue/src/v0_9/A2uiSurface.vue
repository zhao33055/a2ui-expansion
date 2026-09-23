<!--
Copyright 2024 Google LLC
Copyright 2026 JasonZhao <heqizhao@aliyun.com>

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

     https://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

This file is adapted from @a2ui/react (A2UI, https://github.com/a2ui-project/a2ui) and modified by JasonZhao <heqizhao@aliyun.com>.
-->

<!--
  Surface renderer driven by the node layer (← React `A2uiSurface.tsx`).

  Creates one `NodeResolver`, subscribes to its `rootNode` signal, and renders
  the resolved `ComponentNode` tree. Each implementation's `view` subscribes to
  its own node's props, so a data change re-renders exactly the affected
  component. This component only dispatches.

  Reactivity: the resolver is created in setup and its `rootNode` signal is
  bridged to a `shallowRef` via a web_core `effect` (never `reactive()`, which
  would deep-proxy web_core's internal tree). Both are torn down in the
  component scope (auto on unmount) and on surface swap, matching React's
  dispose-then-recreate semantics.
-->
<script setup lang="ts">
import {onScopeDispose, provide, shallowRef, watch} from 'vue';
import {NodeResolver, effect, getValue} from '@a2ui/web_core/v0_9';
import type {ComponentNode, SurfaceModel} from '@a2ui/web_core/v0_9';
import type {VueComponentImplementation} from './adapter';
import {SURFACE_KEY} from './context/surfaceContext';
import {LoadingPlaceholder} from './placeholders';
import A2uiNode from './A2uiNode.vue';

type Surface = SurfaceModel<VueComponentImplementation>;

const props = defineProps<{surface: Surface}>();

provide(SURFACE_KEY, props.surface);

// The resolver lives in plain (non-reactive) locals; only its `rootNode` signal
// is bridged into a `shallowRef` so the view re-renders when the root node
// arrives or is replaced.
const root = shallowRef<ComponentNode<VueComponentImplementation> | undefined>(undefined);
let resolver: NodeResolver<VueComponentImplementation> | undefined;
let stop: (() => void) | undefined;

function bind(surface: Surface) {
  stop?.();
  resolver?.dispose();
  resolver = new NodeResolver(surface, surface.catalog);
  // Bridge the signal to Vue. `getValue` tracks; identity-compared to avoid
  // redundant re-renders. `effect` returns a stop fn disposed with the scope.
  stop = effect(() => {
    const r = resolver;
    if (!r) return;
    const next = getValue(r.rootNode);
    if (!Object.is(next, root.value)) {
      root.value = next;
    }
  });
}

bind(props.surface);
watch(
  () => props.surface,
  s => bind(s),
);
onScopeDispose(() => {
  stop?.();
  resolver?.dispose();
  resolver = undefined;
});
</script>

<template>
  <LoadingPlaceholder v-if="!root" component-id="root" />
  <A2uiNode v-else :node="root" />
</template>

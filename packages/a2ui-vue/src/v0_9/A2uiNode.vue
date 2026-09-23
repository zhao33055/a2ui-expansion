<!--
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
-->

<!--
  Recursive node renderer (← React `NodeView` + `RenderFallback` in A2uiSurface.tsx).

  Renders one resolved `ComponentNode`:
   - unknown-type  → red inline notice
   - placeholder   → LoadingPlaceholder
   - impl.view     → the generated view wrapper (subscribes to node.props itself)
   - else impl.render → RenderFallback (GenericBinder self-binding path)

  Written as a plain `<script>` component (not `<script setup>`) because its
  whole body is `h()` render logic — the direct Vue analogue of the React
  `NodeView`. This is the sanctioned h() node layer.

  `buildChild` is a stable `computed` so an unchanged parent hands its children
  a stable builder reference; Vue then reuses child `A2uiNode` instances (keyed
  by `instanceId`) instead of re-creating them — the Vue analogue of React's
  `memo` + per-node `useSyncExternalStore` fine-grained re-render.

  The component is recursive; it is held in an explicitly-typed `const`
  (annotated `Component`) and referenced from within, which breaks the type
  inference cycle that a bare `export default defineComponent` would create.
-->
<script lang="ts">
import {computed, defineComponent, h} from 'vue';
import type {Component, PropType} from 'vue';
import {isComponentNode} from '@a2ui/web_core/v0_9';
import type {ComponentNode, SurfaceModel} from '@a2ui/web_core/v0_9';
import type {VueComponentImplementation} from './adapter';
import {useA2uiSurface} from './context/surfaceContext';
import {type NodeBuildChild, useNodeView} from './node-view';
import {LoadingPlaceholder, UnresolvedChildReference} from './placeholders';

type Surface = SurfaceModel<VueComponentImplementation>;
type Node = ComponentNode<VueComponentImplementation>;

const NODE: PropType<Node> = Object as PropType<Node>;
const IMPL: PropType<VueComponentImplementation> = Object as PropType<VueComponentImplementation>;

/** Fallback for an impl with no `view`: bind itself via the node layer's raw-id buildChild. */
const RenderFallback = defineComponent({
  name: 'A2uiRenderFallback',
  props: {
    node: {type: NODE, required: true},
    impl: {type: IMPL, required: true},
    buildChild: {type: Function as PropType<NodeBuildChild>, required: true},
  },
  setup(props) {
    const handle = useNodeView(props.node, props.buildChild);
    return () => {
      if (!handle.context.value) {
        return h(LoadingPlaceholder, {componentId: props.node.componentId});
      }
      return h(props.impl.render, {
        context: handle.context.value,
        buildChild: handle.rawBuildChild.value,
      });
    };
  },
});

const A2uiNodeComponent: Component = defineComponent({
  name: 'A2uiNode',
  props: {node: {type: NODE, required: true}},
  setup(props) {
    const surface: Surface = useA2uiSurface();

    const buildChild = computed<NodeBuildChild>(() => {
      const node = props.node;
      return (child, basePath) => {
        if (isComponentNode(child)) {
          return h(A2uiNodeComponent, {key: child.instanceId, node: child});
        }
        // The resolver turns every child reference it can identify into a node,
        // so a leftover id was never classified. Distinguish the two causes a
        // catalog author can actually have.
        const requested = basePath ?? node.dataPath;
        const detail = surface.componentsModel.get(child)
          ? 'the component exists, but the catalog schema does not mark the referencing ' +
            'property as a component id. Use componentId() or childList() from ' +
            '@a2ui/web_core.'
          : 'no component with this id exists on the surface.';
        return h(UnresolvedChildReference, {
          key: JSON.stringify([child, requested]),
          surface,
          id: child,
          requestedPath: requested,
          detail,
        });
      };
    });

    return () => {
      const node = props.node;
      if (node.state === 'unknown-type') {
        return h('div', {style: {color: 'red'}}, `Unknown component type: ${node.type}`);
      }
      if (node.isPlaceholder) {
        return h(LoadingPlaceholder, {componentId: node.componentId});
      }
      const impl = node.impl;
      if (!impl) {
        // Type narrowing; unreachable for a resolved node.
        return null;
      }
      if (!impl.view) {
        return h(RenderFallback, {node, impl, buildChild: buildChild.value});
      }
      return h(impl.view, {node, buildChild: buildChild.value});
    };
  },
});

export default A2uiNodeComponent;
</script>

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
  ChildList (← React `ChildList.tsx`).

  Renders a resolved child list: each entry is either a plain component id
  (string) or a scoped `{id, basePath}` ref. Delegates actual node rendering to
  the `buildChild` supplied by the parent view.

  Render-function body (not `<script setup>`): it maps a child array to VNodes,
  the direct Vue analogue of the React `Fragment.map`. The VNodes returned by
  `buildChild` already carry their own keys (node `instanceId` for resolved
  children), so returning them as a bare array reproduces the Fragment's
  no-wrapper behavior — no extra DOM node between the flex container and its
  children.
-->
<script lang="ts">
import {computed, defineComponent} from 'vue';
import type {PropType, VNode, VNodeArrayChildren} from 'vue';
import type {ResolvedChildRef, SfcBuildChild} from '../../../types';

export default defineComponent({
  name: 'A2uiChildList',
  props: {
    childList: {
      type: Array as PropType<(string | ResolvedChildRef)[]>,
      required: true,
    },
    buildChild: {
      type: Function as PropType<SfcBuildChild>,
      required: true,
    },
  },
  setup(props) {
    const children = computed<VNodeArrayChildren>(() => {
      if (!Array.isArray(props.childList)) return [];
      return props.childList.map(childRef => {
        if (typeof childRef === 'string') {
          return props.buildChild(childRef) as VNode;
        }
        return props.buildChild(childRef.id, childRef.basePath) as VNode;
      });
    });
    // Return the VNode array directly (no wrapper element) so the children are
    // the flex container's direct flex items, matching the React Fragment.
    return () => children.value;
  },
});
</script>

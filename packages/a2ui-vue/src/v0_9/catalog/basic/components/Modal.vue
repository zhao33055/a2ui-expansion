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
  Modal (← React `Modal.tsx`).

  A trigger child plus a locally-held `isOpen` overlay (the `useState` →
  `ref` translation). Clicking the trigger or the × button opens; clicking the
  overlay background or the × button closes. `trigger` and `content` are
  `componentId()` refs — cast for the scoped-ref case (see Button.vue).
-->
<!--
  Modal is a multi-root (fragment) SFC: an always-present trigger div plus a
  conditional overlay (v-if="isOpen"). Vue 3.5 cannot auto-inherit the a11y
  bridge attrs (data-a2ui-id + aria-*) onto a fragment. We opt out of auto
  fallthrough and bind $attrs to the trigger only — the trigger is the
  component's stable, always-rendered anchor, so it is the correct carrier of
  `data-a2ui-id`. The overlay is a transient popup; binding the same id to it
  too would emit a duplicate `data-a2ui-id` while open (breaking the
  accessibility_tree locator, which is keyed by id).
-->
<script lang="ts">
import type {DefineComponent} from 'vue';
// Explicit annotation: without it the inferred merged component type references
// zod internals (via the catalog APIs' ResolvedProps) and vue-tsc cannot emit a
// portable .d.ts (TS2742 under pnpm). Props typing comes from <script setup>'s
// defineProps and is unaffected.
export default {inheritAttrs: false} as DefineComponent;
</script>
<script setup lang="ts">
import {computed, ref} from 'vue';
import type {CSSProperties} from 'vue';
import type {ModalApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedChildRef, ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof ModalApi>>>();

useBasicCatalogStyles();

// Local UI state (← React `useState(false)`); not part of the data model.
const isOpen = ref(false);

const triggerStyle: CSSProperties = {display: 'inline-block'};

const overlayStyle: CSSProperties = {
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  backgroundColor: 'var(--a2ui-modal-overlay-color, rgba(0, 0, 0, 0.5))',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
};

const panelStyle: CSSProperties = {
  backgroundColor: 'var(--a2ui-color-surface, #fff)',
  padding: 'var(--a2ui-modal-padding, var(--a2ui-spacing-l, 24px))',
  borderRadius: 'var(--a2ui-modal-border-radius, var(--a2ui-border-radius, 8px))',
  maxWidth: '90%',
  maxHeight: '90%',
  overflow: 'auto',
  display: 'flex',
  flexDirection: 'column',
  color: 'var(--a2ui-color-on-surface, inherit)',
};

const closeStyle: CSSProperties = {
  border: 'none',
  background: 'none',
  fontSize: 'var(--a2ui-font-size-xl, 1.5rem)',
  cursor: 'pointer',
  padding: 'var(--a2ui-spacing-xs, 4px)',
  color: 'var(--a2ui-color-on-surface, inherit)',
};

const resolveChild = (id?: string) => {
  const c = (id ?? null) as string | ResolvedChildRef | null;
  if (!c) return null;
  if (typeof c === 'string') {
    return props.buildChild(c);
  }
  return props.buildChild(c.id, c.basePath);
};

const triggerVnode = computed(() => resolveChild(props.props.trigger));
const contentVnode = computed(() => resolveChild(props.props.content));
</script>

<template>
  <div v-bind="$attrs" class="a2ui-modal-trigger" :style="triggerStyle" @click="isOpen = true">
    <component v-if="triggerVnode" :is="triggerVnode" />
  </div>
  <div
    v-if="isOpen"
    class="a2ui-modal-overlay"
    :style="overlayStyle"
    @click="isOpen = false"
  >
    <div :style="panelStyle" @click.stop>
      <div style="display: flex; justify-content: flex-end">
        <button class="a2ui-modal-close" :style="closeStyle" @click="isOpen = false">&times;</button>
      </div>
      <div style="flex: 1">
        <component v-if="contentVnode" :is="contentVnode" />
      </div>
    </div>
  </div>
</template>

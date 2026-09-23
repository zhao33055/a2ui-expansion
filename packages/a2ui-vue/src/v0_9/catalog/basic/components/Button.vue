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
  Button (← React `Button.tsx`).

  Uses the v0.9 `variant` name (not the deprecated `usageHint`) and the
  `isValid` checkable field (disabled when `isValid === false`). The `action`
  prop is already a ready-to-call closure (the node layer / binder resolve it
  to `() => void`), so the click handler is just `action` — we do not build the
  action payload ourselves.
-->
<script setup lang="ts">
import {computed} from 'vue';
import type {ButtonApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedChildRef, ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof ButtonApi>>>();

useBasicCatalogStyles();

const classes = computed(() => {
  const list = ['a2ui-button'];
  if (props.props.variant === 'primary') {
    list.push('a2ui-button--primary');
  } else if (props.props.variant === 'borderless') {
    list.push('a2ui-button--borderless');
  }
  return list.join(' ');
});

const disabled = computed(() => props.props.isValid === false);

const handleClick = () => {
  const action = props.props.action;
  if (typeof action === 'function') {
    action();
  }
};

// `child` (a `componentId()`) resolves to a token string, or — when spawned at
// a scoped data path — a `{id, basePath}` ref. The view token is not expressible
// in the schema-inferred type (which is just `string`), so widen locally.
const childVnode = computed(() => {
  const c = (props.props.child ?? null) as string | ResolvedChildRef | null;
  if (!c) return null;
  if (typeof c === 'string') {
    return props.buildChild(c);
  }
  return props.buildChild(c.id, c.basePath);
});
</script>

<template>
  <button :class="classes" :disabled="disabled" @click="handleClick">
    <component v-if="childVnode" :is="childVnode" />
  </button>
</template>

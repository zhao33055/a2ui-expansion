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
  Card (← React `Card.tsx`).

  A bordered, padded container that renders a single `child`. The themeable
  appearance (border / radius / padding / background / shadow) is inline
  `:style` using the `--a2ui-card-*` variable channel — the React source ships
  no `.module.css`, so nothing is added to the runtime stylesheet.
-->
<script setup lang="ts">
import {computed} from 'vue';
import type {CSSProperties} from 'vue';
import type {CardApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedChildRef, ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {getBaseContainerStyle, getWeightStyle} from '../utils';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof CardApi>>>();

useBasicCatalogStyles();

const style = computed<CSSProperties>(() => ({
  ...getBaseContainerStyle(),
  ...getWeightStyle(props.props.weight),
  display: 'block',
  border: 'var(--a2ui-card-border, var(--a2ui-border))',
  borderRadius: 'var(--a2ui-card-border-radius, var(--a2ui-border-radius, 8px))',
  padding: 'var(--a2ui-card-padding, var(--a2ui-spacing-m, 16px))',
  background: 'var(--a2ui-card-background, var(--a2ui-color-surface, #fff))',
  color: 'var(--a2ui-color-on-surface, #333)',
  boxShadow: 'var(--a2ui-card-box-shadow, 0 2px 4px rgba(0,0,0,0.1))',
  margin: 'var(--a2ui-card-margin, var(--a2ui-spacing-m))',
}));

// `child` (a `componentId()`) resolves to a token string, or — when spawned at
// a scoped data path — a `{id, basePath}` ref. Widen the schema-inferred
// `string` to match (see Button.vue).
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
  <div class="a2ui-card" :style="style">
    <component v-if="childVnode" :is="childVnode" />
  </div>
</template>

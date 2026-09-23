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
  Divider (← React `Divider.tsx`).

  A themed separating line. Orientation comes from the v0.9 `axis` prop
  (`'horizontal'` | `'vertical'`). All styling is inline `:style` — the React
  source ships no `.module.css` rules, so nothing is added to the runtime
  stylesheet.
-->
<script setup lang="ts">
import {computed} from 'vue';
import type {CSSProperties} from 'vue';
import type {DividerApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof DividerApi>>>();

useBasicCatalogStyles();

const style = computed<CSSProperties>(() => {
  const isVertical = props.props.axis === 'vertical';
  const base: CSSProperties = {
    border: 'none',
    backgroundColor: 'var(--a2ui-color-border, #ccc)',
  };
  if (isVertical) {
    base.width = 'var(--a2ui-border-width, 1px)';
    base.height = '100%';
    base.margin = '0 var(--a2ui-divider-spacing, var(--a2ui-spacing-m, 0.5rem))';
  } else {
    base.width = '100%';
    base.height = 'var(--a2ui-border-width, 1px)';
    base.margin = 'var(--a2ui-divider-spacing, var(--a2ui-spacing-m, 0.5rem)) 0';
  }
  return base;
});
</script>

<template>
  <div :style="style" />
</template>

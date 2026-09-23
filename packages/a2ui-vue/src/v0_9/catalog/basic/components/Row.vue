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
  Row (← React `Row.tsx`).

  A horizontal flex container. Uses the v0.9 `justify` / `align` names (not
  the deprecated `distribution` / `alignment`) and `weight`, mirroring
  Column.vue with `flexDirection: 'row'` and the `--a2ui-row-gap` token.
-->
<script setup lang="ts">
import {computed} from 'vue';
import type {CSSProperties} from 'vue';
import type {RowApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {getWeightStyle, mapAlign, mapJustify} from '../utils';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';
import ChildList from './ChildList.vue';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof RowApi>>>();

useBasicCatalogStyles();

const style = computed<CSSProperties>(() => ({
  ...getWeightStyle(props.props.weight),
  display: 'flex',
  flexDirection: 'row',
  justifyContent: mapJustify(props.props.justify),
  alignItems: mapAlign(props.props.align),
  gap: 'var(--a2ui-row-gap, var(--a2ui-spacing-m))',
}));
</script>

<template>
  <div :style="style">
    <ChildList :child-list="props.props.children" :build-child="props.buildChild" />
  </div>
</template>

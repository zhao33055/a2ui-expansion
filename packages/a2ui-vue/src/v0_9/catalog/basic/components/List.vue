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
  List (← React `List.tsx`).

  A flex list of children. `direction` switches the axis (default vertical);
  horizontal lists scroll on `x` and clip on `y` (and vice-versa). `children`
  is either an array of ids or a scoped `{componentId, path}` template — both
  flow through `ChildList`, which hands each resolved ref (string or
  `{id, basePath}`) to `buildChild`.
-->
<script setup lang="ts">
import {computed} from 'vue';
import type {CSSProperties} from 'vue';
import type {ListApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {mapAlign} from '../utils';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';
import ChildList from './ChildList.vue';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof ListApi>>>();

useBasicCatalogStyles();

const isHorizontal = computed(() => props.props.direction === 'horizontal');

const style = computed<CSSProperties>(() => ({
  display: 'flex',
  flexDirection: isHorizontal.value ? 'row' : 'column',
  alignItems: mapAlign(props.props.align),
  overflowX: isHorizontal.value ? 'auto' : 'hidden',
  overflowY: isHorizontal.value ? 'hidden' : 'auto',
  gap: 'var(--a2ui-list-gap, var(--a2ui-spacing-s))',
  padding: 'var(--a2ui-list-padding, 0)',
}));
</script>

<template>
  <div :style="style">
    <ChildList :child-list="props.props.children" :build-child="props.buildChild" />
  </div>
</template>

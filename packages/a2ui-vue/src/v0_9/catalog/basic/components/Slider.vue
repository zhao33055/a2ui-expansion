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
  Slider (← React `Slider.tsx`).

  A range input bound to a (usually data-bound) numeric `value`. On change it
  writes back the parsed number through `props.setValue(...)`. Uses the v0.9.1
  `min` / `max` props. A per-instance unique id pairs the label with the input.
-->
<script setup lang="ts">
import {nextUniqueId} from '../utils';
import type {CSSProperties} from 'vue';
import type {SliderApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof SliderApi>>>();

useBasicCatalogStyles();

const uniqueId = nextUniqueId('a2ui-slider');

const onChange = (e: Event) => {
  props.props.setValue?.(Number((e.target as HTMLInputElement).value));
};

const containerStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--a2ui-spacing-xs, 0.25rem)',
  margin: 'var(--a2ui-slider-margin, var(--a2ui-spacing-m))',
};
const headerStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
};
const labelStyle: CSSProperties = {
  fontSize:
    'var(--a2ui-slider-label-font-size, var(--a2ui-label-font-size, var(--a2ui-font-size-s)))',
  fontWeight: 'var(--a2ui-slider-label-font-weight, var(--a2ui-label-font-weight, bold))',
};
const valueStyle: CSSProperties = {
  fontSize: 'var(--a2ui-font-size-xs, 0.75rem)',
  color: 'var(--a2ui-text-caption-color, light-dark(#666, #aaa))',
};
const inputStyle: CSSProperties = {
  width: '100%',
  cursor: 'pointer',
  accentColor: 'var(--a2ui-slider-thumb-color, var(--a2ui-color-primary, #007bff))',
  background: 'var(--a2ui-slider-track-color, var(--a2ui-color-secondary, #e9ecef))',
};
</script>

<template>
  <div :style="containerStyle">
    <div :style="headerStyle">
      <label v-if="props.props.label" :for="uniqueId" :style="labelStyle">{{ props.props.label }}</label>
      <span :style="valueStyle">{{ props.props.value }}</span>
    </div>
    <input
      :id="uniqueId"
      type="range"
      :min="props.props.min ?? 0"
      :max="props.props.max"
      :value="props.props.value ?? 0"
      :style="inputStyle"
      @input="onChange"
    />
  </div>
</template>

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
  CheckBox (← React `CheckBox.tsx`).

  A checkbox bound to a (usually data-bound) `value`. On change it writes back
  through `props.setValue(checked)` — the two-way setter the node surface
  installs for a writable dynamic `value`. The label pairs with the input via a
  per-instance unique id (Vue analogue of `React.useId()`).
-->
<script setup lang="ts">
import {computed} from 'vue';
import type {CSSProperties} from 'vue';
import type {CheckBoxApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {nextUniqueId} from '../utils';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof CheckBoxApi>>>();

useBasicCatalogStyles();

// Stable per-instance id (setup runs once per rendered instance), pairing the
// label's `htmlFor` with the input's `id` (← React `useId()`).
const uniqueId = nextUniqueId('a2ui-checkbox');

const hasError = computed(() => (props.props.validationErrors?.length ?? 0) > 0);

const onChange = (e: Event) => {
  props.props.setValue?.((e.target as HTMLInputElement).checked);
};

const containerStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  margin: 'var(--a2ui-checkbox-margin, var(--a2ui-spacing-m))',
};
const rowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--a2ui-checkbox-gap, var(--a2ui-spacing-s, 0.5rem))',
};
const inputBaseStyle: CSSProperties = {
  cursor: 'pointer',
  width: 'var(--a2ui-checkbox-size, 1rem)',
  height: 'var(--a2ui-checkbox-size, 1rem)',
  background: 'var(--a2ui-checkbox-background, inherit)',
  border: 'var(--a2ui-checkbox-border, var(--a2ui-border))',
  borderRadius: 'var(--a2ui-checkbox-border-radius, 4px)',
  outline: 'none',
};
const inputErrorStyle: CSSProperties = {
  outline: '1px solid var(--a2ui-checkbox-color-error, red)',
};
const labelBaseStyle: CSSProperties = {
  cursor: 'pointer',
  color: 'var(--a2ui-color-on-surface, inherit)',
  fontSize:
    'var(--a2ui-checkbox-label-font-size, var(--a2ui-label-font-size, var(--a2ui-font-size-s)))',
  fontWeight: 'var(--a2ui-checkbox-label-font-weight, var(--a2ui-label-font-weight, bold))',
};
const labelErrorStyle: CSSProperties = {
  color: 'var(--a2ui-checkbox-color-error, red)',
};
const errorStyle: CSSProperties = {
  fontSize: 'var(--a2ui-font-size-xs, 0.75rem)',
  color: 'var(--a2ui-checkbox-color-error, red)',
  marginTop: '4px',
};

const inputStyle = computed<CSSProperties>(() => ({
  ...inputBaseStyle,
  ...(hasError.value ? inputErrorStyle : {}),
}));
const labelStyle = computed<CSSProperties>(() => ({
  ...labelBaseStyle,
  ...(hasError.value ? labelErrorStyle : {}),
}));
</script>

<template>
  <div :style="containerStyle">
    <div :style="rowStyle">
      <input
        :id="uniqueId"
        type="checkbox"
        :checked="!!props.props.value"
        :style="inputStyle"
        @change="onChange"
      />
      <label v-if="props.props.label" :for="uniqueId" :style="labelStyle">
        {{ props.props.label }}
      </label>
    </div>
    <span v-if="hasError" :style="errorStyle">{{ props.props.validationErrors?.[0] }}</span>
  </div>
</template>

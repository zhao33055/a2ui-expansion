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
  DateTimeInput (← React `DateTimeInput.tsx`).

  A date / time / datetime-local input bound to a (usually data-bound) `value`;
  on change it writes back through `props.setValue(...)`. `enableDate` /
  `enableTime` pick the input `type`. A stored ISO value is normalized to the
  length the chosen input type accepts before being shown.

  The React module-level injection of a `<style>` for the `::-webkit-datetime-edit`
  pseudo-element (which `:style` can't reach) is replicated in the plain
  `<script>` block below — it runs once at module import, guarded by an element
  id, the same "single runtime sheet" idempotency as `useBasicCatalogStyles`.
-->
<script lang="ts">
// Inject once per document (← the module-level side effect in the React source).
if (typeof document !== 'undefined') {
  const styleId = 'a2ui-date-time-input-webkit-styles';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      .a2ui-date-time-input::-webkit-datetime-edit,
      .a2ui-date-time-input::-webkit-datetime-edit-fields-wrapper {
        color: var(--a2ui-datetimeinput-color, var(--a2ui-color-on-input, #333));
      }
    `;
    document.head.appendChild(style);
  }
}

// Trim a stored value to the length the chosen input type accepts (← React).
function normalizeDateTimeValue(value: string | null | undefined, type: string): string {
  if (!value) return '';
  const hasT = value.includes('T');
  const split = value.split('T');
  const datePart = (hasT ? split[0] : value)?.substring(0, 10) ?? '';
  const timePart = (hasT ? split[1] : value)?.substring(0, 5) ?? '';
  switch (type) {
    case 'date':
      return datePart;
    case 'time':
      return timePart;
    case 'datetime-local':
      return `${datePart}T${timePart}`;
  }
  return '';
}
</script>
<script setup lang="ts">
import {computed} from 'vue';
import type {CSSProperties} from 'vue';
import type {DateTimeInputApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {nextUniqueId} from '../utils';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof DateTimeInputApi>>>();

useBasicCatalogStyles();

// Setup runs once per rendered instance → stable unique id (← `useId()`).
const uniqueId = nextUniqueId('a2ui-datetime-input');

// If neither date nor time are enabled, render nothing.
const shouldRender = computed(() => Boolean(props.props.enableDate || props.props.enableTime));

const inputType = computed(() => {
  const d = Boolean(props.props.enableDate);
  const t = Boolean(props.props.enableTime);
  if (d && !t) return 'date';
  if (!d && t) return 'time';
  return 'datetime-local';
});

const normalizedValue = computed(() =>
  normalizeDateTimeValue(props.props.value as string | undefined, inputType.value),
);

const onChange = (e: Event) => {
  props.props.setValue?.((e.target as HTMLInputElement).value);
};

const containerStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--a2ui-spacing-xs, 0.25rem)',
};
const labelStyle: CSSProperties = {
  fontSize:
    'var(--a2ui-datetimeinput-label-font-size, var(--a2ui-label-font-size, var(--a2ui-font-size-s)))',
  fontWeight: 'var(--a2ui-datetimeinput-label-font-weight, var(--a2ui-label-font-weight, bold))',
};
const inputStyle: CSSProperties = {
  backgroundColor: 'var(--a2ui-datetimeinput-background, var(--a2ui-color-input, #fff))',
  color: 'var(--a2ui-datetimeinput-color, var(--a2ui-color-on-input, #333))',
  border: 'var(--a2ui-datetimeinput-border, var(--a2ui-border))',
  borderRadius: 'var(--a2ui-datetimeinput-border-radius, var(--a2ui-border-radius))',
  padding: 'var(--a2ui-datetimeinput-padding, var(--a2ui-spacing-s))',
  boxSizing: 'border-box',
};
</script>

<template>
  <div v-if="shouldRender" :style="containerStyle">
    <label v-if="props.props.label" :for="uniqueId" :style="labelStyle">{{ props.props.label }}</label>
    <input
      :id="uniqueId"
      class="a2ui-date-time-input"
      :type="inputType"
      :style="inputStyle"
      :value="normalizedValue"
      :min="typeof props.props.min === 'string' ? props.props.min : undefined"
      :max="typeof props.props.max === 'string' ? props.props.max : undefined"
      @input="onChange"
    />
  </div>
</template>

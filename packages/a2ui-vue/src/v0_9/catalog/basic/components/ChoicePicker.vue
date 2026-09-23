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
  ChoicePicker (← React `ChoicePicker.tsx`).

  A selection control over `options: {label, value}[]` bound to a `value:
  string[]`. `mutuallyExclusive` behaves like a radio group (single selection,
  `setValue([val])`); `multipleSelection` toggles membership. An optional
  `filterable` box narrows the visible options by label. `displayStyle: 'chips'`
  renders selectable chips instead of checkboxes/radios.

  Two local concerns are Vue state, not the data model: the `filter` text
  (← `useState('')`) and the radio `groupName` — a per-instance unique id, since
  radio `name` is document-scoped while component ids are only surface-scoped.

  The React `.module.css` rules are translated to `a2ui-choicepicker-*` classes
  in the runtime stylesheet (`styles/basicCatalogStyles.ts`).
-->
<script setup lang="ts">
import {computed, ref} from 'vue';
import type {ChoicePickerApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {nextUniqueId} from '../utils';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof ChoicePickerApi>>>();

useBasicCatalogStyles();

// Local UI state (← React `useState('')`); not part of the data model.
const filter = ref('');
// Radio group name must be unique per rendered instance (radio `name` is
// document-scoped; component ids are only surface-scoped).
const groupName = nextUniqueId('a2ui-choicepicker');

const values = computed<string[]>(() => (Array.isArray(props.props.value) ? props.props.value : []));
const isMutuallyExclusive = computed(() => props.props.variant === 'mutuallyExclusive');
const isChips = computed(() => props.props.displayStyle === 'chips');

const onToggle = (val: string) => {
  const set = props.props.setValue;
  if (!set) return;
  if (isMutuallyExclusive.value) {
    set([val]);
  } else {
    const cur = values.value;
    set(cur.includes(val) ? cur.filter(v => v !== val) : [...cur, val]);
  }
};

const options = computed(() =>
  (props.props.options || []).filter(
    opt =>
      !props.props.filterable ||
      filter.value === '' ||
      String(opt.label).toLowerCase().includes(filter.value.toLowerCase()),
  ),
);

const listClass = computed(
  () => `a2ui-choicepicker-options${isChips.value ? ' a2ui-choicepicker-chips' : ''}`,
);

const onFilter = (e: Event) => {
  filter.value = (e.target as HTMLInputElement).value;
};
</script>

<template>
  <div class="a2ui-choicepicker">
    <strong v-if="props.props.label" class="a2ui-choicepicker-label">{{ props.props.label }}</strong>
    <input
      v-if="props.props.filterable"
      type="text"
      placeholder="Filter options..."
      :value="filter"
      class="a2ui-choicepicker-filter"
      @input="onFilter"
    />
    <div :class="listClass">
      <template v-for="(opt, i) in options" :key="i">
        <button
          v-if="isChips"
          :class="`a2ui-choicepicker-chip chip${values.includes(opt.value) ? ' selected' : ''}`"
          :aria-pressed="values.includes(opt.value)"
          @click="onToggle(opt.value)"
        >
          {{ opt.label }}
        </button>
        <label v-else class="a2ui-choicepicker-option">
          <input
            :type="isMutuallyExclusive ? 'radio' : 'checkbox'"
            :checked="values.includes(opt.value)"
            :name="isMutuallyExclusive ? groupName : undefined"
            @change="onToggle(opt.value)"
          />
          <span class="a2ui-choicepicker-option-text">{{ opt.label }}</span>
        </label>
      </template>
    </div>
  </div>
</template>

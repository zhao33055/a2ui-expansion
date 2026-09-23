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
  TextField (← React `TextField.tsx`).

  A text/number/password input (or textarea for the `longText` variant) bound
  to a (usually data-bound) `value`; on change it writes back through
  `props.setValue(...)`. The React `.module.css` rules (`.host`/`.label`/`.input`
  + `:hover`/`:focus`/`.invalid`/`.error`) are translated to the `a2ui-textfield-*`
  classes in the runtime stylesheet (`styles/basicCatalogStyles.ts`) — the
  selectors here are the plain `a2ui-textfield-*` names, not CSS-Modules hashes.
-->
<script setup lang="ts">
import {computed} from 'vue';
import {nextUniqueId} from '../utils';
import type {TextFieldApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof TextFieldApi>>>();

useBasicCatalogStyles();

const uniqueId = nextUniqueId('a2ui-textfield');

// `variant`/`validationErrors` can be data-bound and recomputed by the binder on
// every change, so these must be reactive (React reads them fresh each render).
const isLong = computed(() => props.props.variant === 'longText');
const type = computed(() =>
  props.props.variant === 'number'
    ? 'number'
    : props.props.variant === 'obscured'
      ? 'password'
      : 'text',
);
const hasError = computed(() => (props.props.validationErrors?.length ?? 0) > 0);

const inputClass = computed(
  () => `a2ui-textfield-input${hasError.value ? ' a2ui-textfield-invalid' : ''}`,
);

const onChange = (e: Event) => {
  props.props.setValue?.((e.target as HTMLInputElement | HTMLTextAreaElement).value);
};
</script>

<template>
  <div class="a2ui-textfield">
    <label v-if="props.props.label" :for="uniqueId" class="a2ui-textfield-label">{{ props.props.label }}</label>
    <textarea
      v-if="isLong"
      :id="uniqueId"
      :class="inputClass"
      :value="props.props.value || ''"
      @input="onChange"
    />
    <input
      v-else
      :id="uniqueId"
      :type="type"
      :class="inputClass"
      :value="props.props.value || ''"
      @input="onChange"
    />
    <span v-if="hasError" class="a2ui-textfield-error">{{ props.props.validationErrors?.[0] }}</span>
  </div>
</template>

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
  Tabs (← React `Tabs.tsx`).

  A tab strip with locally-held `selectedIndex` state (the `useState` →
  `ref` translation). Only the active tab's `child` is rendered. Each `tab.child`
  is a `componentId()` — cast to `string | ResolvedChildRef` for the scoped-ref
  case (see Button.vue).
-->
<script setup lang="ts">
import {computed, ref} from 'vue';
import type {CSSProperties} from 'vue';
import type {TabsApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedChildRef, ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof TabsApi>>>();

useBasicCatalogStyles();

// Local UI state (← React `useState(0)`); not part of the data model.
const selectedIndex = ref(0);

const tabs = computed(() => props.props.tabs || []);
const activeTab = computed(() => tabs.value[selectedIndex.value]);

const tabsContainer: CSSProperties = {display: 'block'};

const tabsHeaders: CSSProperties = {
  display: 'flex',
  gap: 'var(--a2ui-spacing-xs, 0.25rem)',
  borderBottom:
    'var(--a2ui-tabs-border, var(--a2ui-border-width, 1px) solid var(--a2ui-color-border, #ccc))',
  marginBottom: 'var(--a2ui-spacing-m, 0.5rem)',
};

const tabsHeaderBase: CSSProperties = {
  padding: 'var(--a2ui-spacing-m, 0.5rem) var(--a2ui-spacing-l, 1rem)',
  background: 'var(--a2ui-tabs-header-background, transparent)',
  color: 'var(--a2ui-tabs-header-color, var(--a2ui-color-on-surface))',
  border: 'none',
  borderRadius: 'var(--a2ui-border-radius, 0.25rem) var(--a2ui-border-radius, 0.25rem) 0 0',
  cursor: 'pointer',
  fontFamily: 'inherit',
};

const tabsHeaderActive: CSSProperties = {
  background: 'var(--a2ui-tabs-header-background-active, var(--a2ui-color-secondary, #eee))',
  color: 'var(--a2ui-tabs-header-color-active, var(--a2ui-color-on-secondary, #333))',
};

const content: CSSProperties = {
  padding: 'var(--a2ui-tabs-content-padding, 0 var(--a2ui-spacing-m, 0.5rem))',
};

const headerClass = (i: number) =>
  `a2ui-tabs-header a2ui-tab-button${selectedIndex.value === i ? ' active' : ''}`;

const headerStyle = (i: number): CSSProperties => ({
  ...tabsHeaderBase,
  ...(selectedIndex.value === i ? tabsHeaderActive : {}),
});

const selectTab = (i: number) => {
  selectedIndex.value = i;
};

const activeChildVnode = computed(() => {
  const c = activeTab.value?.child as string | ResolvedChildRef | null | undefined;
  if (!c) return null;
  if (typeof c === 'string') {
    return props.buildChild(c);
  }
  return props.buildChild(c.id, c.basePath);
});
</script>

<template>
  <div :style="tabsContainer">
    <div :style="tabsHeaders">
      <button
        v-for="(tab, i) in tabs"
        :key="i"
        :class="headerClass(i)"
        :style="headerStyle(i)"
        @click="selectTab(i)"
      >
        {{ tab.title }}
      </button>
    </div>
    <div :style="content">
      <component v-if="activeChildVnode" :is="activeChildVnode" />
    </div>
  </div>
</template>

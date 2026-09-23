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
  Video (← React `Video.tsx`).

  A `<video>` element with native controls. `url` is a dynamic value (string or
  a data binding) the resolver has already resolved to a string.
-->
<script setup lang="ts">
import {computed} from 'vue';
import type {CSSProperties} from 'vue';
import type {VideoApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {getBaseLeafStyle} from '../utils';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof VideoApi>>>();

useBasicCatalogStyles();

const style = computed<CSSProperties>(() => ({
  ...getBaseLeafStyle(),
  width: '100%',
  height: 'auto',
  borderRadius: 'var(--a2ui-video-border-radius, 0)',
}));
</script>

<template>
  <video :src="props.props.url" controls :style="style" />
</template>

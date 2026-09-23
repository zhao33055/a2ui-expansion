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
  AudioPlayer (← React `AudioPlayer.tsx`).

  A caption (`description`, optional) above a `<audio>` with native controls.
  Both `url` and `description` are dynamic values the resolver has already
  resolved to strings.
-->
<script setup lang="ts">
import {computed} from 'vue';
import type {CSSProperties} from 'vue';
import type {AudioPlayerApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof AudioPlayerApi>>>();

useBasicCatalogStyles();

const containerStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--a2ui-spacing-xs, 0.25rem)',
  background: 'var(--a2ui-audioplayer-background, transparent)',
  borderRadius: 'var(--a2ui-audioplayer-border-radius, 0)',
  padding: 'var(--a2ui-audioplayer-padding, 0)',
};

const captionStyle: CSSProperties = {
  fontSize: 'var(--a2ui-font-size-xs, 0.75rem)',
  color: 'var(--a2ui-text-caption-color, light-dark(#666, #aaa))',
};

const description = computed(() => props.props.description || '');
</script>

<template>
  <div :style="containerStyle">
    <span v-if="description" :style="captionStyle">{{ description }}</span>
    <audio :src="props.props.url" controls />
  </div>
</template>

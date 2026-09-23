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
  Image (← React `Image.tsx`).

  Renders an `<img>`. `fit` maps to `object-fit` (with the `scaleDown` →
  `scale-down` rename); `variant` applies a size preset (icon / avatar /
  smallFeature / largeFeature / header). `description` becomes the `alt` text.
  All sizing is inline `:style` — the React source ships no `.module.css`.
-->
<script setup lang="ts">
import {computed} from 'vue';
import type {CSSProperties} from 'vue';
import type {ImageApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {getBaseLeafStyle, getWeightStyle} from '../utils';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof ImageApi>>>();

useBasicCatalogStyles();

// `scaleDown` is a spec token, not a CSS value → rename to `scale-down`.
const mapFit = (fit?: string): string => {
  if (fit === 'scaleDown') return 'scale-down';
  return fit || 'fill';
};

const style = computed<CSSProperties>(() => {
  const s: CSSProperties = {
    ...getBaseLeafStyle(),
    ...getWeightStyle(props.props.weight),
    objectFit: mapFit(props.props.fit) as CSSProperties['objectFit'],
    display: 'block',
    borderRadius: 'var(--a2ui-image-border-radius, 0)',
  };
  const variant = props.props.variant;
  if (variant === 'icon') {
    s.width = 'var(--a2ui-image-icon-size, 24px)';
    s.height = 'var(--a2ui-image-icon-size, 24px)';
  } else if (variant === 'avatar') {
    s.width = 'var(--a2ui-image-avatar-size, 40px)';
    s.height = 'var(--a2ui-image-avatar-size, 40px)';
    s.borderRadius = '50%';
  } else if (variant === 'smallFeature') {
    s.maxWidth = 'var(--a2ui-image-small-feature-size, 100px)';
  } else if (variant === 'largeFeature') {
    s.maxHeight = 'var(--a2ui-image-large-feature-size, 400px)';
  } else if (variant === 'header') {
    s.height = 'var(--a2ui-image-header-size, 200px)';
    s.objectFit = 'cover';
  }
  return s;
});

const altText = computed(() => props.props.description || '');
</script>

<template>
  <img :src="props.props.url" :alt="altText" :style="style" />
</template>

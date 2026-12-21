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
  Icon (← React `Icon.tsx`).

  Renders a Material Symbols icon. `name` is either a spec icon name (string,
  converted to the Material symbol font name — camelCase → snake_case, with a
  small override table) or an `{svgPath}` object rendered as inline `<svg>`.
  Styling is inline `:style`; the font-family / glyph name live in the element
  itself, not in the stylesheet.
-->
<!--
  Icon is a multi-root (fragment) SFC: an inline <svg> for a `{svgPath}` name,
  or a <span> with a Material Symbols font glyph otherwise. Vue 3.5 cannot
  auto-inherit the a11y bridge attrs (data-a2ui-id + aria-*) onto a fragment,
  so opt out of auto fallthrough and bind $attrs to each real root.
-->
<script lang="ts">
import type {DefineComponent} from 'vue';
// Explicit annotation: without it the inferred merged component type references
// zod internals (via the catalog APIs' ResolvedProps) and vue-tsc cannot emit a
// portable .d.ts (TS2742 under pnpm). Props typing comes from <script setup>'s
// defineProps and is unaffected.
export default {inheritAttrs: false} as DefineComponent;
</script>
<script setup lang="ts">
import {computed} from 'vue';
import type {CSSProperties} from 'vue';
import type {IconApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {getBaseLeafStyle} from '../utils';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof IconApi>>>();

useBasicCatalogStyles();

// Spec icon name → Material symbol font name (← React ICON_NAME_OVERRIDES).
const ICON_NAME_OVERRIDES: Record<string, string> = {
  play: 'play_arrow',
  rewind: 'fast_rewind',
  favoriteOff: 'favorite_border',
  starOff: 'star_border',
};

// camelCase → snake_case for the Material Symbols font
// (e.g. "shoppingCart" -> "shopping_cart", "skipPrevious" -> "skip_previous").
const toMaterialSymbol = (str: string): string =>
  ICON_NAME_OVERRIDES[str] ?? str.replace(/[A-Z]/g, letter => '_' + letter.toLowerCase());

const isPath = computed(() => {
  const n = props.props.name;
  return typeof n === 'object' && n !== null && 'svgPath' in n;
});

const svgPath = computed(() => {
  const n = props.props.name;
  return isPath.value ? (n as {svgPath: string}).svgPath : '';
});

const baseStyle = computed<CSSProperties>(() => ({
  ...getBaseLeafStyle(),
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 'var(--a2ui-icon-size, var(--a2ui-font-size-xl, 24px))',
  color: 'var(--a2ui-icon-color, inherit)',
  lineHeight: 1,
}));

const iconName = computed(() => {
  const n = props.props.name;
  return typeof n === 'string' ? toMaterialSymbol(n) : '';
});

const svgStyle = computed<CSSProperties>(() => ({
  ...baseStyle.value,
  fill: 'currentColor',
  width: 'var(--a2ui-icon-size, 24px)',
  height: 'var(--a2ui-icon-size, 24px)',
}));

const fontStyle = computed<CSSProperties>(() => ({
  ...baseStyle.value,
  fontFamily: 'var(--a2ui-icon-font-family, "Material Symbols Outlined", sans-serif)',
  fontVariationSettings: 'var(--a2ui-icon-font-variation-settings, "FILL" 1)',
  fontWeight: 'normal',
  fontStyle: 'normal',
  letterSpacing: 'normal',
  textTransform: 'none',
}));
</script>

<template>
  <svg
    v-if="isPath"
    v-bind="$attrs"
    class="a2ui-icon svg"
    viewBox="0 0 24 24"
    :style="svgStyle"
  >
    <path :d="svgPath" />
  </svg>
  <span v-else v-bind="$attrs" class="material-symbols-outlined" :style="fontStyle">{{ iconName }}</span>
</template>

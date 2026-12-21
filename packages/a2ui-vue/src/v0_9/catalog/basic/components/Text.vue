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
  Text (← React `Text.tsx`).

  Renders a `text` value, using the Markdown pipeline for the `body`/unknown
  variants and native HTML elements for `h1`–`h5`/`caption`. `variant` is the
  v0.9 name (not the deprecated `usageHint`).

  CSS: the React `.module.css` rules are consolidated into the single
  runtime-injected basic-catalog stylesheet
  (`styles/basicCatalogStyles.ts`, applied by `useBasicCatalogStyles`) —
  Rolldown cannot bundle SFC `<style>` blocks, so styles ship as one
  adopted style sheet instead of per-component scoped blocks.
-->
<!--
  Text is a multi-root (fragment) SFC: caption renders <span>, h1-h5 a <div>,
  and the markdown/plain paths a <div>. Vue 3.5 cannot auto-inherit extraneous
  attrs onto a fragment, so the a11y bridge attrs (data-a2ui-id + aria-*, spread
  in from the node layer via adapter.renderSfc) would be dropped with a warn.
  Instead we opt out of auto fallthrough and bind $attrs explicitly to each
  real root element. $attrs is exactly that bridge here: props/buildChild/context
  are declared props and are excluded from $attrs.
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
import type {TextApi} from '@a2ui/web_core/v0_9/basic_catalog';
import type {ResolvedProps, VueA2uiComponentProps} from '../../../types';
import {getBaseLeafStyle, getWeightStyle} from '../utils';
import {useMarkdown} from '../composables/useMarkdown';
import {useBasicCatalogStyles} from '../composables/useBasicCatalogStyles';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof TextApi>>>();

useBasicCatalogStyles();

// Variants rendered with declarative HTML instead of the Markdown pipeline.
const NON_MARKDOWN_VARIANTS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'caption']);

const text = computed(() => {
  const t = props.props.text;
  return typeof t === 'string' ? t : String(t ?? '');
});

const variant = computed(() => props.props.variant);
const weight = computed(() => props.props.weight);

const isNonMarkdown = computed(() => Boolean(variant.value) && NON_MARKDOWN_VARIANTS.has(variant.value!));
const isCaption = computed(() => variant.value === 'caption');

// Native heading tag for non-markdown variants.
const headingTag = computed(() =>
  isCaption.value ? 'em' : ((variant.value ?? 'body') as 'h1' | 'h2' | 'h3' | 'h4' | 'h5'),
);

const renderedHtml = useMarkdown(text);
const hasMarkdownRenderer = computed(() => renderedHtml.value !== null);

const classFor = (base: string) => {
  const variantClass = isNonMarkdown.value
    ? isCaption.value
      ? 'a2ui-text--caption'
      : `a2ui-text--${variant.value}`
    : `a2ui-text--${variant.value || 'body'}`;
  return `${base} ${variantClass}`;
};

const style = computed(() => ({
  ...getBaseLeafStyle(),
  ...getWeightStyle(weight.value),
}));

// For non-markdown variants the wrapper is a div (or span for caption); for
// markdown variants it's a div that carries the rendered HTML or plain text.
const markdownClass = computed(() =>
  `${classFor('a2ui-text')}${hasMarkdownRenderer.value ? '' : ' no-markdown-renderer'}`,
);
const captionClass = computed(() => classFor('a2ui-text'));
</script>

<template>
  <template v-if="isNonMarkdown">
    <span v-if="isCaption" v-bind="$attrs" :class="captionClass" :style="style">
      <component :is="headingTag">{{ text }}</component>
    </span>
    <div v-else v-bind="$attrs" :class="captionClass" :style="style">
      <component :is="headingTag">{{ text }}</component>
    </div>
  </template>
  <div v-else-if="hasMarkdownRenderer" v-bind="$attrs" :class="markdownClass" :style="style" v-html="renderedHtml"></div>
  <div v-else v-bind="$attrs" :class="markdownClass" :style="style">{{ text }}</div>
</template>

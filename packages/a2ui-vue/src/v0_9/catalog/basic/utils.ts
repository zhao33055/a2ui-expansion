/*
 * Copyright 2024 Google LLC
 * Copyright 2026 JasonZhao <heqizhao@aliyun.com>
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 * 
 *      https://www.apache.org/licenses/LICENSE-2.0
 * 
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * This file is adapted from @a2ui/react (A2UI, https://github.com/a2ui-project/a2ui) and modified by JasonZhao <heqizhao@aliyun.com>.
 */

/**
 * Shared layout/style helpers for the basic catalog (← React `utils.ts`).
 *
 * Pure functions only (the `useBasicCatalogStyles` side-effect hook is a
 * separate composable so the layout math stays testable).
 */

import type {CSSProperties} from 'vue';

export const mapJustify = (j?: string): string => {
  switch (j) {
    case 'center':
      return 'center';
    case 'end':
      return 'flex-end';
    case 'spaceAround':
      return 'space-around';
    case 'spaceBetween':
      return 'space-between';
    case 'spaceEvenly':
      return 'space-evenly';
    case 'start':
      return 'flex-start';
    case 'stretch':
      return 'stretch';
    default:
      return 'flex-start';
  }
};

export const mapAlign = (a?: string): string => {
  switch (a) {
    case 'start':
      return 'flex-start';
    case 'center':
      return 'center';
    case 'end':
      return 'flex-end';
    case 'stretch':
      return 'stretch';
    default:
      return 'stretch';
  }
};

export const getBaseLeafStyle = (): CSSProperties => ({
  boxSizing: 'border-box',
});

export const getBaseContainerStyle = (): CSSProperties => ({
  boxSizing: 'border-box',
});

// `min-width: 0` / `min-height: 0` let weighted children shrink below their
// intrinsic content size. Without them, a component with large content would
// force the container to overflow.
export const getWeightStyle = (weight?: number): CSSProperties => {
  if (typeof weight !== 'number') return {};
  return {flex: `${weight}`, minWidth: 0, minHeight: 0};
};

// A stable, per-rendered-instance unique id (Vue analogue of React `useId()`),
// used to pair a label's `htmlFor` with its input's `id` — and, for ChoicePicker,
// to name radio groups uniquely per instance so two surfaces with the same
// component id don't merge into one radio group (radio `name` is document-scoped).
let uniqueIdSeq = 0;
export const nextUniqueId = (prefix: string): string => `${prefix}-${++uniqueIdSeq}`;

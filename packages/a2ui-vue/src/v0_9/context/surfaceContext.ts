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
 * Surface provide/inject (← React `NodeSurfaceContext` in node-view.tsx).
 *
 * `A2uiSurface` provides the `SurfaceModel`; every node view and component
 * view retrieves it here. Kept as a plain `InjectionKey` so it carries a
 * precise type without a runtime dependency.
 */

import {inject} from 'vue';
import type {InjectionKey} from 'vue';
import type {SurfaceModel} from '@a2ui/web_core/v0_9';
import type {VueComponentImplementation} from '../adapter';

export const SURFACE_KEY: InjectionKey<SurfaceModel<VueComponentImplementation>> = Symbol(
  'a2uiSurface',
);

/**
 * Retrieves the enclosing surface. Throws with the same message as the React
 * renderer when a view is mounted outside `A2uiSurface` (node-view.tsx:306).
 */
export function useA2uiSurface(): SurfaceModel<VueComponentImplementation> {
  const surface = inject(SURFACE_KEY, null);
  if (!surface) {
    throw new Error('A2UI component views render only inside A2uiSurface.');
  }
  return surface;
}

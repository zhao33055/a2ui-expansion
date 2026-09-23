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
 * Framework-agnostic prop types for A2UI v0.9 component views.
 *
 * The `ResolveA2uiProps` family mirrors the types the `GenericBinder` publishes
 * (see `renderers/web_core/src/v0_9/rendering/generic-binder.ts` in the A2UI
 * reference repo). Those types are NOT re-exported by the published
 * `@a2ui/web_core` 0.10.7 barrel, so we replicate them here to keep component
 * props type-safe without `any`.
 *
 * Translation note: the React renderer gets these from
 * `@a2ui/web_core/v0_9`; the Vue renderer defines them locally because the npm
 * package only ships the resolver/runtime, not the prop-resolution type layer.
 */

import type {
  Action,
  ChildList,
  ComponentApi,
  DataBinding,
  FunctionCall,
  InferredComponentApiSchemaType,
} from '@a2ui/web_core/v0_9';
import type {ComponentContext} from '@a2ui/web_core/v0_9';
import type {VNodeChild} from 'vue';

/** A resolved reference to a child component, carrying its data scope. */
export interface ResolvedChildRef {
  id: string;
  basePath: string;
}

/**
 * Build a child node by id (the shape an SFC view receives to render children).
 * Returns a VNode child: `h()` accepts VNodes, strings, and null/undefined.
 */
export type SfcBuildChild = (id: string, basePath?: string) => VNodeChild;

/** Dynamic value shapes that resolve to primitives at render time. */
type DynamicTypes = DataBinding | FunctionCall;
type IsDynamic<T> = DataBinding extends NonNullable<T> ? true : false;

/**
 * Maps a raw Zod-inferred prop to its resolved runtime equivalent:
 * `Action` → callable, `ChildList` → resolved child refs, dynamic values →
 * the primitive they bind to.
 */
export type ResolveA2uiProp<T> = [NonNullable<T>] extends [Action]
  ? (() => void) | Extract<T, undefined>
  : [NonNullable<T>] extends [ChildList]
    ? (string | ResolvedChildRef)[] | Extract<T, undefined>
    : Exclude<T, DynamicTypes> extends never
      ? unknown
      : Exclude<T, DynamicTypes>;

/** Generates `set<PascalCase>(value)` two-way setters for dynamic props. */
export type GenerateSetters<T> = {
  [K in keyof T as IsDynamic<T[K]> extends true ? `set${Capitalize<string & K>}` : never]-?: (
    value: Exclude<NonNullable<T[K]>, DynamicTypes>,
  ) => void;
};

/** The final, fully-resolved prop bag a component view is written against. */
export type ResolveA2uiProps<T> = (T extends object
  ? {
      [K in keyof T]: ResolveA2uiProp<T[K]>;
    }
  : T) &
  GenerateSetters<T> & {
    isValid?: boolean;
    validationErrors?: string[];
  };

/** Convenience alias: the resolved props for a given component `Api`. */
export type ResolvedProps<Api extends ComponentApi> =
  ResolveA2uiProps<InferredComponentApiSchemaType<Api>>;

/**
 * What every A2UI component view receives from the node surface. Mirrors the
 * React renderer's `ReactA2uiComponentProps` (adapter.tsx).
 */
export interface VueA2uiComponentProps<T> {
  /** The resolved, ready-to-use props for this component. */
  props: T;
  /** Renders a child node by id. */
  buildChild: SfcBuildChild;
  /** The web_core context for this component instance. */
  context: ComponentContext;
}

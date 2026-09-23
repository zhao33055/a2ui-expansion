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
 * Node-view layer for A2UI v0.9 (← React `node-view.tsx`).
 *
 * Bridges web_core's `Signal<T>` prop stream into Vue reactivity, and converts
 * node-resolved props to the shapes component views are written against.
 *
 * The two id namespaces `buildChild` uses (`byToken` = instanceId, `byId` =
 * raw component id) and the `toViewProps` conversion are copied verbatim from
 * the React renderer so behavior stays aligned.
 *
 * Reactivity bridge: web_core signals use their OWN tracking (not Vue's), so
 * `useSignalValue` runs a web_core `effect` that reads the signal and writes
 * into a Vue `shallowRef`. The `effect` is disposed with the component scope
 * (auto on unmount), so there is no manual unsubscribe bookkeeping here.
 */

import {computed, onScopeDispose, shallowRef} from 'vue';
import type {ShallowRef} from 'vue';
import {
  type ComponentContext,
  ComponentContext as ComponentContextCtor,
  type ComponentNode,
  isComponentNode,
  type NodeProps,
  ResolvedBinding,
  isWritable,
  effect,
  getValue,
  peekValue,
  type Signal,
} from '@a2ui/web_core/v0_9';
import type {VueComponentImplementation} from './adapter';
import {useA2uiSurface} from './context/surfaceContext';

/** A child reference that could not be resolved to a node (renderer-side note). */
export interface UnresolvedChild {
  __unresolved: true;
  id: string;
  requestedPath: string;
  detail: string;
}

/** A node-surface buildChild resolves a child (node or raw id) to a VNode. */
export type NodeBuildChild = (
  child: ComponentNode<VueComponentImplementation> | string,
  basePath?: string,
) => unknown;

/**
 * Bridges a web_core `Signal` to a Vue `ShallowRef`. Reads are tracked through
 * web_core's own `effect`; the ref updates whenever the signal emits a new
 * value (identity-compared). Disposed with the enclosing component scope.
 */
export function useSignalValue<T>(signal: Signal<T>): ShallowRef<T> {
  const value = shallowRef<T>(peekValue(signal));
  const stop = effect(() => {
    const next = getValue(signal);
    if (!Object.is(next, value.value)) {
      value.value = next;
    }
  });
  onScopeDispose(stop);
  return value;
}

/** Child nodes of one view, keyed by id, then by the child's data path. */
type ChildMap = Map<string, Map<string, ComponentNode<VueComponentImplementation>>>;

interface ChildIndex {
  byToken: ChildMap;
  byId: ChildMap;
}

function newChildIndex(): ChildIndex {
  return {byToken: new Map(), byId: new Map()};
}

function setChild(
  map: ChildMap,
  id: string,
  child: ComponentNode<VueComponentImplementation>,
  firstWins: boolean,
): void {
  let byPath = map.get(id);
  if (!byPath) {
    byPath = new Map();
    map.set(id, byPath);
  }
  if (!firstWins || !byPath.has(child.dataPath)) {
    byPath.set(child.dataPath, child);
  }
}

function registerChild(
  index: ChildIndex,
  child: ComponentNode<VueComponentImplementation>,
): string {
  setChild(index.byToken, child.instanceId, child, false);
  setChild(index.byId, child.componentId, child, true);
  return child.instanceId;
}

function toViewValue(parent: ComponentNode, value: unknown, index: ChildIndex): unknown {
  if (isComponentNode(value)) {
    const token = registerChild(index, value as ComponentNode<VueComponentImplementation>);
    if (value.dataPath !== parent.dataPath) {
      return {id: token, basePath: value.dataPath};
    }
    return token;
  }
  if (value instanceof ResolvedBinding) {
    return toViewValue(parent, value.value, index);
  }
  if (Array.isArray(value)) {
    return value.map(item => toViewValue(parent, item, index));
  }
  if (isPlainObject(value)) {
    return toViewProps(parent, value, index);
  }
  return value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function toViewProps(
  parent: ComponentNode,
  props: Record<string, unknown>,
  index: ChildIndex,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, inner] of Object.entries(props)) {
    if (inner instanceof ResolvedBinding) {
      result[key] = toViewValue(parent, inner.value, index);
      result[`set${key.charAt(0).toUpperCase()}${key.slice(1)}`] = isWritable(inner)
        ? inner.set
        : () => {};
    } else {
      result[key] = toViewValue(parent, inner, index);
    }
  }
  return result;
}

export interface NodeViewHandle {
  /** The converted props for the current node props snapshot. */
  viewProps: {value: NodeProps};
  /** The component context, or undefined if the model is not (yet) ready. */
  context: {value: ComponentContext | undefined};
  /** `buildChild` for views that hand back view tokens (instanceIds). */
  viewBuildChild: {value: (id: string, basePath?: string) => unknown};
  /** `buildChild` for render/binderless impls that read raw component ids. */
  rawBuildChild: {value: (id: string, basePath?: string) => unknown};
}

/** The shape the node surface reads from resolved props for the ARIA bridge. */
type AccessibilityProp = {
  label?: unknown;
  description?: unknown;
  live?: unknown;
  hidden?: unknown;
};

/** Unwraps a view-layer value that may still be a web_core `ResolvedBinding`. */
function unwrapBinding(value: unknown): unknown {
  return value instanceof ResolvedBinding ? unwrapBinding(value.value) : value;
}

/** Narrows a delivered accessibility value to the string an ARIA attribute takes. */
function toAriaText(value: unknown): string | undefined {
  const unwrapped = unwrapBinding(value);
  return typeof unwrapped === 'string' && unwrapped !== '' ? unwrapped : undefined;
}

/**
 * Maps a node's RESOLVED props to the root-level attrs every rendered
 * component gets (the accessibility bridge, v1.0 `AccessibilityAttributes`):
 *
 *   data-a2ui-id  — the payload's component id, the stable per-component
 *                   locator (part of the renderer's DOM contract)
 *   label         → `aria-label`
 *   description   → `aria-description` (the accessible-description attribute;
 *                   axe-core 4.10+ recognizes it, so `aria-valid-attr-value`
 *                   passes; kept separate from the label per the spec)
 *   live          → `aria-live` (off | polite | assertive)
 *   hidden: true  → `aria-hidden="true"` (omitted when absent/false)
 *
 * The function is pure over the resolved props: it only READS what web_core
 * already delivered and WRITES aria-* attributes — it validates, defaults, and
 * transforms no data-model values. `title` is deliberately NOT mapped; a
 * button's accessible name comes from its native text content, which is what
 * the conformance suite's `button-name` rule asserts. Absent/falsy values are
 * dropped (the returned record carries no `undefined` entries), so a
 * component without an `accessibility` prop yields `{data-a2ui-id}` only.
 */
export function nodeRootAttrs(
  componentId: string,
  viewProps: NodeProps,
): Record<string, string> {
  const attrs: Record<string, string> = {'data-a2ui-id': componentId};

  const accessibility = unwrapBinding(viewProps.accessibility) as AccessibilityProp | undefined;
  if (!accessibility || typeof accessibility !== 'object') {
    return attrs;
  }

  const label = toAriaText(accessibility.label);
  const description = toAriaText(accessibility.description);
  const live =
    accessibility.live === 'off' || accessibility.live === 'polite' || accessibility.live === 'assertive'
      ? accessibility.live
      : undefined;
  const hidden = unwrapBinding(accessibility.hidden) === true;

  if (label !== undefined) {
    attrs['aria-label'] = label;
  }
  if (description !== undefined) {
    attrs['aria-description'] = description;
  }
  if (live !== undefined) {
    attrs['aria-live'] = live;
  }
  if (hidden) {
    attrs['aria-hidden'] = 'true';
  }
  return attrs;
}

/**
 * Subscribes to a node's props and adapts them to the shape component views
 * implement. The returned build-child functions are `computed`-returned: they
 * keep a stable reference as long as the node's child index is unchanged, which
 * is what lets an unchanged parent keep its child views from re-rendering when
 * only a descendant's data changes (the "re-render only the affected
 * component" guarantee the React node-surface test asserts).
 */
export function useNodeView(
  node: ComponentNode<VueComponentImplementation>,
  buildChild: NodeBuildChild,
): NodeViewHandle {
  const surface = useA2uiSurface();
  const resolved = useSignalValue(node.props);

  const conv = computed(() => {
    const index = newChildIndex();
    return {
      viewProps: toViewProps(node, resolved.value as Record<string, unknown>, index) as NodeProps,
      childIndex: index,
    };
  });

  // The component can be removed between the resolver's update and this render
  // committing; ComponentContext's constructor throws on a missing model, so
  // treat that window as not-ready (the view renders a LoadingPlaceholder).
  const context = computed(
    () =>
      surface.componentsModel.get(node.componentId)
        ? new ComponentContextCtor(surface, node.componentId, node.dataPath)
        : undefined,
  );

  const makeResolver = (index: ChildIndex, byToken: boolean) => {
    const map = byToken ? index.byToken : index.byId;
    return (id: string, basePath?: string): unknown => {
      const requested = basePath ?? node.dataPath;
      const byPath = map.get(id);
      const childNode = byPath?.get(requested);
      if (childNode) {
        return buildChild(childNode, basePath);
      }
      const elsewhere = byPath ? [...byPath.keys()] : [];
      if (elsewhere.length > 0) {
        const unresolved: UnresolvedChild = {
          __unresolved: true,
          id,
          requestedPath: requested,
          detail:
            `instances exist at ${elsewhere.join(', ')}. Instances are created only at ` +
            `the data paths the payload implies; buildChild selects among them.`,
        };
        return unresolved;
      }
      return buildChild(id, basePath);
    };
  };

  const viewBuildChild = computed(() => makeResolver(conv.value.childIndex, true));
  const rawBuildChild = computed(() => makeResolver(conv.value.childIndex, false));

  const viewProps = computed(() => conv.value.viewProps);

  return {viewProps, context, viewBuildChild, rawBuildChild};
}

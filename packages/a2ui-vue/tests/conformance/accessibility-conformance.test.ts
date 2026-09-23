/**
 * Conformance runner: `core/accessibility.yaml` (4 cases) — Phase 4 Layer L2.
 *
 * These cases are the one conformance domain that lives on the RENDERER side:
 * they carry a declarative `surface` tree (not a v0.9 message list) under
 * `catalog.version: "1.0"` (the AccessibilityAttributes superset) and assert
 * two things a language renderer must actually produce in its DOM:
 *
 *   - `accessibility_tree` — the per-component ARIA that the node surface
 *     emits. Derived here from the rendered DOM via the `data-a2ui-id` locator
 *     (the renderer's per-component id contract, see `nodeRootAttrs` in
 *     `src/v0_9/node-view.ts`). For `label`, an explicit `aria-label` wins;
 *     otherwise the accessible name is inferred from the element's visible
 *     text content — the "implicit label inference" the final case checks.
 *   - `axe_core` — the named axe-core rules that must have no violations.
 *
 * The conformance corpus is v1.0-shape, but the transport is v0.9: the runner
 * lowers each declarative `surface` into a `createSurface` + `updateComponents`
 * message pair and drives the real `MessageProcessor` → `<A2uiSurface>` seam.
 * The surface uses in-test harness components (registered in a dedicated
 * `Catalog`) because the stock basic catalog's `accessibility` prop only
 * carries `label`/`description`, whereas these cases exercise the full
 * v1.0 set (`live`, `hidden`). The harness SFCs are presentational only — all
 * protocol/state work is web_core's; the SFCs exist solely so the node surface
 * has something to render.
 */
import {describe, it, expect} from 'vitest';
import {defineComponent, h, nextTick} from 'vue';
import type {VNodeArrayChildren} from 'vue';
import {mount, type VueWrapper} from '@vue/test-utils';
import axe from 'axe-core';
import {z} from 'zod';
import {
  Catalog,
  CommonSchemas,
  MessageProcessor,
  type A2uiMessage,
  type ComponentApi,
  type SurfaceModel,
} from '@a2ui/web_core/v0_9';
import {
  A2uiSurface,
  createComponentImplementation,
  type SfcBuildChild,
  type VueComponentImplementation,
} from '../../src/v0_9/index';
import {loadSuite} from './harness';

// ── Case shape (conformance_schema.json AccessibilityTest) ───────────────────

interface SurfaceComponentSpec {
  component: string;
  title?: string;
  text?: string;
  name?: string;
  accessibility?: Record<string, unknown>;
  [key: string]: unknown;
}

interface SurfaceSpec {
  id: string;
  component: string;
  children?: string[];
  child?: string;
  accessibility?: Record<string, unknown>;
  components?: Record<string, SurfaceComponentSpec>;
}

interface AccessibilityAssertion {
  axe_core?: string[];
  accessibility_tree?: Record<string, Record<string, unknown>>;
}

interface AccessibilityCase {
  name: string;
  description?: string;
  catalog: {version: string};
  action: 'accessibility_check';
  surface: SurfaceSpec;
  assertions: AccessibilityAssertion;
}

// ── v1.0 AccessibilityAttributes superset (test-local) ───────────────────────
//
// web_core's `CommonSchemas.AccessibilityAttributes` only carries
// `label` + `description`; the v1.0 corpus also drives `live` and `hidden`, so
// the in-test catalog declares the full set. Values are plain strings/booleans
// in the corpus (never `{path}` bindings), so `z.string()` / `z.boolean()` are
// sufficient.
const AccessibilityV10 = z.object({
  label: z.string().optional(),
  description: z.string().optional(),
  live: z.enum(['off', 'polite', 'assertive']).optional(),
  hidden: z.boolean().optional(),
});

// ── Harness components (presentational only) ─────────────────────────────────
//
// Minimal render functions so the node surface has a DOM to inspect. Each root
// element receives the `nodeRootAttrs` accessibility bridge via Vue attrs
// fallthrough (`data-a2ui-id` + mapped ARIA). They deliberately render no
// focusable, non-text content so `aria-hidden-focus` reflects the real tree.

type HarnessProps = {
  props: Record<string, unknown>;
  buildChild: SfcBuildChild;
  context: unknown;
};

type ChildRef = string | {id: string; basePath?: string};

function renderChildren(
  buildChild: SfcBuildChild,
  childList: unknown,
): VNodeArrayChildren {
  if (!childList) return [];
  const arr: ChildRef[] = Array.isArray(childList) ? childList : [childList];
  return arr.map(ref =>
    typeof ref === 'string' ? buildChild(ref) : buildChild(ref.id, ref.basePath),
  ) as VNodeArrayChildren;
}

function harnessSfc(rootTag: string, cls: string, render: (p: HarnessProps) => VNodeArrayChildren) {
  return defineComponent({
    name: `Harness${cls}`,
    props: {
      props: {type: Object, required: true},
      buildChild: {type: Function, required: true},
      context: {type: Object, required: true},
    },
    setup(props) {
      const p = props as unknown as HarnessProps;
      return () => h(rootTag, {class: cls}, render(p));
    },
  });
}

const ColumnSFC = harnessSfc('div', 'harness-column', p => renderChildren(p.buildChild, p.props['children']));
const ContainerSFC = harnessSfc('div', 'harness-container', p =>
  p.props['child'] ? [p.buildChild(p.props['child'] as string)] : [],
);
const ButtonSFC = harnessSfc('button', 'harness-button', p => [String(p.props['title'] ?? '')]);
const TextSFC = harnessSfc('span', 'harness-text', p => [String(p.props['text'] ?? '')]);
const IconSFC = harnessSfc('span', 'harness-icon', p => [String(p.props['name'] ?? '')]);

// In-test catalog APIs. `accessibility` is the full v1.0 superset on every
// component so `live`/`hidden` survive web_core's prop resolution and reach the
// node surface's ARIA bridge.
const ColumnApi = {
  name: 'Column',
  schema: z.object({
    children: CommonSchemas.ChildList.optional(),
    accessibility: AccessibilityV10.optional(),
  }),
} satisfies ComponentApi;
const ContainerApi = {
  name: 'Container',
  schema: z.object({
    child: CommonSchemas.ComponentId.optional(),
    accessibility: AccessibilityV10.optional(),
  }),
} satisfies ComponentApi;
const ButtonApi = {
  name: 'Button',
  schema: z.object({
    title: z.string().optional(),
    accessibility: AccessibilityV10.optional(),
  }),
} satisfies ComponentApi;
const TextApi = {
  name: 'Text',
  schema: z.object({
    text: CommonSchemas.DynamicString.optional(),
    accessibility: AccessibilityV10.optional(),
  }),
} satisfies ComponentApi;
const IconApi = {
  name: 'Icon',
  schema: z.object({
    name: z.string().optional(),
    accessibility: AccessibilityV10.optional(),
  }),
} satisfies ComponentApi;

const HARNESS_ID = 'a11y-harness';

function buildProcessor(): MessageProcessor<VueComponentImplementation> {
  const components: VueComponentImplementation[] = [
    createComponentImplementation(ColumnApi, ColumnSFC),
    createComponentImplementation(ContainerApi, ContainerSFC),
    createComponentImplementation(ButtonApi, ButtonSFC),
    createComponentImplementation(TextApi, TextSFC),
    createComponentImplementation(IconApi, IconSFC),
  ];
  const catalog = new Catalog(HARNESS_ID, components);
  return new MessageProcessor([catalog]);
}

// ── Lower a declarative `surface` into v0.9 messages ─────────────────────────

/**
 * Flattens the conformance `surface` spec (root at `surface.id` plus the
 * `surface.components` map) into an ordered component list: the root first,
 * then the named components. The root inherits its visible props (`children` /
 * `child`) and any top-level `accessibility` from the spec.
 */
function surfaceToComponents(surface: SurfaceSpec): Record<string, unknown>[] {
  const root: Record<string, unknown> = {id: surface.id, component: surface.component};
  if (surface.children) root['children'] = surface.children;
  if (surface.child) root['child'] = surface.child;
  if (surface.accessibility) root['accessibility'] = surface.accessibility;

  const rest = Object.entries(surface.components ?? {}).map(([id, spec]) => {
    const {component, ...props} = spec;
    return {id, component, ...props};
  });
  return [root, ...rest];
}

function surfaceToMessages(surface: SurfaceSpec): A2uiMessage[] {
  const id = surface.id;
  return [
    {version: 'v0.9', createSurface: {surfaceId: id, catalogId: HARNESS_ID}} as A2uiMessage,
    {
      version: 'v0.9',
      updateComponents: {surfaceId: id, root: id, components: surfaceToComponents(surface)},
    } as A2uiMessage,
  ];
}

// ── accessibility_tree derivation (from the rendered DOM) ────────────────────

interface TreeNode {
  label?: string;
  description?: string;
  live?: string;
  hidden: boolean;
}

/**
 * Reads the per-component ARIA the node surface emitted, keyed by the
 * `data-a2ui-id` locator. `label` prefers an explicit `aria-label`, falling
 * back to the element's visible text (the accessible-name inference the
 * implicit-label case asserts); `description`/`live` map 1:1 to their ARIA
 * attributes; `hidden` is the presence of `aria-hidden="true"`.
 */
function deriveAccessibilityTree(root: Element): Record<string, TreeNode> {
  const tree: Record<string, TreeNode> = {};
  for (const el of root.querySelectorAll('[data-a2ui-id]')) {
    const id = el.getAttribute('data-a2ui-id');
    if (id === null) continue;
    const label =
      el.getAttribute('aria-label') ?? (el.textContent ?? '').trim() ?? undefined;
    tree[id] = {
      label,
      description: el.getAttribute('aria-description') ?? undefined,
      live: el.getAttribute('aria-live') ?? undefined,
      hidden: el.getAttribute('aria-hidden') === 'true',
    };
  }
  return tree;
}

// ── Runner ───────────────────────────────────────────────────────────────────

type Surface = SurfaceModel<VueComponentImplementation>;

async function settle(): Promise<void> {
  await nextTick();
  await new Promise(resolve => setTimeout(resolve, 0));
  await nextTick();
}

/**
 * Mounts the surface into a body-attached host (axe-core needs a connected
 * element), returns the wrapper + host, and a teardown that unmounts and
 * removes the host.
 */
async function mountSurface(surface: Surface): Promise<{view: VueWrapper; host: Element; teardown: () => void}> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const view = mount(A2uiSurface, {props: {surface: surface as never}, attachTo: host});
  await settle();
  return {
    view,
    host,
    teardown: () => {
      view.unmount();
      host.remove();
    },
  };
}

/**
 * Runs the named axe-core rules over `host`. Fails on any violation for a
 * requested rule; rules axe cannot determine under jsdom (returned in
 * `incomplete`) are reported as documented skips rather than failures.
 */
async function runAxe(host: Element, rules: string[]): Promise<string[]> {
  const result = await axe.run(host, {
    runOnly: {type: 'rule', values: rules},
    resultTypes: ['violations', 'incomplete'],
  });
  const violations = result.violations.filter(v => rules.includes(v.id));
  expect(
    violations,
    `axe-core violations: ${JSON.stringify(
      violations.map(v => ({rule: v.id, nodes: v.nodes.length, impact: v.impact})),
    )}`,
  ).toEqual([]);
  return result.incomplete.filter(i => rules.includes(i.id)).map(i => i.id);
}

async function runCase(testCase: AccessibilityCase): Promise<void> {
  const processor = buildProcessor();
  processor.processMessages(surfaceToMessages(testCase.surface));
  const surface = processor.model.getSurface(testCase.surface.id)!;
  const {host, teardown} = await mountSurface(surface);
  try {
    const tree = deriveAccessibilityTree(host);

    for (const [id, expected] of Object.entries(testCase.assertions.accessibility_tree ?? {})) {
      const node = tree[id];
      expect(node, `${testCase.name}: component '${id}' not found in the rendered tree`).toBeDefined();
      const nodeView = node as unknown as Record<string, unknown>;
      for (const [field, want] of Object.entries(expected)) {
        expect(
          nodeView[field],
          `${testCase.name}: ${id}.${field} expected ${JSON.stringify(want)}, got ${JSON.stringify(nodeView[field])}`,
        ).toBe(want);
      }
    }

    if (testCase.assertions.axe_core) {
      const skipped = await runAxe(host, testCase.assertions.axe_core);
      // jsdom cannot run some axe rules (they need a real layout engine); those
      // are reported, not failed. The tree assertions above are the
      // deterministic part and always run.
      if (skipped.length > 0) {
        console.warn(
          `[conformance] ${testCase.name}: axe-core rules not determinable under jsdom (skipped): ${skipped.join(', ')}`,
        );
      }
    }
  } finally {
    teardown();
    processor.model.dispose();
  }
}

// Loaded eagerly at import time so a missing conformance root fails loudly.
const cases = loadSuite<AccessibilityCase>('accessibility');

describe('conformance core/accessibility.yaml', () => {
  it('suite is not empty', () => {
    expect(cases.length).toBeGreaterThan(0);
  });

  for (const testCase of cases) {
    it(testCase.name, async () => {
      await runCase(testCase);
    });
  }
});

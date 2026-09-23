/**
 * Vue port of the React renderer's `renderA2uiComponent` test helper
 * (`renderers/react/tests/utils.tsx`).
 *
 * Renders one component through `A2uiSurface` the way an application does. The
 * component under test is the surface's root. Any child it references that the
 * test did not define renders as a stub carrying `data-testid="child-<id>"`, so
 * a test can assert which children the component asked for.
 *
 * Uses a real `MessageProcessor`-independent surface (built with `SurfaceModel`
 * + `ComponentModel`) exactly as the React helper does — no protocol-layer code
 * is re-implemented here; we only assemble the same web_core model objects the
 * React tests use.
 */

import {h, defineComponent, type Component} from 'vue';
import {mount, type VueWrapper} from '@vue/test-utils';
import {nextTick} from 'vue';
import {
  SurfaceModel,
  ComponentModel,
  Catalog,
  extractRefFields,
} from '@a2ui/web_core/v0_9';
import {BASIC_FUNCTIONS, TextApi} from '@a2ui/web_core/v0_9/basic_catalog';
import A2uiSurface from '../src/v0_9/A2uiSurface.vue';
import {createComponentImplementation, type VueComponentImplementation} from '../src/v0_9/adapter';

/** The resolver builds its tree from the component with this id. */
const ROOT_ID = 'root';
const STUB_TYPE = '__TestChild';

/** Stands in for a child a test referenced but did not define. */
const StubSFC: Component = defineComponent({
  name: 'A2uiTestStubChild',
  setup(_, {attrs}) {
    return () => h('div', {});
  },
});

// The stub schema is an empty shape; reusing `TextApi.schema` (a valid
// `z.ZodTypeAny` from web_core) avoids taking a direct `zod` dependency for a
// test-only object.
const StubChild = createComponentImplementation(
  {name: STUB_TYPE, schema: TextApi.schema},
  StubSFC,
);

// Give the stub a real testid by overriding its view: read the component id
// from the context the node surface supplies.
StubChild.view = defineComponent({
  name: 'A2uiTestStubView',
  props: {
    node: {type: Object, required: true},
    buildChild: {type: Function, required: true},
  },
  setup(props) {
    return () =>
      h('div', {
        'data-testid': `child-${(props.node as {componentId: string}).componentId}`,
      });
  },
});

export interface RenderA2uiOptions {
  initialData?: Record<string, unknown>;
  /** Additional component implementations needed by the children. */
  additionalImpls?: VueComponentImplementation[];
  /** Pre-instantiated ComponentModels for child components. */
  additionalComponents?: ComponentModel[];
  /** Functions to include in the catalog. */
  functions?: unknown[];
}

export interface RenderA2uiResult {
  view: VueWrapper;
  surface: SurfaceModel<VueComponentImplementation>;
  mainModel: ComponentModel;
  /** Trigger a data-model update and wait for Vue to re-render. */
  updateData: (path: string, value: unknown) => Promise<void>;
}

export function renderA2uiComponent(
  impl: VueComponentImplementation,
  initialProperties: Record<string, unknown>,
  options: RenderA2uiOptions = {},
): RenderA2uiResult {
  const {
    initialData = {},
    additionalImpls = [],
    additionalComponents = [],
    functions = BASIC_FUNCTIONS,
  } = options;

  const catalog = new Catalog<VueComponentImplementation>(
    'test-catalog',
    [impl, ...additionalImpls, StubChild],
    functions as never,
  );
  const surface = new SurfaceModel<VueComponentImplementation>('test-surface', catalog);

  surface.dataModel.set('/', initialData);

  const mainModel = new ComponentModel(ROOT_ID, impl.name, initialProperties);
  surface.componentsModel.addComponent(mainModel);

  for (const childModel of additionalComponents) {
    surface.componentsModel.addComponent(childModel);
  }

  for (const id of referencedChildIds(impl.schema, initialProperties)) {
    if (!surface.componentsModel.get(id)) {
      surface.componentsModel.addComponent(new ComponentModel(id, STUB_TYPE, {}));
    }
  }

  const view = mount(A2uiSurface, {props: {surface}});

  return {
    view,
    surface,
    mainModel,
    updateData: async (path: string, value: unknown) => {
      surface.dataModel.set(path, value);
      // Wait for the signal bridge + Vue reactivity to flush.
      await nextTick();
      await new Promise(resolve => setTimeout(resolve, 0));
      await nextTick();
    },
  };
}

/**
 * The child component ids a payload references, found through the same schema
 * classification the resolver uses, so a stub is created for exactly the
 * properties the resolver will try to resolve.
 */
function referencedChildIds(
  schema: Parameters<typeof extractRefFields>[0],
  properties: Record<string, unknown>,
): Set<string> {
  const ids = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value === 'string' && value) {
      ids.add(value);
    }
  };

  for (const [key, ref] of extractRefFields(schema)) {
    const value = properties[key];
    switch (ref.kind) {
      case 'single':
        add(value);
        break;
      case 'list':
        if (Array.isArray(value)) {
          for (const item of value) {
            if (typeof item === 'string') {
              add(item);
            } else if (item && typeof item === 'object' && 'componentId' in item) {
              add((item as {componentId: string}).componentId);
            }
          }
        }
        break;
      case 'nested': {
        // A nested ref field whose value is an array of objects (e.g. Tabs'
        // `tabs: [{title, child}, ...]`): collect the ref sub-key from each
        // entry. Mirrors the React helper's `nested` branch.
        if (Array.isArray(value)) {
          for (const item of value) {
            if (!item || typeof item !== 'object') {
              continue;
            }
            for (const subKey of ref.keys) {
              add((item as Record<string, unknown>)[subKey]);
            }
          }
        }
        break;
      }
    }
  }
  return ids;
}

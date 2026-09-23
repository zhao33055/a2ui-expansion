/**
 * Host-integration: a host-defined component catalog rendered through the real
 * node surface (structure ← React `tests/v0_9/adapter.test.tsx`, ported to the
 * MessageProcessor-driven path).
 *
 * The host defines its own zod API (`CommonSchemas.DynamicString` / `.Action` /
 * `.Checkable`), registers it via `createComponentImplementation`, and feeds
 * the surface through `MessageProcessor.processMessages` — the production
 * integration seam. This is also the first exercise of host-defined zod APIs
 * through the package's local `types.ts` replica (`InferredComponentApiSchemaType`
 * inference).
 */

import {describe, it, expect, vi, type Mock} from 'vitest';
import {defineComponent, h, nextTick, onScopeDispose, ref} from 'vue';
import {mount} from '@vue/test-utils';
import {z} from 'zod';
import {
  MessageProcessor,
  Catalog,
  CommonSchemas,
  type A2uiMessage,
  type ComponentApi,
  type ComponentContext,
} from '@a2ui/web_core/v0_9';
import {BASIC_FUNCTIONS} from '@a2ui/web_core/v0_9/basic_catalog';
import {
  A2uiSurface,
  createBinderlessComponentImplementation,
  createComponentImplementation,
  type ResolvedProps,
  type VueComponentImplementation,
} from '../src/v0_9/index';

const CATALOG_ID = 'host-catalog';
const SURFACE_ID = 'host-surface';

const HostApi = {
  name: 'HostCard',
  schema: z.object({
    text: CommonSchemas.DynamicString,
    action: CommonSchemas.Action,
    checks: CommonSchemas.Checkable.shape.checks,
  }),
} satisfies ComponentApi;

const HostSFC = defineComponent({
  name: 'HostCardSfc',
  props: {
    props: {type: Object, required: true},
    buildChild: {type: Function, required: true},
    context: {type: Object, required: true},
  },
  setup(props) {
    const p = props as unknown as {
      props: ResolvedProps<typeof HostApi>;
    };
    return () =>
      h('div', {class: 'host-card'}, [
        h('span', {class: 'host-text'}, String(p.props.text ?? '')),
        h('input', {
          type: 'text',
          class: 'host-input',
          disabled: p.props.isValid === false,
        }),
        h('button', {class: 'host-btn', onclick: () => p.props.action?.()}),
        p.props.validationErrors?.length
          ? h('span', {class: 'host-error'}, p.props.validationErrors.join('; '))
          : null,
      ]);
  },
});

const HostCard = createComponentImplementation(HostApi, HostSFC);

/** Builds a MessageProcessor whose single catalog is `host-catalog`. */
function buildProcessor(
  components: VueComponentImplementation[],
): MessageProcessor<VueComponentImplementation> {
  // BASIC_FUNCTIONS provides the stock `required` function the checks rule calls.
  const catalog = new Catalog(CATALOG_ID, components, [...BASIC_FUNCTIONS]);
  return new MessageProcessor([catalog]);
}

/** Assembles a typed v0.9 message from a single update payload. */
function msg(...payloads: Record<string, unknown>[]): A2uiMessage[] {
  return payloads.map(payload => ({version: 'v0.9', ...payload}) as A2uiMessage);
}

async function settle(): Promise<void> {
  await nextTick();
  await new Promise(resolve => setTimeout(resolve, 0));
  await nextTick();
}

describe('host custom catalog (createComponentImplementation)', () => {
  it('renders a dynamic {path} binding and updates on updateDataModel', async () => {
    const processor = buildProcessor([HostCard]);
    processor.processMessages(
      msg(
        {createSurface: {surfaceId: SURFACE_ID, catalogId: CATALOG_ID}},
        {
          updateComponents: {
            surfaceId: SURFACE_ID,
            components: [
              {
                id: 'root',
                component: 'HostCard',
                text: {path: '/greeting'},
                action: {event: {name: 'ping'}},
              },
            ],
          },
        },
        {updateDataModel: {surfaceId: SURFACE_ID, path: '/greeting', value: 'Hello host'}},
      ),
    );
    const surface = processor.model.getSurface(SURFACE_ID)!;
    const view = mount(A2uiSurface, {props: {surface: surface as never}});
    await settle();

    expect(view.find('.host-text').text()).toBe('Hello host');

    processor.processMessages(
      msg({updateDataModel: {surfaceId: SURFACE_ID, path: '/greeting', value: 'Updated host'}}),
    );
    await settle();
    expect(view.find('.host-text').text()).toBe('Updated host');
    view.unmount();
  });

  it('emits its action through surface.onAction with the full payload', async () => {
    const processor = buildProcessor([HostCard]);
    processor.processMessages(
      msg(
        {createSurface: {surfaceId: SURFACE_ID, catalogId: CATALOG_ID}},
        {
          updateComponents: {
            surfaceId: SURFACE_ID,
            components: [
              {
                id: 'root',
                component: 'HostCard',
                text: 'Go',
                action: {event: {name: 'host_action', context: {note: {path: '/note'}}}},
              },
            ],
          },
        },
        {updateDataModel: {surfaceId: SURFACE_ID, path: '/note', value: 'from-host'}},
      ),
    );
    const surface = processor.model.getSurface(SURFACE_ID)!;
    const view = mount(A2uiSurface, {props: {surface: surface as never}});
    await settle();

    const actionSpy: Mock = vi.fn();
    const sub = surface.onAction.subscribe(actionSpy);
    try {
      await view.find('.host-btn').trigger('click');
    } finally {
      sub.unsubscribe();
    }

    expect(actionSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'host_action',
        surfaceId: SURFACE_ID,
        sourceComponentId: 'root',
        context: {note: 'from-host'},
      }),
    );
    view.unmount();
  });

  it('applies a checks rule: disabled while false, re-enabled once the data satisfies it', async () => {
    const processor = buildProcessor([HostCard]);
    processor.processMessages(
      msg(
        {createSurface: {surfaceId: SURFACE_ID, catalogId: CATALOG_ID}},
        {
          updateComponents: {
            surfaceId: SURFACE_ID,
            components: [
              {
                id: 'root',
                component: 'HostCard',
                text: 'Form',
                action: {event: {name: 'submit'}},
                checks: [
                  {
                    condition: {
                      call: 'required',
                      args: {value: {path: '/name'}},
                      returnType: 'boolean' as const,
                    },
                    message: 'Name is required',
                  },
                ],
              },
            ],
          },
        },
      ),
    );
    const surface = processor.model.getSurface(SURFACE_ID)!;
    const view = mount(A2uiSurface, {props: {surface: surface as never}});
    await settle();

    expect(view.find('.host-input').attributes('disabled')).toBeDefined();
    expect(view.find('.host-error').text()).toBe('Name is required');

    processor.processMessages(
      msg({updateDataModel: {surfaceId: SURFACE_ID, path: '/name', value: 'Alice'}}),
    );
    await settle();
    // `:disabled="false"` serializes to an empty attribute string (not removed);
    // the meaningful state is the boolean expression, plus the cleared error.
    expect((view.find('.host-input').element as HTMLInputElement).disabled).toBe(false);
    expect(view.find('.host-error').exists()).toBe(false);
    view.unmount();
  });
});

/**
 * Binderless factory, end-to-end: the impl has no `view`, so the node surface
 * routes it through the `render` entry with a raw-id buildChild, and the SFC
 * reads its value straight from the `ComponentContext` (no GenericBinder).
 */
describe('host binderless catalog (createBinderlessComponentImplementation)', () => {
  const GreetingApi = {
    name: 'HostGreeting',
    schema: z.object({}),
  } satisfies ComponentApi;

  const GreetingSFC = defineComponent({
    name: 'HostGreetingSfc',
    props: {context: {type: Object, required: true}, buildChild: {type: Function, required: true}},
    setup(props) {
      const ctx = props.context as unknown as ComponentContext;
      // A binderless component owns its own data subscription: the empty schema
      // gives the node-level binder nothing to bind, so the SFC subscribes to
      // its context's data path directly (← the binderless contract).
      const msg = ref('');
      const sub = ctx.dataContext.subscribeDynamicValue({path: '/msg'}, v => {
        msg.value = String(v ?? '');
      });
      msg.value = String(sub.value ?? '');
      onScopeDispose(() => sub.unsubscribe());
      return () => h('span', {class: 'host-greeting'}, msg.value);
    },
  });

  const HostGreeting = createBinderlessComponentImplementation(GreetingApi, GreetingSFC);

  it('reads from the context directly and re-renders on data change', async () => {
    const processor = buildProcessor([HostGreeting]);
    processor.processMessages(
      msg(
        {createSurface: {surfaceId: SURFACE_ID, catalogId: CATALOG_ID}},
        {
          updateComponents: {
            surfaceId: SURFACE_ID,
            components: [{id: 'root', component: 'HostGreeting'}],
          },
        },
        {updateDataModel: {surfaceId: SURFACE_ID, path: '/msg', value: 'binderless'}},
      ),
    );
    const surface = processor.model.getSurface(SURFACE_ID)!;
    const view = mount(A2uiSurface, {props: {surface: surface as never}});
    await settle();

    expect(view.find('.host-greeting').text()).toBe('binderless');

    processor.processMessages(
      msg({updateDataModel: {surfaceId: SURFACE_ID, path: '/msg', value: 're-scoped'}}),
    );
    await settle();
    expect(view.find('.host-greeting').text()).toBe('re-scoped');
    view.unmount();
  });
});

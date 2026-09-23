/**
 * Host-integration: a host-defined function (← the custom-catalog half of the
 * React `tests/v0_9/adapter.test.tsx` pattern) registered in a `Catalog`
 * alongside a stock component.
 *
 * The host defines `is_admin` via `createFunctionImplementation` (0.10.7
 * signature: `(args, context, abortSignal?) => value`); a stock `CheckBox`
 * carries a `checks` rule whose `condition` calls it with `role: {path: '/role'}`.
 * web_core's reactive dynamic-value pipeline must evaluate the function at
 * bind time and re-evaluate it when `/role` changes.
 */

import {describe, it, expect, vi} from 'vitest';
import {nextTick} from 'vue';
import {mount} from '@vue/test-utils';
import {z} from 'zod';
import {MessageProcessor, Catalog, createFunctionImplementation, type A2uiMessage} from '@a2ui/web_core/v0_9';
import {BASIC_FUNCTIONS, CheckBoxApi} from '@a2ui/web_core/v0_9/basic_catalog';
import {A2uiSurface, CheckBox} from '../src/v0_9/index';

const CATALOG_ID = 'fn-catalog';
const SURFACE_ID = 'fn-surface';

const isAdmin = createFunctionImplementation(
  {
    name: 'is_admin',
    returnType: 'boolean',
    schema: z.object({role: z.string()}),
  },
  args => args.role === 'admin',
);

const catalog = new Catalog(CATALOG_ID, [CheckBox], [...BASIC_FUNCTIONS, isAdmin]);

function buildProcessor() {
  return new MessageProcessor([catalog]);
}

function msg(...payloads: Record<string, unknown>[]): A2uiMessage[] {
  return payloads.map(payload => ({version: 'v0.9', ...payload}) as A2uiMessage);
}

const CHECKS = [
  {
    condition: {
      call: 'is_admin',
      args: {role: {path: '/role'}},
      returnType: 'boolean' as const,
    },
    message: 'Need admin',
  },
];

async function settle(): Promise<void> {
  await nextTick();
  await new Promise(resolve => setTimeout(resolve, 0));
  await nextTick();
}

describe('host custom function in a checks condition', () => {
  it('evaluates the function: control reflects is_admin(result)', async () => {
    const processor = buildProcessor();
    processor.processMessages(
      msg(
        {createSurface: {surfaceId: SURFACE_ID, catalogId: CATALOG_ID}},
        {
          updateComponents: {
            surfaceId: SURFACE_ID,
            components: [
              {
                id: 'root',
                component: 'CheckBox',
                label: 'Admin zone',
                value: {path: '/ok'},
                checks: CHECKS,
              },
            ],
          },
        },
        {updateDataModel: {surfaceId: SURFACE_ID, path: '/role', value: 'guest'}},
      ),
    );
    const surface = processor.model.getSurface(SURFACE_ID)!;
    const view = mount(A2uiSurface, {props: {surface: surface as never}});
    await settle();

    // is_admin('guest') === false → the check fails → error text is shown.
    expect(view.text()).toContain('Need admin');
    view.unmount();
  });

  it('re-evaluates reactively when /role changes', async () => {
    const processor = buildProcessor();
    processor.processMessages(
      msg(
        {createSurface: {surfaceId: SURFACE_ID, catalogId: CATALOG_ID}},
        {
          updateComponents: {
            surfaceId: SURFACE_ID,
            components: [
              {
                id: 'root',
                component: 'CheckBox',
                label: 'Admin zone',
                value: {path: '/ok'},
                checks: CHECKS,
              },
            ],
          },
        },
        {updateDataModel: {surfaceId: SURFACE_ID, path: '/role', value: 'guest'}},
      ),
    );
    const surface = processor.model.getSurface(SURFACE_ID)!;
    const view = mount(A2uiSurface, {props: {surface: surface as never}});
    await settle();

    expect(view.text()).toContain('Need admin');
    expect(surface.dataModel.get('/role')).toBe('guest');

    // Track the function invocation itself to prove re-evaluation.
    const calls: string[] = [];
    const spy = vi
      .spyOn(isAdmin, 'execute')
      .mockImplementation((args: Record<string, unknown>) => {
        calls.push(String(args.role));
        return args.role === 'admin';
      });

    try {
      processor.processMessages(
        msg({updateDataModel: {surfaceId: SURFACE_ID, path: '/role', value: 'admin'}}),
      );
      await settle();

      // is_admin('admin') === true → the check passes → error text clears.
      expect(view.text()).not.toContain('Need admin');
      expect(calls).toContain('admin');
      expect(calls).not.toHaveLength(0);
    } finally {
      spy.mockRestore();
      view.unmount();
    }
  });
});

/**
 * Phase 3 Layer B: `sendDataModel` protocol feature.
 *
 * `createSurface.sendDataModel: true` flags the surface for data-model
 * reporting; `MessageProcessor.getRendererDataModel()` aggregates exactly the
 * flagged surfaces' data models into the `{version, surfaces}` shape.
 * (web_core 0.18 renamed this from `getClientDataModel()` — the old name is a
 * deprecated alias — and widened the return type to
 * `Record<string, unknown> | undefined`, so we narrow it locally.)
 * Confirmed against web_core 0.18.0 source:
 *  - default is `false` (`processCreateSurfaceMessage`: `sendDataModel ?? false`,
 *    `SurfaceModel` ctor default `sendDataModel = false`);
 *  - omitting `version` derives it from the flagged surfaces' protocol versions
 *    (throwing on conflicts); passing a version filters surfaces by it;
 *  - it returns `undefined` (not an empty object) when no surface is flagged.
 */

import {describe, it, expect, vi, type Mock} from 'vitest';
import {mount} from '@vue/test-utils';
import {nextTick} from 'vue';
import {MessageProcessor, type A2uiMessage} from '@a2ui/web_core/v0_9';
import A2uiSurface from '../src/v0_9/A2uiSurface.vue';
import {basicCatalog} from '../src/v0_9/catalog/basic';
import type {VueComponentImplementation} from '../src/v0_9/index';

const CATALOG_ID = basicCatalog.id;

function msg(...payloads: Record<string, unknown>[]): A2uiMessage[] {
  return payloads.map(payload => ({version: 'v0.9', ...payload}) as A2uiMessage);
}

async function settle(): Promise<void> {
  await nextTick();
  await new Promise(resolve => setTimeout(resolve, 0));
  await nextTick();
}

function buildProcessor(): MessageProcessor<VueComponentImplementation> {
  return new MessageProcessor([basicCatalog]);
}

/** Runtime shape of `getRendererDataModel()`; web_core 0.18 erased its typing. */
interface RendererDataModel {
  version: string;
  surfaces: Record<string, unknown>;
}

function rendererDataModel(
  processor: MessageProcessor<VueComponentImplementation>,
  version = 'v0.9',
): RendererDataModel | undefined {
  return processor.getRendererDataModel(version) as RendererDataModel | undefined;
}

/** A form surface: Column → CheckBox (value bound to `/agreed`) + Button (action). */
function seedForm(processor: MessageProcessor<VueComponentImplementation>, id: string, sendDataModel?: boolean): void {
  processor.processMessages(
    msg(
      {createSurface: {surfaceId: id, catalogId: CATALOG_ID, ...(sendDataModel === undefined ? {} : {sendDataModel})}},
      {
        updateComponents: {
          surfaceId: id,
          components: [
            {id: 'root', component: 'Column', children: ['agree', 'submit']},
            {id: 'agree', component: 'CheckBox', label: 'Agree', value: {path: '/agreed'}},
            {
              id: 'submit',
              component: 'Button',
              child: 'label',
              action: {event: {name: 'submit_form'}},
            },
            {id: 'label', component: 'Text', text: 'Submit'},
          ],
        },
      },
    ),
  );
}

describe('sendDataModel', () => {
  it('reports flagged surfaces (and only flagged ones) in getClientDataModel', async () => {
    const processor = buildProcessor();
    seedForm(processor, 'reported', true);
    seedForm(processor, 'hidden'); // default: sendDataModel omitted → false

    expect(processor.model.getSurface('reported')!.sendDataModel).toBe(true);
    expect(processor.model.getSurface('hidden')!.sendDataModel).toBe(false);

    // Before any interaction the reported surface still appears, with its data.
    let clientModel = rendererDataModel(processor);
    expect(clientModel?.version).toBe('v0.9');
    expect(Object.keys(clientModel!.surfaces).sort()).toEqual(['reported']);
    expect(clientModel!.surfaces['reported']).toEqual({});

    const surface = processor.model.getSurface('reported')!;
    const view = mount(A2uiSurface, {props: {surface: surface as never}});
    await settle();

    // Tick the checkbox: setValue writes through the binding into the data model.
    const input = view.find('input[type="checkbox"]').element as HTMLInputElement;
    input.checked = true;
    await input.dispatchEvent(new Event('change'));
    expect(surface.dataModel.get('/agreed')).toBe(true);

    // The action fires through surface.onAction.
    const actionSpy: Mock = vi.fn();
    const sub = surface.onAction.subscribe(actionSpy);
    try {
      await view.find('button').trigger('click');
    } finally {
      sub.unsubscribe();
    }
    expect(actionSpy).toHaveBeenCalledWith(
      expect.objectContaining({name: 'submit_form', surfaceId: 'reported', sourceComponentId: 'submit'}),
    );

    // The written value is visible in the aggregated client data model, and
    // the unflagged surface stays out of it.
    clientModel = rendererDataModel(processor);
    expect(clientModel!.surfaces['reported']).toEqual({agreed: true});
    expect(clientModel!.surfaces['hidden']).toBeUndefined();

    view.unmount();
    processor.model.dispose();
  });

  it('returns undefined when no surface has sendDataModel enabled', () => {
    const processor = buildProcessor();
    seedForm(processor, 'none', false);
    expect(rendererDataModel(processor)).toBeUndefined();
    processor.model.dispose();
  });
});

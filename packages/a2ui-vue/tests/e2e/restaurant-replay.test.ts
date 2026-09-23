/**
 * Phase 4 Layer L3: E2E recorded-stream replay.
 *
 * Replays the official restaurant_finder v0.9 recorded message streams
 * (`tests/e2e/fixtures/*.json`, vendored verbatim from the reference repo)
 * through the FULL renderer stack in jsdom:
 *
 *   MessageProcessor([basicCatalog]) → processMessages(recorded) →
 *   <A2uiSurface :surface> (surface from `processor.model.getSurface`)
 *
 * For each screen we assert the recorded data actually reaches the DOM (real
 * restaurant names, bound form values, confirmation text). The booking form
 * additionally exercises the 生成 → 流式渲染 → 交互 → 增量更新 loop:
 *
 *   1. streaming: the recorded 3-message stream is fed in chunks
 *      (createSurface → updateComponents → updateDataModel) and the DOM is
 *      asserted at each stage (skeleton → controls-without-data → populated);
 *   2. interaction: a bound TextField is filled (jsdom `.value` + `input`) and
 *      the submit Button clicked;
 *   3. the client action payload is asserted via `surface.onAction`.
 *
 * The live ADK + Gemini server is out of scope (documented NO-GO); this jsdom
 * replay of the recorded streams IS the E2E evidence.
 */

import {describe, it, expect, vi, type Mock} from 'vitest';
import {mount, type VueWrapper} from '@vue/test-utils';
import {nextTick} from 'vue';
import {MessageProcessor, type A2uiMessage} from '@a2ui/web_core/v0_9';
import type {SurfaceModel} from '@a2ui/web_core/v0_9';
import A2uiSurface from '../../src/v0_9/A2uiSurface.vue';
import {basicCatalog} from '../../src/v0_9/catalog/basic';
import type {VueComponentImplementation} from '../../src/v0_9/index';

import bookingFormStream from './fixtures/booking_form.json';
import confirmationStream from './fixtures/confirmation.json';
import singleColumnListStream from './fixtures/single_column_list.json';
import twoColumnListStream from './fixtures/two_column_list.json';
import {restaurantListShellMock} from './fixtures/restaurantList.shellMock';

type Processor = MessageProcessor<VueComponentImplementation>;
type Surface = SurfaceModel<VueComponentImplementation>;

function buildProcessor(): Processor {
  return new MessageProcessor([basicCatalog]);
}

async function settle(): Promise<void> {
  await nextTick();
  await new Promise(resolve => setTimeout(resolve, 0));
  await nextTick();
}

function mountSurface(surface: Surface): VueWrapper {
  return mount(A2uiSurface, {props: {surface: surface as never}});
}

/** The recorded streams are JSON arrays of A2UI messages. */
function asMessages(stream: unknown): A2uiMessage[] {
  return stream as A2uiMessage[];
}

describe('restaurant_finder recorded stream replay', () => {
  it('single_column_list: list renders each recorded restaurant from the data model', async () => {
    const processor = buildProcessor();
    processor.processMessages(asMessages(singleColumnListStream));
    const surface = processor.model.getSurface('default')!;
    const view = mountSurface(surface);
    await settle();

    // Title bound to /title.
    expect(view.find('h1').text()).toBe('Found Restaurants');

    // The List's scoped template renders one card per /items entry, with each
    // restaurant's recorded name, rating, and detail reaching the DOM.
    const text = view.text();
    expect(text).toContain('The Fancy Place');
    expect(text).toContain('Quick Bites');
    expect(text).toContain('Fine dining experience');
    expect(text).toContain('Casual and fast');
    expect(text).toContain('4.8');
    expect(text).toContain('4.2');

    // Both "Book Now" buttons (one per scoped list item) render.
    expect(view.findAll('button').length).toBe(2);

    // DOM matches the recorded data model — no drift between the two.
    expect(surface.dataModel.get('/title')).toBe('Found Restaurants');
    const items = surface.dataModel.get('/items') as Array<{name: string}>;
    expect(items.map(r => r.name)).toEqual(['The Fancy Place', 'Quick Bites']);

    view.unmount();
    processor.model.dispose();
  });

  it('two_column_list: row template renders left/right columns from the recorded data', async () => {
    const processor = buildProcessor();
    processor.processMessages(asMessages(twoColumnListStream));
    const surface = processor.model.getSurface('default')!;
    const view = mountSurface(surface);
    await settle();

    expect(view.find('h1').text()).toBe('Top Restaurants');

    // The row template reads `0/...` and `1/...` scoped paths; both restaurants
    // appear, with ratings and details, and two Book Now buttons.
    const text = view.text();
    expect(text).toContain('The Fancy Place');
    expect(text).toContain('Quick Bites');
    expect(text).toContain('Fine dining experience');
    expect(text).toContain('Casual and fast');
    expect(text).toContain('4.8');
    expect(text).toContain('4.2');
    expect(view.findAll('button').length).toBe(2);

    view.unmount();
    processor.model.dispose();
  });

  it('shell-mock list: renders all 5 restaurants with their recorded data', async () => {
    const processor = buildProcessor();
    processor.processMessages(restaurantListShellMock);
    const surface = processor.model.getSurface('default')!;
    const view = mountSurface(surface);
    await settle();

    expect(view.find('h1').text()).toBe('Top 5 Chinese Restaurants in New York');

    for (const name of ['Xi\'an Famous Foods', 'Han Dynasty', 'RedFarm', 'Mott 32', 'Hwa Yuan Szechuan']) {
      expect(view.text()).toContain(name);
    }

    // No markdown renderer is provided in this test, so Text degrades to plain
    // text (documented fallback in markdownContext); the raw infoLink strings
    // still prove the recorded data reached the DOM.
    expect(view.text()).toContain('[More Info](https://www.xianfoods.com/)');
    expect(view.text()).toContain('★★★★★');

    // The address field is not rendered as a component in this template — it
    // only feeds the `book_restaurant` action context — so verify it via the
    // data model and the resolved action instead of the DOM.
    const items = surface.dataModel.get('/items') as Array<{address: string}>;
    expect(items[0]!.address).toBe('81 St Marks Pl, New York, NY 10003');

    expect(view.findAll('button').length).toBe(5);

    view.unmount();
    processor.model.dispose();
  });

  it('confirmation: card renders recorded title, booking details, and fixed text', async () => {
    const processor = buildProcessor();
    processor.processMessages(asMessages(confirmationStream));
    const surface = processor.model.getSurface('confirmation')!;
    const view = mountSurface(surface);
    await settle();

    const text = view.text();
    expect(view.find('h2').text()).toBe('Booking at [RestaurantName]');
    expect(text).toContain('[PartySize] people at [Time]');
    expect(text).toContain('Dietary Requirements: [Requirements]');
    expect(text).toContain('We look forward to seeing you!');

    // The three Divider components render (self-closing divs with a border style).
    expect(view.findAll('div[style*="width: 100%"]').length).toBeGreaterThanOrEqual(3);

    // The <h5> fixed text renders as a heading.
    expect(view.find('h5').text()).toBe('We look forward to seeing you!');

    view.unmount();
    processor.model.dispose();
  });

  it('booking_form: streams in, binds controls, and round-trips a filled submission', async () => {
    const stream = asMessages(bookingFormStream);
    const processor = buildProcessor();

    // --- Chunk 1: createSurface only → surface exists but no root → skeleton. ---
    processor.processMessages([stream[0]!]);
    const surface = processor.model.getSurface('booking-form')!;
    const form = mountSurface(surface);
    await settle();

    // No components yet: the surface shows its loading placeholder for "root".
    expect(form.text()).toContain('Loading root');
    expect(form.find('button').exists()).toBe(false);

    // --- Chunk 2: updateComponents → controls render but data paths are empty. ---
    processor.processMessages([stream[1]!]);
    await settle();

    // The form controls are present and typed as the recording requests:
    // party-size is a number TextField, datetime is a datetime-local input.
    expect(form.find('input[type="number"]').exists()).toBe(true);
    expect(form.find('input[type="datetime-local"]').exists()).toBe(true);
    expect(form.find('input[type="text"]').exists()).toBe(true);
    expect(form.find('button').exists()).toBe(true);

    // Before the data chunk, the bound paths resolve to empty values.
    expect(surface.dataModel.get('/title')).toBeUndefined();
    expect((form.find('input[type="number"]').element as HTMLInputElement).value).toBe('');

    // --- Chunk 3: updateDataModel → bound values populate the DOM. ---
    processor.processMessages([stream[2]!]);
    await settle();

    // The recorded initial data (partySize "2") is bound into the number field.
    expect(surface.dataModel.get('/title')).toBe('Book a Table at [RestaurantName]');
    expect((form.find('input[type="number"]').element as HTMLInputElement).value).toBe('2');
    expect(form.text()).toContain('Book a Table at [RestaurantName]');
    expect(form.text()).toContain('Submit Reservation');

    // --- Interaction: fill the bound party-size field, then submit. ---
    // The recording's createSurface does NOT set sendDataModel, so the surface
    // is not flagged for data-model reporting (documented below).
    const numberInput = form.find('input[type="number"]').element as HTMLInputElement;
    numberInput.value = '5';
    await numberInput.dispatchEvent(new Event('input'));
    await settle();

    // The write goes through the binding into the surface data model.
    expect(surface.dataModel.get('/partySize')).toBe('5');

    const actionSpy: Mock = vi.fn();
    const sub = surface.onAction.subscribe(actionSpy);
    try {
      await form.find('button').trigger('click');
    } finally {
      sub.unsubscribe();
    }

    // The action payload carries the resolved context (partySize now "5").
    expect(actionSpy).toHaveBeenCalledTimes(1);
    expect(actionSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'submit_booking',
        surfaceId: 'booking-form',
        sourceComponentId: expect.any(String),
        context: {
          restaurantName: '[RestaurantName]',
          partySize: '5',
          reservationTime: '',
          dietary: '',
          imageUrl: '',
        },
      }),
    );

    // --- sendDataModel: the recording omits it (defaults to false), so the
    // surface is NOT included in the aggregated client data model. ---
    expect(surface.sendDataModel).toBe(false);
    expect(processor.getClientDataModel('v0.9')).toBeUndefined();

    form.unmount();
    processor.model.dispose();
  });
});

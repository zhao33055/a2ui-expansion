/**
 * Phase 3 Layer B: multi-surface management.
 *
 * One `MessageProcessor` hosts two surfaces (distinct ids and data models) and
 * two `<A2uiSurface>` instances render them side by side. Asserts: each surface
 * renders only its own tree; a data update on one surface does not reach the
 * other; the basic-catalog stylesheet is injected once (idempotent across
 * surfaces); and `deleteSurface` removes the model so the host can drop the
 * view without stale re-renders (mirrors the Phase 1 leak-assertion style).
 */

import {describe, it, expect} from 'vitest';
import {mount} from '@vue/test-utils';
import {nextTick} from 'vue';
import {MessageProcessor, type A2uiMessage} from '@a2ui/web_core/v0_9';
import A2uiSurface from '../src/v0_9/A2uiSurface.vue';
import {basicCatalog} from '../src/v0_9/catalog/basic';
import type {VueComponentImplementation} from '../src/v0_9/index';

const CATALOG_ID = basicCatalog.id;

function buildProcessor(): MessageProcessor<VueComponentImplementation> {
  return new MessageProcessor([basicCatalog]);
}

function msg(...payloads: Record<string, unknown>[]): A2uiMessage[] {
  return payloads.map(payload => ({version: 'v0.9', ...payload}) as A2uiMessage);
}

async function settle(): Promise<void> {
  await nextTick();
  await new Promise(resolve => setTimeout(resolve, 0));
  await nextTick();
}

/**
 * jsdom lacks `document.adoptedStyleSheets` and `CSSStyleSheet.replaceSync`,
 * under which `useBasicCatalogStyles`' guard early-returns and the injection
 * path never runs. Polyfill both so the idempotent-dedupe logic is exercised
 * for real (the styles themselves are not asserted; only injection counts are).
 */
function polyfillAdoptedStyleSheets(): void {
  if (!('adoptedStyleSheets' in document)) {
    Object.defineProperty(document, 'adoptedStyleSheets', {
      value: [] as CSSStyleSheet[],
      writable: true,
      configurable: true,
    });
  }
  if (typeof CSSStyleSheet.prototype.replaceSync !== 'function') {
    // jsdom's CSSStyleSheet has neither `replace` nor `replaceSync`; the test
    // only counts adopted sheets, so the sheet content is irrelevant here.
    CSSStyleSheet.prototype.replaceSync = function (): void {
      /* content ignored in jsdom */
    };
  }
}

polyfillAdoptedStyleSheets();

/** createSurface + a Column → Text tree with the title bound to `/title`. */
function seed(processor: MessageProcessor<VueComponentImplementation>, id: string, title: string): void {
  processor.processMessages(
    msg(
      {createSurface: {surfaceId: id, catalogId: CATALOG_ID}},
      {
        updateComponents: {
          surfaceId: id,
          components: [
            {id: 'root', component: 'Column', children: ['title']},
            {id: 'title', component: 'Text', text: {path: '/title'}, variant: 'h1'},
          ],
        },
      },
      {updateDataModel: {surfaceId: id, path: '/title', value: title}},
    ),
  );
}

describe('multi-surface management', () => {
  it('renders each surface with its own tree and isolates data updates', async () => {
    const processor = buildProcessor();
    seed(processor, 'surface-a', 'Title A');
    seed(processor, 'surface-b', 'Title B');

    const viewA = mount(A2uiSurface, {props: {surface: processor.model.getSurface('surface-a')!}});
    const viewB = mount(A2uiSurface, {props: {surface: processor.model.getSurface('surface-b')!}});
    await settle();

    expect(viewA.find('h1').text()).toBe('Title A');
    expect(viewB.find('h1').text()).toBe('Title B');

    // Updating A's data re-renders only A; B's bound text is unchanged.
    processor.processMessages(
      msg({updateDataModel: {surfaceId: 'surface-a', path: '/title', value: 'Title A2'}}),
    );
    await settle();

    expect(viewA.find('h1').text()).toBe('Title A2');
    expect(viewB.find('h1').text()).toBe('Title B');

    viewA.unmount();
    viewB.unmount();
    processor.model.dispose();
  });

  it('injects the basic-catalog stylesheet only once across two mounted surfaces', async () => {
    const processor = buildProcessor();
    seed(processor, 'style-a', 'Style A');
    seed(processor, 'style-b', 'Style B');

    const viewA = mount(A2uiSurface, {props: {surface: processor.model.getSurface('style-a')!}});
    await settle();
    const afterFirst = document.adoptedStyleSheets.length;
    expect(afterFirst).toBeGreaterThan(0);

    // A second surface mounting more components must not add another sheet:
    // the composable's module-level Set dedupes per document.
    const viewB = mount(A2uiSurface, {props: {surface: processor.model.getSurface('style-b')!}});
    await settle();
    expect(document.adoptedStyleSheets.length).toBe(afterFirst);

    viewA.unmount();
    viewB.unmount();
    processor.model.dispose();
  });

  it('deleteSurface removes the model; updates after unmount are inert', async () => {
    const processor = buildProcessor();
    seed(processor, 'gone', 'Going');
    seed(processor, 'stays', 'Staying');

    const viewA = mount(A2uiSurface, {props: {surface: processor.model.getSurface('gone')!}});
    const viewB = mount(A2uiSurface, {props: {surface: processor.model.getSurface('stays')!}});
    await settle();
    expect(processor.model.surfacesMap.size).toBe(2);

    processor.processMessages(msg({deleteSurface: {surfaceId: 'gone'}}));

    expect(processor.model.getSurface('gone')).toBeUndefined();
    expect(processor.model.surfacesMap.size).toBe(1);

    // The host drops the deleted surface from its list.
    viewA.unmount();

    // Subsequent updates must not throw and must reach only the survivor.
    expect(() => {
      processor.processMessages(
        msg({updateDataModel: {surfaceId: 'stays', path: '/title', value: 'Staying 2'}}),
      );
    }).not.toThrow();
    await settle();
    expect(viewB.find('h1').text()).toBe('Staying 2');

    viewB.unmount();
    processor.model.dispose();
  });
});

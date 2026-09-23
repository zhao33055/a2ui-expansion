/**
 * Phase 3 Layer C: theme acceptance.
 *
 * Verifies the theme-token stylesheet path end to end: mounting a basic
 * component injects (a) web_core's `:root` token sheet via
 * `injectBasicCatalogStyles` and (b) this package's structural
 * `basicCatalogCss` sheet, and the composable's per-document Set makes the
 * second mount a no-op (sheet count unchanged).
 *
 * jsdom cannot compute `light-dark()`/`color-mix()` or do layout, so this test
 * asserts on the INJECTED CSS TEXT only, never on computed colors. The
 * polyfilled `replaceSync` records the CSSOM text on the sheet
 * (`sheet.replacedCssText`) so the text is retrievable — `DEFAULT_CSS` is not
 * exported by web_core's styles module, so recording it here is the only path.
 * The polyfill is module-local (same style as `multi-surface.test.ts`) and
 * idempotent; Vitest runs each file in an isolated environment, so the two
 * files cannot interfere through it.
 */

import {describe, expect, it} from 'vitest';
import {renderA2uiComponent} from './utils';
import {Text} from '../src/v0_9/catalog/basic';

/** Sheet created through `new CSSStyleSheet()`, carrying the recorded text. */
interface RecordedStyleSheet extends CSSStyleSheet {
  replacedCssText: string;
}

function recordedSheets(): RecordedStyleSheet[] {
  return document.adoptedStyleSheets as unknown as RecordedStyleSheet[];
}

/**
 * jsdom lacks `document.adoptedStyleSheets` and `CSSStyleSheet.replaceSync`,
 * under which `useBasicCatalogStyles`' guard early-returns and the injection
 * path never runs. Unlike `multi-surface.test.ts`, the `replaceSync` stub also
 * records the CSS text so this test can assert on the token definitions.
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
    CSSStyleSheet.prototype.replaceSync = function (text: string): void {
      (this as unknown as RecordedStyleSheet).replacedCssText = text;
    };
  }
}

polyfillAdoptedStyleSheets();

function mountedText(): ReturnType<typeof renderA2uiComponent> {
  return renderA2uiComponent(Text, {text: 'Themed'});
}

describe('theme token injection', () => {
  it('injects the web_core token sheet and the package structural sheet', () => {
    expect(recordedSheets().length).toBe(0);

    const {view} = mountedText();
    const sheets = recordedSheets();
    expect(sheets.length).toBe(2);

    // web_core's sheet carries the theme tokens; structural rules are asserted
    // directly from its recorded CSS text (structure only, no computed colors).
    // Length is asserted 2 above, so index access is safe.
    const tokenCss = sheets[0]!.replacedCssText;
    expect(tokenCss).toContain('color-scheme');
    expect(tokenCss).toContain('.a2ui-dark');
    expect(tokenCss).toContain('.a2ui-light');
    expect(tokenCss).toContain('--a2ui-color-primary');
    expect(tokenCss).toContain('--a2ui-spacing-m');

    const structuralCss = sheets[1]!.replacedCssText;
    expect(structuralCss).toContain('.a2ui-text');

    view.unmount();
  });

  it('is idempotent: a second mounted component adds no sheets', () => {
    // The module-level dedupe Set persists across tests in this file (declared
    // order runs first), so `before` reflects the first test's two sheets.
    const before = recordedSheets().length;
    expect(before).toBeGreaterThan(0);

    const {view} = mountedText();
    expect(recordedSheets().length).toBe(before);

    view.unmount();
  });
});

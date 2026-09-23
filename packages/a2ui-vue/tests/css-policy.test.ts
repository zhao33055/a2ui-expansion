/**
 * CSS-policy unit test — Phase 4 Layer L4 (visual parity, 降级).
 *
 * The Phase 4 visual-parity DoD is downgraded from "pixel diff against the Lit
 * reference" (deferred to Phase 5) to "parity page + manual checklist + a
 * deterministic CSS-policy test." This is that test: it locks the structural
 * stylesheet's styling policy so a future edit can't silently break the
 * host-override contract.
 *
 * The policy (see `src/v0_9/catalog/basic/styles/basicCatalogStyles.ts`):
 *   - Every rule is namespaced under a `.a2ui-*` class — the `a2ui-` prefix
 *     isolates renderer styles from the host page and is the documented
 *     deviation from CONVENTIONS.md's original `.a2ui-surface` + `:where()`
 *     plan (Rolldown 1.2.7 dropped `<style scoped>`, so the single runtime
 *     sheet carries plain class selectors instead).
 *   - No `:host` (that is a shadow-DOM keyword; this is plain DOM) and no
 *     `:where()` (low specificity is achieved by the namespacing + the
 *     custom-property cascade instead).
 *   - Hosts override by setting custom properties, never by matching the
 *     renderer's classes: the `--_a2ui-*` local-override channel (e.g.
 *     `.a2ui-button` → `--_a2ui-text-color` inherited by its Text child) plus
 *     the `--a2ui-*` token channel (covered by `tests/theme.test.ts`).
 */
import {describe, it, expect} from 'vitest';
import {basicCatalogCss} from '../src/v0_9/catalog/basic/styles/basicCatalogStyles';

/**
 * Extracts the selector list of every rule in a CSS string. Strips comments,
 * then splits on `}`; for each rule the text before the first `{` is the
 * (comma-separated) selector list. Returns every individual selector, trimmed.
 */
function extractSelectors(css: string): string[] {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors: string[] = [];
  for (const rule of stripped.split('}')) {
    const brace = rule.indexOf('{');
    if (brace === -1) continue;
    for (const sel of rule.slice(0, brace).split(',')) {
      const trimmed = sel.trim();
      if (trimmed) selectors.push(trimmed);
    }
  }
  return selectors;
}

/** The first simple selector of a compound/complex selector (before any space). */
function firstSimpleSelector(selector: string): string {
  return selector.trim().split(/\s+/)[0] ?? selector.trim();
}

describe('basic catalog CSS policy (visual parity, structural sheet)', () => {
  const selectors = extractSelectors(basicCatalogCss);

  it('the structural sheet is non-trivial', () => {
    expect(selectors.length).toBeGreaterThan(10);
  });

  it('every rule is namespaced under a .a2ui-* class (no raw element/global selectors)', () => {
    const unnamespaced = selectors.filter(sel => !/^\.a2ui-[a-z][a-z0-9-]*/.test(firstSimpleSelector(sel)));
    expect(unnamespaced, `selectors not namespaced under .a2ui-*: ${unnamespaced.join(', ')}`).toEqual([]);
  });

  it('does not use :host (plain DOM, not a shadow root)', () => {
    expect(basicCatalogCss).not.toMatch(/:host[\s(:.]/);
  });

  it('does not use :where() (specificity is lowered via the override channel, not :where)', () => {
    expect(basicCatalogCss).not.toContain(':where(');
  });

  it('exposes the --_a2ui-* local-override channel for the host to style descendants', () => {
    // The host overrides an inner Text's color/spacing by setting these on the
    // wrapping component; the values inherit down to the Text child.
    expect(basicCatalogCss).toMatch(/--_a2ui-text-color/);
    expect(basicCatalogCss).toMatch(/--_a2ui-text-margin/);
  });

  it('routes colors through the --a2ui-* token cascade with a static fallback', () => {
    // Each color property is `var(--a2ui-<token>, <fallback>)` so a host that
    // sets the token wins, and the shipped look holds when it does not.
    expect(basicCatalogCss).toMatch(/var\(--a2ui-color-primary,/) ;
    expect(basicCatalogCss).toMatch(/var\(--a2ui-color-on-primary,/) ;
  });
});

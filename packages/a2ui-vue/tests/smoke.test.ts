import {describe, expect, it} from 'vitest';

/**
 * Phase 0 smoke test: the toolchain (vitest + tsconfig + plugin-vue) is wired
 * and the empty entry points resolve. Real component tests land in Phase 1.
 */
describe('Phase 0 scaffold', () => {
  it('exposes the v0_9 entry point', async () => {
    const mod = await import('../src/v0_9/index');
    expect(mod).toBeDefined();
  });

  it('exposes the basic catalog entry point', async () => {
    const mod = await import('../src/v0_9/catalog/basic/index');
    expect(mod).toBeDefined();
  });
});

/**
 * Conformance test config (Phase 4 Layer L0).
 *
 * Mirrors `vitest.config.ts` (jsdom environment, Vue plugin, `@` alias) but
 * only picks up the conformance runners under `tests/conformance/`. Run via
 * `npx vitest run --config conformance.vitest.config.ts` — the exact
 * invocation used by `.ai/checks/build.sh` step [4/5].
 *
 * jsdom + Vue plugin are required (not just nice-to-have): the
 * message-processor runner imports our real `basicCatalog`, whose SFC modules
 * touch `document` at import time (e.g. DateTimeInput's webkit pseudo-element
 * injection).
 */
import {defineConfig} from 'vitest/config';
import path from 'path';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['tests/conformance/**/*.test.ts'],
  },
  resolve: {
    alias: [{find: '@', replacement: path.resolve(process.cwd(), 'src')}],
  },
});

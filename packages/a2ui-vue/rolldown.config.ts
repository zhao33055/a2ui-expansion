import {defineConfig, type RolldownOptions} from 'rolldown';
import vue from '@vitejs/plugin-vue';

/**
 * Rolldown build for `a2ui-vue`.
 *
 * Publishes two entry points (`.`, `/v0_9`), each in BOTH ESM and CJS, with
 * `vue`, `@a2ui/web_core`, and any other bare specifier kept external so they
 * resolve from the consumer's `node_modules`.
 *
 * Each entry is built as its own self-contained bundle (no code splitting).
 *
 * NOTE (Phase 0): SFCs are compiled by `@vitejs/plugin-vue` — this is the one
 * deliberate divergence from the sibling `@a2ui/vue` package (which uses `h()`
 * render functions and therefore needs no Vue plugin). The Harness mandates
 * SFC + `<script setup>`, so the plugin is required.
 */

// Published entry points -> source files. Record key becomes the output module
// name, preserving subpaths (e.g. `v0_9/index` -> dist/v0_9/index.js).
const ENTRIES: Record<string, string> = {
  index: 'src/index.ts',
  'v0_9/index': 'src/v0_9/index.ts',
};

/**
 * Keep an import external unless it is part of this package's own source.
 * Rolldown hands the callback the raw specifier (pre-resolution):
 *  - `./` and `../` relative paths -> this package's source -> bundle.
 *  - everything else (`vue`, `@a2ui/web_core`, ...) -> external.
 */
function external(id: string): boolean {
  if (id.startsWith('.') || id.startsWith('/')) return false;
  // Windows absolute paths (C:\...) are not bare module specifiers.
  if (/^[a-zA-Z]:[\\/]/.test(id)) return false;
  return true;
}

function buildsFor(format: 'esm' | 'cjs'): RolldownOptions[] {
  const ext = format === 'esm' ? '.js' : '.cjs';
  return Object.entries(ENTRIES).map(([name, src]) => ({
    // Single entry per build => nothing to split => self-contained output.
    input: {[name]: src},
    output: {
      dir: 'dist',
      format,
      sourcemap: true,
      entryFileNames: `[name]${ext}`,
    },
    external,
    platform: 'neutral',
    plugins: [vue()],
  }));
}

export default defineConfig([...buildsFor('esm'), ...buildsFor('cjs')]);

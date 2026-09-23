import {defineConfig, defaultExclude} from 'vitest/config';
import path from 'path';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
    // Conformance runners have their own config (conformance.vitest.config.ts,
    // run by .ai/checks/build.sh step 4); keep them out of the unit-test gate.
    // `test.exclude` replaces vitest's defaults, so spread `defaultExclude`
    // to keep the standard node_modules/dist exclusions.
    exclude: [...defaultExclude, 'tests/conformance/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.{ts,vue}'],
      exclude: ['src/**/*.d.ts', 'src/index.ts'],
    },
  },
  resolve: {
    alias: [
      {find: '@', replacement: path.resolve(process.cwd(), 'src')},
    ],
  },
});

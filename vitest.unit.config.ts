import { mergeConfig, defineConfig } from 'vitest/config';
import { svelteTesting } from '@testing-library/svelte/vite';

import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineConfig({
    plugins: [svelteTesting()],

    resolve: {
      conditions: ['browser']
    },

    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.ts'],
      setupFiles: ['./src/setupTests.ts'],
      pool: 'vmThreads',
      // A component's first render also loads its modules; with the whole suite running in
      // parallel on a busy machine that alone can pass the 5 s default.
      testTimeout: 15_000
    }
  })
);

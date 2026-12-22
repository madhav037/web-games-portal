import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [swc.vite()],
  test: { hookTimeout: 120_000, fileParallelism: Boolean(process.env.CI) },
});

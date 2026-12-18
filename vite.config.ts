import { defineConfig } from 'vitest/config';

// GitHub Pages のプロジェクトサイト（/roadkill-browser/）で配信するため base を指定する。
export default defineConfig({
  base: '/roadkill-browser/',
  build: { outDir: 'dist', assetsInlineLimit: 0 },
  test: { include: ['tests/**/*.test.ts'] },
});

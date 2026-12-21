import { defineConfig } from 'vite';

// サウンドテスト画面だけを、どこに置いても開けるように（相対パスで）書き出す（試聴用に共有するため）。
// ゲーム本編のビルド（npm run build → dist/）には入らない。
// 共有先で読みこめるファイルを減らすため、文字だけは Google Fonts から読む。
export default defineConfig({
  base: './',
  resolve: {
    alias: [{ find: /^\.\/font$/, replacement: decodeURIComponent(new URL('./src/soundtest/font-remote.ts', import.meta.url).pathname) }],
  },
  build: {
    outDir: 'out/soundtest',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    rollupOptions: { input: 'soundtest.html' },
  },
});

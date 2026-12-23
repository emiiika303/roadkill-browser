import { defineConfig } from 'vite';

// 導入の話の見本だけを、共有用に書き出す（npm run build:prologuesample → out/prologuesample/）。
// ゲーム本編のビルドには入らない。使う絵だけにしぼり、絵と文字は中に埋めこむ。
const NARROW: [string, string][] = [
  ['assets/faces/*.png', 'assets/faces/*miho*.png'],
  ['assets/enemies/*.png', 'assets/enemies/*clerk*.png'],
  ['assets/busts/*.png', 'assets/busts/*miho*.png'],
  ['assets/scenes/*.png', 'assets/scenes/scene_{residential,shopping,livingroom,garage,city_panorama}*.png'],
  ['assets/items/*.png', 'assets/items/item_w_wrench*.png'],
];
export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'narrow-images',
      enforce: 'pre',
      transform: (code, id) => (id.endsWith('/ui/art/images.ts') ? NARROW.reduce((t, [a, b]) => t.replace(a, b), code) : null),
    },
  ],
  build: { outDir: 'out/prologuesample', emptyOutDir: true, assetsInlineLimit: 10_000_000, rollupOptions: { input: 'prologuesample.html' } },
});

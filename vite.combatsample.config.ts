import { defineConfig } from 'vite';

// 戦闘の語りの見本だけを、共有用に書き出す（npm run build:combatsample → out/combatsample/）。
// ゲーム本編のビルドには入らない。使う絵だけにしぼり、絵と文字は中に埋めこむ。
const NARROW: [string, string][] = [
  ['assets/faces/*.png', 'assets/faces/*aoi*.png'],
  ['assets/enemies/*.png', 'assets/enemies/*homecomer*.png'],
  ['assets/busts/*.png', 'assets/busts/*aoi*.png'],
  ['assets/scenes/*.png', 'assets/scenes/scene_residential*.png'],
  ['assets/items/*.png', 'assets/items/item_w_*.png'],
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
  build: { outDir: 'out/combatsample', emptyOutDir: true, assetsInlineLimit: 10_000_000, rollupOptions: { input: 'combatsample.html' } },
});

import { defineConfig } from 'vite';

// 影の見本だけを、共有用に書き出す（npm run build:shadesample → out/shadesample/）。
// ゲーム本編のビルドには入らない。使う絵だけにしぼり、絵と文字は中に埋めこむ。
const NARROW: [string, string][] = [
  ['assets/faces/*.png', 'assets/faces/*{aoi,miho,takuya,nanami,toko}*.png'],
  ['assets/enemies/*.png', 'assets/enemies/enemy_{,down_}{homecomer,courier,clerk,commuter,guard,screamer,nurse,student,driver,fireman,giant,fisher,looter,vigilante,survivor}.png'],
  ['assets/busts/*.png', 'assets/busts/*{aoi,miho,takuya,nanami,toko}*.png'],
  ['assets/scenes/*.png', 'assets/scenes/scene_{ev_shade_,residential,shopping,station,hospital,school,highway,industrial,river}*.png'],
  ['assets/items/*.png', 'assets/items/{material_,item_[!k]}*.png'],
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
  build: { outDir: 'out/shadesample', emptyOutDir: true, assetsInlineLimit: 10_000_000, rollupOptions: { input: 'shadesample.html' } },
});

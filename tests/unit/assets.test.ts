import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';
import { ENEMY_STANDIN, SCENE_STANDIN } from '../../src/ui/art/standin';
import { ACT_ART } from '../../src/ui/rooms';

// 絵をdata URLとして読み込む（PNGの幅と高さを見るため）
const FACES = import.meta.glob<string>('../../assets/faces/*.png', { eager: true, query: '?inline', import: 'default' });
const BUSTS = import.meta.glob<string>('../../assets/busts/*.png', { eager: true, query: '?inline', import: 'default' });
const ENEMIES = import.meta.glob<string>('../../assets/enemies/*.png', { eager: true, query: '?inline', import: 'default' });
const SCENE_FILES = import.meta.glob<string>('../../assets/scenes/*.png', { eager: true, query: '?inline', import: 'default' });
const ITEM_FILES = import.meta.glob<string>('../../assets/items/*.png', { eager: true, query: '?inline', import: 'default' });

/** PNGの幅と高さ（IHDRの中身） */
function pngSize(dataUrl: string): [number, number] {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1, dataUrl.indexOf(',') + 1 + 40));
  const u32 = (o: number): number => ((bin.charCodeAt(o) << 24) | (bin.charCodeAt(o + 1) << 16) | (bin.charCodeAt(o + 2) << 8) | bin.charCodeAt(o + 3)) >>> 0;
  return [u32(16), u32(20)];
}
const fileName = (path: string): string => path.split('/').pop() ?? '';

describe('用意された絵（assets/）', () => {
  it('顔の絵は、いる人物のidで、正方形で、48の整数倍', () => {
    const ids = new Set([...c.characters.map((x) => x.id), ...c.companions.map((x) => x.id), c.shop.id]);
    expect(Object.keys(FACES).length).toBeGreaterThan(0);
    for (const [path, url] of Object.entries(FACES)) {
      const f = fileName(path);
      const m = /^face_([a-z]+)\.png$/.exec(f);
      expect(m, f).not.toBeNull();
      expect(ids, f).toContain(m?.[1]);
      const [w, h] = pngSize(url);
      expect(w, f).toBe(h);
      expect(w % 48, f).toBe(0);
    }
  });

  it('胸から上の絵は256×288で、操作キャラ・仲間・店主の全員分がある', () => {
    const files = Object.keys(BUSTS).map(fileName).sort();
    for (const [p, url] of Object.entries(BUSTS)) expect(pngSize(url), p).toEqual([256, 288]);
    expect(files).toEqual([...c.characters, ...c.companions, c.shop].map((x) => `bust_${x.id}.png`).sort());
  });

  it('敵の絵は、データにある絵のidで1枚ずつ、縦横の比が2:3（倒れた絵 enemy_down_ は16:9）', () => {
    const sprites = new Set(c.enemies.map((e) => e.spriteId));
    for (const [path, url] of Object.entries(ENEMIES)) {
      const f = fileName(path);
      const m = /^enemy_(down_)?([a-z_]+)\.png$/.exec(f);
      expect(m, f).not.toBeNull();
      expect(sprites, f).toContain(m?.[2]);
      const [w, h] = pngSize(url);
      if (m?.[1]) expect(w * 9, f).toBe(h * 16);
      else expect(w * 3, f).toBe(h * 2);
    }
  });

  it('どの敵にも、立っている絵と倒れた絵がある', () => {
    const files = new Set(Object.keys(ENEMIES).map(fileName));
    for (const id of new Set(c.enemies.map((e) => e.spriteId))) {
      // 専用の絵を待っている敵は、今の絵で代わりにする（立っている絵と倒れた絵は、別々に届いてよい）
      for (const kind of ['enemy_', 'enemy_down_']) expect(files.has(`${kind}${id}.png`) || files.has(`${kind}${ENEMY_STANDIN[id]}.png`), kind + id).toBe(true);
    }
  });

  it('代わりの絵の一覧：左はデータで使っているid、右は用意された絵', () => {
    const sprites = new Set(c.enemies.map((e) => e.spriteId));
    for (const id of Object.keys(ENEMY_STANDIN)) expect(sprites, id).toContain(id);
    const used = JSON.stringify([c.events, c.locations, c.text.prologue]);
    const scenes = new Set(Object.keys(SCENE_FILES).map(fileName));
    for (const [id, now] of Object.entries(SCENE_STANDIN)) {
      expect(used, id).toContain(`"${id}"`);
      expect(scenes, id).toContain(`scene_${now}.png`);
    }
  });
});

describe('アイテムの仮の絵', () => {
  it('どの種類のアイテムにも16×16の絵がある', async () => {
    const { itemIconMap, materialIconMap } = await import('../../src/ui/art/icons');
    for (const item of c.items) {
      const map = itemIconMap(item.id, item.category);
      expect(map.length, item.id).toBe(16);
      expect(map.every((r) => r.length === 16), item.id).toBe(true);
      expect(map.join('').includes('k'), item.id).toBe(true);
    }
    expect(materialIconMap().join('').includes('k')).toBe(true);
  });

  it('場面の絵は512×288で、データで使う場面・店・拠点・プロローグ・重ね絵がそろっている', () => {
    const files = new Map(Object.entries(SCENE_FILES).map(([p, u]) => [fileName(p), u]));
    for (const [f, url] of files) expect(pngSize(url), f).toEqual([512, 288]);
    const used = new Set<string>([...c.locations.map((l) => l.sceneId), ...c.events.map((e) => e.sceneId), 'pawnshop', 'city_panorama']);
    used.delete('*');
    used.delete('safehouse');
    for (const id of [...used, 'safehouse_01', 'safehouse_02', 'safehouse_03', ...ACT_ART]) expect(files.has(`scene_${id}.png`), id).toBe(true);
    // 夜の絵を待っている場面（それまでは、昼の絵を暗くして使う）。届いたら、ここから消す
    for (const id of ['recordshop', 'firehouse', 'checkpoint', 'factory', 'partsroom', 'tireshop', 'yukiehouse', 'convenience']) {
      expect(files.has(`scene_${id}_night.png`), id).toBe(false);
      used.delete(id);
    }
    // ほかの場面と拠点には昼と夜の2枚がある。夜の絵には、昼の絵もある
    for (const id of [...used, 'safehouse_01', 'safehouse_02', 'safehouse_03']) expect(files.has(`scene_${id}_night.png`), `${id}_night`).toBe(true);
    for (const f of files.keys()) if (f.endsWith('_night.png')) expect(files.has(f.replace('_night', '')), f).toBe(true);
    for (const id of ['fire', 'blockade']) expect(files.has(`overlay_${id}.png`), id).toBe(true);
  });

  /** ディレクターの絵を待っているもの。それまでは仮の絵が出る */
  const WAITING: string[] = ['item_w_home_knife.png', 'item_x_grip.png', 'item_x_shoes.png', 'item_x_dictionary.png', 'item_x_prayer.png', 'item_x_armband.png'];
  it('アイテムと素材の絵は64×64で、（待っているもののほかは）すべてのアイテム・素材に1枚ずつある', () => {
    const files = Object.keys(ITEM_FILES).map(fileName).sort();
    for (const [p, url] of Object.entries(ITEM_FILES)) expect(pngSize(url), p).toEqual([64, 64]);
    const want = [...c.items.map((i) => `item_${i.id}.png`), ...c.materials.map((m) => `material_${m.id}.png`)];
    expect(want).toEqual(expect.arrayContaining([...files, ...WAITING]));
    expect(files).toEqual(want.filter((x) => files.includes(x) || !WAITING.includes(x)).sort());
  });
});

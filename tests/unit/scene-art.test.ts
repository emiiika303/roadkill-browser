import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';
import { INDOOR_SCENES } from '../../src/core/scenes';
import { applyTone, dimDay, FIRE_AT, hideSkyBody, isDark, lightsOut, SKY_BODY, skyAround, skyBottom, toneFor } from '../../src/ui/art/sceneArt';

describe('用意された場面の絵の組み立て', () => {
  it('夜は夕方より暗く、停電の夜はもっと暗い。昼と、明かりのついた屋内は暗くしない', () => {
    const top = (id: string, p: '昼' | '夕' | '夜', b: boolean): number => toneFor(id, p, b)?.top ?? 0;
    expect(top('residential', '昼', true)).toBe(0);
    expect(top('residential', '夕', false)).toBeGreaterThan(0);
    expect(top('residential', '夜', false)).toBeGreaterThan(top('residential', '夕', false));
    expect(top('residential', '夜', true)).toBeGreaterThan(top('residential', '夜', false));
    expect(top('ward', '夜', false)).toBe(0);
    expect(top('ward', '夜', true)).toBeGreaterThan(0);
  });

  it('夜の絵がない場面は、昼の絵を暗くして使う。挿絵と拠点のコマンドの画面は変えない', () => {
    expect(dimDay('recordshop', '夜', false)).not.toBeNull();
    expect(dimDay('recordshop', '夜', true)).toBeNull();
    expect(dimDay('recordshop', '昼', false)).toBeNull();
    expect(dimDay('act_rest', '夜', false)).toBeNull();
    expect(dimDay('ev_levelup', '夜', false)).toBeNull();
  });

  it('網点は白い部分だけに打ち、線と線のとなりは変えない', () => {
    const w = 32;
    const cells = new Uint8Array(w * w);
    for (let y = 0; y < w; y++) cells[y * w + 16] = 1;
    const out = applyTone(cells, w, w, { top: 1, bottom: 1 });
    expect(out[5 * w + 16]).toBe(1);
    expect(out[5 * w + 15]).toBe(0);
    expect(out[5 * w + 17]).toBe(0);
    expect(out[5 * w + 4]).toBe(1);
    expect(cells[5 * w + 4]).toBe(0);
  });

  it('空の下の端：細い線は通り抜け、太い物で止まる。黒い絵は夜の絵とみなす', () => {
    const w = 16;
    const cells = new Uint8Array(w * 40);
    for (let x = 0; x < w; x++) {
      cells[5 * w + x] = 1;
      for (let y = 20; y < 40; y++) cells[y * w + x] = 1;
    }
    expect(skyBottom(cells, w, 8, 40)).toBe(20);
    expect(isDark(cells)).toBe(false);
    expect(isDark(new Uint8Array(100).fill(1))).toBe(true);
  });

  it('屋外の場面には、遠くの火災の位置が決まっている', () => {
    const outdoor = new Set([...c.locations, ...c.events].map((x) => x.sceneId).filter((id) => id !== '*' && !INDOOR_SCENES.has(id)));
    for (const id of outdoor) expect(FIRE_AT[id], id).toBeDefined();
  });

  it('雨の回は、太陽と月の範囲だけを空の色で塗る。太陽のない絵は変えない', () => {
    const w = 512;
    const [x, y, bw, bh] = SKY_BODY['hospital']!;
    const cells = new Uint8Array(w * 288).fill(1);
    hideSkyBody(cells, w, 'residential', 0);
    expect(cells.every((v) => v === 1)).toBe(true);
    hideSkyBody(cells, w, 'hospital', 0);
    expect(cells[y * w + x]).toBe(0);
    expect(cells[(y + bh - 1) * w + x + bw - 1]).toBe(0);
    expect(cells[y * w + x - 1]).toBe(1);
    expect(cells.reduce((n, v) => n + (v === 0 ? 1 : 0), 0)).toBe(bw * bh);
  });

  it('月や太陽を隠す色は、まわりの空の色に合わせる', () => {
    const w = 512;
    const [x, y] = SKY_BODY['hospital']!;
    const cells = new Uint8Array(w * 288);
    expect(skyAround(cells, w, 'hospital')).toBe(0);
    cells.fill(1);
    cells[y * w + x] = 0;
    expect(skyAround(cells, w, 'hospital')).toBe(1);
    expect(skyAround(cells, w, 'residential')).toBe(0);
  });

  it('停電の夜は、白く塗られた面の内側だけを黒くする。細い線と、月の範囲は残す', () => {
    const w = 32;
    const cells = new Uint8Array(w * w).fill(1);
    for (let y = 4; y < 12; y++) for (let x = 4; x < 12; x++) cells[y * w + x] = 0; // 窓
    for (let y = 4; y < 12; y++) for (let x = 20; x < 28; x++) cells[y * w + x] = 0; // 月
    for (let x = 0; x < w; x++) cells[20 * w + x] = 0; // 線
    const out = lightsOut(cells, w, w, [[19, 3, 10, 10]]);
    expect(out[8 * w + 8]).toBe(1);
    expect(out[4 * w + 8]).toBe(0);
    expect(out[8 * w + 24]).toBe(0);
    expect(out[20 * w + 10]).toBe(0);
    expect(cells[8 * w + 8]).toBe(0);
  });
});

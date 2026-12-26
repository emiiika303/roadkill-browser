/** 拠点とエリアのタイル：短い名前と、選ぶ前に知りたいこと（時間・絶望値・必要な物・できないわけ） */
import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';
import { availableQuestStages, BARRICADE_MAX, exploreDespair, newRun, restDespair, step, travelCost } from '../../src/core/engine';
import type { RunState } from '../../src/core/types';
import { CMD_ICONS, iconRows, iconSvg } from '../../src/ui/art/cmdIcons';
import { ROOMS } from '../../src/ui/rooms';
import { legalCommands, pickCommand } from '../../src/devtools/sim';
import { Rng } from '../../src/core/rng';
import { areaTiles, choiceTiles, homeButton, levelTiles, roomMark, roomTiles, shopTiles, type Tile } from '../../src/ui/tiles';
import { foundRun } from './fixtures';

function base(patch: (s: RunState) => void = () => {}): RunState {
  const s = structuredClone(step(foundRun(c, 'aoi', 'aoi_a', 11), { type: 'begin' }, c));
  s.notices = [];
  s.phase = 'hub';
  s.locationId = 'base';
  patch(s);
  return s;
}
const area = (id: string, patch: (s: RunState) => void = () => {}): RunState =>
  base((s) => {
    s.phase = 'area';
    s.locationId = id;
    patch(s);
  });
const tile = (ts: Tile[], label: string): Tile => {
  const t = ts.find((x) => x.label.startsWith(label));
  if (!t) throw new Error(`${label}がない：${ts.map((x) => x.label).join('・')}`);
  return t;
};
const bleed = (s: RunState): void => {
  s.player.conditions.push({ id: 'bleeding', rests: 0 });
};

describe('アイコン', () => {
  it('どれも16×16で、空ではなく、同じ絵はない', () => {
    for (const id of CMD_ICONS) {
      const rows = iconRows(id);
      expect(rows, id).toHaveLength(16);
      for (const r of rows) expect(r, id).toMatch(/^[#.]{16}$/);
      expect(iconSvg(id)).toContain('d="M');
    }
    expect(new Set(CMD_ICONS.map((id) => iconRows(id).join())).size).toBe(CMD_ICONS.length);
  });
});

describe('拠点のタイル', () => {
  it('部屋ごとに中身が変わる', () => {
    const s = base();
    expect(roomTiles(s, c, 'living').map((t) => t.label)).toEqual(['脱出計画', '休む', 'ニュース', '仲間']);
    expect(roomTiles(s, c, 'back').map((t) => t.label)).toEqual(['作業台', '料理', '入浴', '物置', `補強 0/${BARRICADE_MAX}`]);
    expect(roomTiles(s, c, 'garage').map((t) => t.label)).toEqual(['車を直す', '車の改造', '脱出']);
  });

  it('時間と絶望値、必要な物が書いてある', () => {
    const s = base();
    expect(tile(roomTiles(s, c, 'living'), '休む').sub).toEqual([`6時間・絶望+${restDespair(s)}`, '危なさ：低い']);
    expect(tile(roomTiles(s, c, 'living'), 'ニュース').sub).toEqual(['30分・絶望+1']);
    s.materials = { wood: 2, nails: 1 };
    const b = tile(roomTiles(s, c, 'back'), '補強');
    expect(b.sub[0]).toBe('60分・絶望+2');
    expect(b.sub[1]).toContain('木材2');
    expect(b.disabled).toBe(false);
    s.materials = {};
    expect(tile(roomTiles(s, c, 'back'), '補強')).toMatchObject({ disabled: true });
    expect(tile(roomTiles(s, c, 'back'), '補強').sub[0]).toMatch(/木材2.*が必要/);
  });

  it('失血していると「傷口を縛る」がいちばん上に出て、休めない', () => {
    const s = base(bleed);
    const ts = roomTiles(s, c, 'living');
    expect(ts[0]).toMatchObject({ label: '傷口を縛る', wide: true, primary: true, run: { cmd: { type: 'baseAction', action: 'tend' } } });
    expect(tile(ts, '休む')).toMatchObject({ disabled: true, sub: ['失血で眠れない'] });
    expect(ts.filter((t) => t.primary)).toHaveLength(1);
    expect(roomMark(s, c, 'living')).toBe(true);
  });

  it('脱出は、車が直るまで押せない目標として見えている', () => {
    const s = base();
    expect(tile(roomTiles(s, c, 'garage'), '脱出')).toMatchObject({ disabled: true, sub: ['修理が必要'] });
    expect(roomMark(s, c, 'garage')).toBe(false);
    s.parts = c.parts.map((p) => p.id);
    expect(tile(roomTiles(s, c, 'garage'), '車を直す')).toMatchObject({ primary: true, disabled: false });
    expect(roomMark(s, c, 'garage')).toBe(true);
    s.vehicle.repaired = true;
    expect(tile(roomTiles(s, c, 'garage'), '脱出')).toMatchObject({ disabled: false, primary: true });
  });

  it('押せる・押せないが、実際にできることと合っている', () => {
    const states = [base(), base(bleed), base((s) => void (s.materials = { wood: 9, nails: 9 })), base((s) => void s.base.used.push('bath', 'news')), base((s) => void (s.parts = c.parts.map((p) => p.id)))];
    for (const s of states)
      for (const r of ROOMS)
        for (const t of roomTiles(s, c, r)) {
          if (!('cmd' in t.run)) continue;
          const { cmd } = t.run;
          if (t.disabled) expect(() => step(s, cmd, c), t.label).toThrow();
          else expect(() => step(s, cmd, c), t.label).not.toThrow();
        }
  });
});

describe('エリアのタイル', () => {
  it('探索と活路だけ。商店街には質店も出る。移動と拠点に戻るは出ない', () => {
    expect(areaTiles(area('residential'), c).map((t) => t.icon)).toEqual(['search', 'flag']);
    expect(areaTiles(area('shopping'), c).map((t) => t.icon)).toEqual(['search', 'flag', 'shop']);
  });

  it('探索には、時間と絶望値が書いてある', () => {
    const s = area('residential');
    expect(areaTiles(s, c)[0]).toMatchObject({ sub: [`30分・絶望+${exploreDespair(s)}`], run: { cmd: { type: 'explore' } } });
  });

  it('ここに行き先が1つあれば直接向かい、なければ一覧を開く', () => {
    const all = area('residential');
    const stages = availableQuestStages(all, c);
    const count = (id: string): number => stages.filter((x) => x.stage.area === id).length;
    const one = stages.find((x) => count(x.stage.area) === 1)!;
    expect(areaTiles(area(one.stage.area), c)[1]).toMatchObject({ primary: true, run: { cmd: { type: 'questDepart', questId: one.questId, stageId: one.stage.id } } });
    const none = c.locations.find((l) => l.kind === 'area' && count(l.id) === 0)!;
    expect(areaTiles(area(none.id), c)[1]).toMatchObject({ label: '活路', run: { panel: 'quest' } });
  });

  it('始めたばかりの周では、まだ活路は見えない', () => {
    const s = structuredClone(newRun(c, 'aoi', 'aoi_a', 11));
    s.phase = 'area';
    s.locationId = 'residential';
    expect(areaTiles(s, c)[1]).toMatchObject({ sub: ['まだ見えない'], run: { panel: 'quest' } });
  });
});

describe('地図の「拠点へ帰る」', () => {
  it('拠点では出ない。外では、時間と絶望値が出る', () => {
    expect(homeButton(base(), c)).toBeNull();
    const s = area('school');
    const cost = travelCost(s, c, 'base')!;
    expect(homeButton(s, c)).toEqual({ ok: true, sub: `${cost.minutes}分・絶望+${cost.despair}` });
  });
});

describe('画面での呼び名', () => {
  it('タイルに「依頼」「クエスト」「サブ」は出ない', () => {
    const ts = [...ROOMS.flatMap((r) => roomTiles(base(), c, r)), ...c.locations.filter((l) => l.kind === 'area').flatMap((l) => areaTiles(area(l.id), c))];
    for (const t of ts) expect([t.label, ...t.sub].join()).not.toMatch(/依頼|クエスト|サブ|本編/);
  });
});

describe('出来事・活路の選択肢のタイル', () => {
  it('遊んで出会う場面のどれでも、押せる・押せないが実際と合い、判定には成功率、いる物には名前が出る', () => {
    const icons = new Set<string>();
    let seen = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const r = new Rng(seed + 99);
      let s = newRun(c, 'aoi', 'aoi_a', seed);
      for (let i = 0; i < 500 && !s.outcome; i++) {
        const cmd = pickCommand(s, c, legalCommands(s, c, r, 'questSub'), r, 'questSub');
        if (!cmd) break;
        s = step(s, cmd, c);
        if (s.phase !== 'event' || s.event?.result) continue;
        const ts = choiceTiles(s, c);
        expect(new Set(ts.map((t) => t.key)).size).toBe(ts.length);
        for (const t of ts) {
          seen++;
          icons.add(t.icon!);
          if (t.icon === 'dice') expect(t.sub[0]).toMatch(/^(筋力|敏捷|知力|感覚|意志|魅力)・成功率\d+%$/);
          if (t.icon === 'key') expect(t.sub[0]).toMatch(t.disabled ? /^要：[^［］]+$/ : /^✓ [^［］]+$/);
          if ('cmd' in t.run && t.disabled) {
            const { cmd: choose } = t.run;
            expect(() => step(s, choose, c), t.label).toThrow();
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(50);
    expect([...icons]).toEqual(expect.arrayContaining(['dice', 'step']));
  });
});

describe('レベルアップのタイル', () => {
  it('特性・能力値6つ・回復2つが出て、選ぶと1回ぶん減る。上限の能力値は押せない', () => {
    const s = area('residential', (x) => {
      x.player.level = 2;
      x.player.pendingLevelUps = 1;
      x.player.hp = 5;
      x.player.stats.STR = 10;
    });
    const ts = levelTiles(s, c);
    expect(ts.filter((t) => t.key?.startsWith('stat:'))).toHaveLength(6);
    expect(ts.filter((t) => t.half).map((t) => t.icon)).toEqual(['heart', 'mind']);
    expect(ts.some((t) => t.icon === 'star')).toBe(true);
    expect(tile(ts, '筋力')).toMatchObject({ disabled: true, sub: ['いま 10/10（上限）'] });
    for (const t of ts.filter((x) => !x.disabled)) if ('cmd' in t.run) expect(step(s, t.run.cmd, c).player.pendingLevelUps, t.label).toBe(0);
  });
});

describe('八木質店のタイル', () => {
  it('入ったところは「取引する」と「店を出る」だけ。貸しの数が出て、店を出られる', () => {
    const s = step(area('shopping', (x) => (x.shop.credit = 24)), { type: 'shop', action: 'enter' }, c);
    const ts = shopTiles(s);
    expect(ts.map((t) => t.label)).toEqual(['取引する', '店を出る']);
    expect(ts[0]).toMatchObject({ sub: ['帳面の貸し 24'], run: { panel: 'trade' } });
    const leave = ts[1]!.run;
    expect('cmd' in leave && step(s, leave.cmd, c).shop.inside).toBe(false);
  });
});

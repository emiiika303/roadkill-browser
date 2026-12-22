import { describe, expect, it } from 'vitest';
import { presentCompanions } from '../../src/core/companions';
import { CONTENT as c } from '../../src/core/content';
import { newRun, step } from '../../src/core/engine';
import type { Command, RunState } from '../../src/core/types';
import { ACT_ART, actScreen, ROOM_ART, ROOMS, roomText } from '../../src/ui/rooms';

function hub(patch: (s: RunState) => void = () => {}): RunState {
  const s = structuredClone(step(newRun(c, 'aoi', 'aoi_a', 11), { type: 'begin' }, c));
  s.notices = [];
  s.phase = 'hub';
  s.locationId = 'base';
  patch(s);
  return s;
}
const run = (s: RunState, cmd: Command) => {
  const after = step(s, cmd, c);
  return { after, screen: actScreen(cmd, after, c) };
};

describe('拠点の部屋', () => {
  it('部屋ごとに、名前・説明・絵がある', () => {
    for (const r of ROOMS) {
      expect(c.text.safehouse.rooms[r].name).not.toBe('');
      expect(roomText(hub(), c, r)).not.toBe('');
      expect(ROOM_ART[r]).toMatch(/^safehouse_0\d$/);
    }
  });

  it('ガレージの説明は、部品がそろったとき・車が直ったときに変わる', () => {
    const texts = [hub(), hub((s) => (s.parts = c.parts.map((p) => p.id))), hub((s) => (s.vehicle.repaired = true))].map((s) => roomText(s, c, 'garage'));
    expect(new Set(texts).size).toBe(3);
  });
});

describe('コマンドごとの専用の画面', () => {
  it('休む・料理・入浴・バリケードは、それぞれの絵と、変わったことを出す', () => {
    const s = hub((x) => (x.materials = { ...x.materials, wood: 3, nails: 3 }));
    const cases: [Command, string, string][] = [
      [{ type: 'rest' }, 'act_rest', 'living'],
      [{ type: 'baseAction', action: 'cook' }, 'act_cook', 'back'],
      [{ type: 'baseAction', action: 'bath' }, 'act_bath', 'back'],
      [{ type: 'baseAction', action: 'barricade' }, 'act_barricade', 'back'],
    ];
    for (const [cmd, art, room] of cases) {
      const { after, screen } = run(s, cmd);
      expect(screen?.art).toBe(art);
      expect(ACT_ART).toContain(screen?.art);
      expect(screen?.room).toBe(room);
      expect(screen?.result).toEqual(after.lastResult);
      expect(screen?.next).toBe('room');
    }
  });

  it('ニュースの絵は、いつも・停電・報道停止で変わる', () => {
    const news = (wc: string[]) => run(hub((s) => (s.worldChanges = wc)), { type: 'baseAction', action: 'news' }).screen?.art;
    expect(news([])).toBe('act_news_tv');
    expect(news(['WC01'])).toBe('act_news_radio');
    expect(news(['WC01', 'WC04'])).toBe('act_news_static');
  });

  it('仲間と話すと、見出しが仲間の名前になり、本文に名前をくり返さない', () => {
    const s = hub((x) => x.companions.push({ id: 'chizuru', status: 'with', trust: 40, fear: 0, talked: false, shortCount: 0, spoken: [], uses: 0 } as unknown as RunState['companions'][number]));
    expect(presentCompanions(s)).toHaveLength(1);
    const { after, screen } = run(s, { type: 'talk', companionId: 'chizuru' });
    expect(screen?.title).toBe('千鶴');
    expect(screen?.companionId).toBe('chizuru');
    expect(after.lastResult?.text).toContain('［千鶴］');
    expect(screen?.result.text).not.toContain('［千鶴］');
  });

  it('休んでいて襲われたら、専用の画面のあとで戦闘になる', () => {
    let found = null;
    for (let i = 0; i < 60 && !found; i++) {
      const s = hub((x) => (x.despair = 80));
      s.rng = step(newRun(c, 'aoi', 'aoi_a', 100 + i), { type: 'begin' }, c).rng;
      const r = run(s, { type: 'rest' });
      if (r.after.phase === 'combat') found = r.screen;
    }
    expect(found?.next).toBe('combat');
    expect(found?.art).toBe('act_rest');
  });

  it('専用の画面がない操作では出さない。画面を作っても、状態は変わらない', () => {
    const s = hub();
    const cmd: Command = { type: 'rest' };
    const after = step(s, cmd, c);
    const copy = structuredClone(after);
    actScreen(cmd, after, c);
    expect(after).toEqual(copy);
    expect(actScreen({ type: 'travel', to: 'residential' }, after, c)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { canBaseAction, canRest, newRun, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import { addCondition } from '../../src/core/rules';
import { legalCommands, pickCommand, simulate } from '../../src/devtools/sim';
import { validate } from '../../scripts/validate-data.mjs';

describe('データ検証（T13・T19）', () => {
  it('data/ にエラーがない', () => {
    const root = new URL('../../data/', import.meta.url).pathname;
    const { errors } = validate(root) as { errors: string[] };
    expect(errors).toEqual([]);
  });
});

describe('自動周回シミュレーション（GDD 20.2）', () => {
  const chars = CONTENT.characters.filter((ch) => ch.available).flatMap((ch) => ch.traitSets.map((t) => [ch.id, t.id] as const));

  it('ランダム方針で全キャラを回しても、エラー・進行不能がない', () => {
    for (let seed = 1; seed <= 96; seed++) {
      const [ch, set] = chars[seed % chars.length]!;
      const r = simulate(CONTENT, seed, 'random', ch, set, 6000);
      expect(r.outcome, `${set} seed ${seed}: ${r.error ?? ''}`).not.toBe('error');
      expect(r.outcome, `${set} seed ${seed}`).not.toBe('stuck');
    }
  });

  it('休めない拠点でも、必ず次にできることがある：失血なら縛れて、そのあと休めるか、感染している。時間は30分きざみ', () => {
    let bled = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const [ch, set] = chars[seed % chars.length]!;
      const policy = seed % 2 ? 'random' : 'questSub';
      let s = newRun(CONTENT, ch, set, seed * 101);
      const rng = new Rng(seed);
      for (let i = 0; i < 3000 && s.phase !== 'result'; i++) {
        // 失血はまれなので、ときどきこちらで足す
        if (s.phase === 'hub' && rng.next() < 0.05) addCondition({ s, c: CONTENT, rng, changes: [] }, 'bleeding');
        if (s.phase === 'hub' && !canRest(s, CONTENT).ok) {
          const bleeding = s.player.conditions.some((x) => x.id === 'bleeding');
          expect(bleeding || s.player.infection !== null).toBe(true);
          if (bleeding) {
            bled++;
            expect(canBaseAction(s, CONTENT, 'tend').ok).toBe(true);
          }
        }
        const cmd = pickCommand(s, CONTENT, legalCommands(s, CONTENT, rng, policy), rng, policy);
        if (!cmd) throw new Error('手詰まり');
        const next = step(s, cmd, CONTENT);
        const spent = next.clock - s.clock;
        if (cmd.type === 'rest') expect(spent).toBe(360);
        // 移動（と、移動してから始まる場面）のほかは、30分か60分だけ。修理で部品が合わなかった時は、もう30分かかる
        else if (cmd.type !== 'travel' && cmd.type !== 'questDepart') expect([0, 30, 60, ...(cmd.type === 'repair' ? [90] : [])], `${seed} ${JSON.stringify(cmd)}`).toContain(spent);
        s = next;
      }
    }
    expect(bled).toBeGreaterThan(10);
  });

  it('クエスト方針では、全キャラが最後まで遊べて、どのキャラも脱出できることがある', () => {
    const clears: Record<string, number> = {};
    for (let seed = 1; seed <= 160; seed++) {
      const [ch, set] = chars[seed % chars.length]!;
      const r = simulate(CONTENT, seed * 7919, 'questSub', ch, set, 8000);
      expect(r.outcome, `${set} seed ${seed}: ${r.error ?? ''}`).not.toBe('error');
      expect(r.outcome, `${set} seed ${seed}`).not.toBe('stuck');
      expect(r.outcome, `${set} seed ${seed}`).not.toBe('timeout');
      if (r.outcome === 'clear') clears[ch] = (clears[ch] ?? 0) + 1;
    }
    // 必敗のキャラがいない（GDD 20.2）
    for (const ch of CONTENT.characters.filter((x) => x.available)) expect(clears[ch.id] ?? 0, ch.id).toBeGreaterThan(0);
  }, 120000);
});

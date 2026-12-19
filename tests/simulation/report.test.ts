import { it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { type Policy, simulate } from '../../src/devtools/sim';

// npm run sim で、方針・キャラごとの結果をまとめて表示する（GDD 20.2）
it.runIf(import.meta.env['SIM_REPORT'] as string | undefined)('周回シミュレーションの集計', () => {
  const n = Number(import.meta.env['SIM_RUNS'] ?? 200);
  const chars = CONTENT.characters.flatMap((ch) => ch.traitSets.map((t) => [ch.id, t.id] as const));
  const policies: Policy[] = ['quest', 'questSub', 'random'];
  for (const policy of policies) {
    for (const [ch, set] of chars) {
      const tally: Record<string, number> = {};
      const routes: Record<string, number> = { normal: 0, special: 0, cost: 0 };
      let despairSum = 0;
      let clears = 0;
      let steps = 0;
      let parts = 0;
      for (let seed = 1; seed <= n; seed++) {
        const r = simulate(CONTENT, seed * 7919, policy, ch, set, 8000);
        const key = `${r.outcome}${r.endingId ? ':' + r.endingId : ''}`;
        tally[key] = (tally[key] ?? 0) + 1;
        for (const e of (r.questEndings ?? '').split(',')) if (e in routes) routes[e] = (routes[e] ?? 0) + 1;
        if (r.outcome === 'clear') {
          clears++;
          despairSum += r.despair;
        }
        parts += r.parts ?? 0;
        steps += r.steps;
        if (r.error) console.log(r.error);
      }
      console.log(
        `${policy.padEnd(8)} ${set.padEnd(9)} 脱出率 ${((clears / n) * 100).toFixed(0).padStart(3)}%  脱出時の絶望値 ${clears ? (despairSum / clears).toFixed(0) : '-'}  部品 平均${(parts / n).toFixed(1)}  手数 ${(steps / n).toFixed(0)}  ${JSON.stringify(tally)}  ルート${JSON.stringify(routes)}`,
      );
    }
  }
}, 600000);

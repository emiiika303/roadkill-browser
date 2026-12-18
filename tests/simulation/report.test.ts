import { it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { type Policy, simulate } from '../../src/devtools/sim';

// npm run sim で、方針・キャラごとの結果をまとめて表示する（GDD 20.2）
it.runIf(import.meta.env['SIM_REPORT'] as string | undefined)('周回シミュレーションの集計', () => {
  const n = Number(import.meta.env['SIM_RUNS'] ?? 200);
  const chars: [string, string][] = [['aoi', 'aoi_a'], ['aoi', 'aoi_b'], ['miho', 'miho_a'], ['miho', 'miho_b']];
  const policies: Policy[] = ['quest', 'questSub', 'random'];
  for (const policy of policies) {
    for (const [ch, set] of chars) {
      const tally: Record<string, number> = {};
      let despairSum = 0;
      let clears = 0;
      let steps = 0;
      for (let seed = 1; seed <= n; seed++) {
        const r = simulate(CONTENT, seed * 7919, policy, ch, set, 4000);
        const key = `${r.outcome}${r.endingId ? ':' + r.endingId : ''}${r.questEnding ? '/' + r.questEnding : ''}`;
        tally[key] = (tally[key] ?? 0) + 1;
        if (r.outcome === 'clear') {
          clears++;
          despairSum += r.despair;
        }
        steps += r.steps;
        if (r.error) console.log(r.error);
      }
      console.log(
        `${policy.padEnd(8)} ${set.padEnd(7)} クリア率 ${((clears / n) * 100).toFixed(0)}%  クリア時の絶望値 平均${clears ? (despairSum / clears).toFixed(0) : '-'}  平均手数 ${(steps / n).toFixed(0)}  ${JSON.stringify(tally)}`,
      );
    }
  }
}, 120000);

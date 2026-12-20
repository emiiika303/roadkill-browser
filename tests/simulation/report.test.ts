import { it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { type Policy, simulate, simulateCampaign } from '../../src/devtools/sim';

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
      let infected = 0;
      let recruited = 0;
      let fragments = 0;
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
        if (r.infected) infected++;
        recruited += r.recruited ?? 0;
        fragments += r.fragments ?? 0;
        steps += r.steps;
        if (r.error) console.log(r.error);
      }
      console.log(
        `${policy.padEnd(8)} ${set.padEnd(9)} 脱出率 ${((clears / n) * 100).toFixed(0).padStart(3)}%  脱出時の絶望値 ${clears ? (despairSum / clears).toFixed(0) : '-'}  部品 平均${(parts / n).toFixed(1)}  感染 ${((infected / n) * 100).toFixed(0)}%  仲間 平均${(recruited / n).toFixed(1)}  断片 平均${(fragments / n).toFixed(1)}  手数 ${(steps / n).toFixed(0)}  ${JSON.stringify(tally)}  ルート${JSON.stringify(routes)}`,
      );
    }
  }
  // 周回：記録を引き継いで10回遊んだとき、記者の解放と記録者（ED05）に何回目で届くか
  const camp = Array.from({ length: 40 }, (_, i) => simulateCampaign(CONTENT, i + 1, 10));
  const avg = (xs: (number | null)[]): string => {
    const ok = xs.filter((x): x is number => x !== null);
    return `${ok.length}/${xs.length}（平均${ok.length ? (ok.reduce((a, b) => a + b, 0) / ok.length).toFixed(1) : '-'}回目）`;
  };
  console.log(`周回10回：記者の解放 ${avg(camp.map((x) => x.unlockedAt))}  記録者ED05 ${avg(camp.map((x) => x.trueEndAt))}`);
}, 1200000);

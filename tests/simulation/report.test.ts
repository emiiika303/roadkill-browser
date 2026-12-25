import { it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { START_CLOCK } from '../../src/core/engine';
import { type Policy, simulate, simulateCampaign } from '../../src/devtools/sim';

// npm run sim で、方針・キャラごとの結果をまとめて表示する（GDD 20.2）
it.runIf(import.meta.env['SIM_REPORT'] as string | undefined)('周回シミュレーションの集計', () => {
  const n = Number(import.meta.env['SIM_RUNS'] ?? 200);
  const chars = CONTENT.characters.flatMap((ch) => ch.traitSets.map((t) => [ch.id, t.id] as const));
  const policies: Policy[] = ['quest', 'questSub', 'random'];
  // SIM_PART="1/4" のように書くと、全体を4つに分けた1つめだけを走らせる（同時に4つ走らせて速くするため）
  const [part, of] = String(import.meta.env['SIM_PART'] ?? '1/1').split('/').map(Number) as [number, number];
  for (const policy of policies) {
    const all = { n: 0, clear: 0, sick: 0, battles: 0, crafted: 0, explores: 0, days: 0 };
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
        if (seed % of !== part - 1) continue;
        const r = simulate(CONTENT, seed * 7919, policy, ch, set, 8000);
        const key = `${r.outcome}${r.endingId ? ':' + r.endingId : ''}`;
        tally[key] = (tally[key] ?? 0) + 1;
        for (const e of (r.questEndings ?? '').split(',')) if (e in routes) routes[e] = (routes[e] ?? 0) + 1;
        if (r.outcome === 'clear') {
          clears++;
          despairSum += r.despair;
        }
        const st = r.final?.stats;
        all.n++;
        if (r.outcome === 'clear') all.clear++;
        // 感染で終わった：発症した（ED07）
        if (r.endingId === 'ED07') all.sick++;
        all.battles += st?.battles ?? 0;
        all.crafted += st?.crafted ?? 0;
        all.explores += st?.explores ?? 0;
        all.days += ((r.final?.clock ?? 0) - START_CLOCK) / 1440;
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
    // 方針ごとのまとめ（難しさを比べるときは、この行を見る）
    console.log(`まとめ ${policy} ${JSON.stringify(all)}`);
    console.log(`　脱出率 ${((all.clear / all.n) * 100).toFixed(1)}%  感染で終わった ${((all.sick / all.n) * 100).toFixed(1)}%  戦闘 ${(all.battles / all.n).toFixed(1)}回  探索 ${(all.explores / all.n).toFixed(1)}回  作った物 ${(all.crafted / all.n).toFixed(1)}個  生きのびた ${(all.days / all.n).toFixed(1)}日`);
  }
  if (of > 1) return;
  // 周回：記録を引き継いで10回遊んだとき、記者の解放と記録者（ED05）に何回目で届くか
  const camp = Array.from({ length: 40 }, (_, i) => simulateCampaign(CONTENT, i + 1, 10));
  const avg = (xs: (number | null)[]): string => {
    const ok = xs.filter((x): x is number => x !== null);
    return `${ok.length}/${xs.length}（平均${ok.length ? (ok.reduce((a, b) => a + b, 0) / ok.length).toFixed(1) : '-'}回目）`;
  };
  console.log(`周回10回：記者の解放 ${avg(camp.map((x) => x.unlockedAt))}  記録者ED05 ${avg(camp.map((x) => x.trueEndAt))}`);
}, 1200000);

import type { MealDef } from '../core/types';

/** 上の欄と人物の画面に出す、料理の効き目の文（純粋な関数。GDD C97） */

/** 「雑炊 あと4時間半」 */
export function mealText(m: MealDef & { left: number }): string {
  const h = Math.floor(m.left / 60);
  const rest = m.left % 60;
  return `${m.label} あと${h ? `${h}時間${rest >= 30 ? '半' : ''}` : `${rest}分`}`;
}

/** 食べる前に出す知らせ。もう何か効いていれば、入れかわる */
export function swapText(now: MealDef | null, next: MealDef | undefined): string {
  return now && next ? `（いまの「${now.label}」と入れかわる）` : '';
}

export function mealEffectText(m: MealDef): string {
  const base = {
    endure: `倒れる一撃を、1回だけ体力${m.value}でこらえる`,
    ap: `戦闘のAP+${m.value}`,
    mindGuard: `精神力の減りが、毎回${m.value}少ない`,
    power: `攻撃のダメージ+${m.value}`,
  }[m.effect];
  return m.smell ? `${base}。匂いで、気配が増える時に${m.smell}多く増える` : base;
}

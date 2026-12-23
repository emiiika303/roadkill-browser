/**
 * サイコロのウィンドウ（イベントの選択肢と車の修理）。
 * 出目はエンジンがもう決めている。ここでは回して止めて見せるだけで、止めるタイミングで目は変わらない。
 */
import { judgeRoll } from '../core/rules';
import type { CheckResult, RollView } from '../core/types';
import { INK } from './art/ink';
import { sfx } from './audio/sound';
import { settings } from './settings';

const FACES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export const RESULT_LABEL: Record<CheckResult, string> = { success: '成功', partial: 'かろうじて成功', failure: '失敗' };

/** それぞれの目が出たときの結果（1〜10の順） */
export function faceResults(mod: number, target: number): CheckResult[] {
  return FACES.map((n) => judgeRoll(n, mod, target));
}

/** 「6以上で成功」。成功する目がなければ、かろうじて成功する目を書く */
export function needText(mod: number, target: number): string {
  const faces = faceResults(mod, target);
  const range = (r: CheckResult): string => {
    const from = faces.indexOf(r) + 1;
    return from === 10 ? '10だけ' : `${from}以上`;
  };
  if (faces.includes('success')) return `${range('success')}で成功`;
  if (faces.includes('partial')) return `${range('partial')}で、かろうじて成功`;
  return '成功する目はない';
}

/** 「7 ＋ 5 ＝ 12（目標 11）」 */
export function sumText(roll: number, mod: number, target: number): string {
  if (roll === 1) return '1の目は、必ず失敗';
  return `${roll} ${mod < 0 ? '−' : '＋'} ${Math.abs(mod)} ＝ ${roll + mod}（目標 ${target}）`;
}

/** 回っているあいだに見せる数字の順番（決まった並び。ゲームの乱数は使わない） */
const SPIN = [7, 2, 9, 4, 10, 3, 8, 1, 6, 5] as const;
/** 止まるまでの、数字が変わる間（ミリ秒） */
const SLOW = [80, 120, 170, 240] as const;

// ---------------------------------------------------------------- サイコロの絵（48×48ドット）
const SIZE = 48;
type Pt = readonly [number, number];
const BODY: Pt[] = [[24, 2], [45, 19], [45, 29], [24, 46], [3, 29], [3, 19]];
const FACE: Pt[] = [[24, 2], [38, 28], [24, 36], [10, 28]];
const LEFT: Pt[] = [[24, 2], [10, 28], [3, 29], [3, 19]];
const RIGHT: Pt[] = [[24, 2], [45, 19], [45, 29], [38, 28]];

const inside = (poly: Pt[], x: number, y: number): boolean => {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i] as Pt;
    const [bx, by] = poly[j] as Pt;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on;
  }
  return on;
};
/** 面の番号（0＝外側）。となりと番号が違うところが、稜線になる */
const partAt = (x: number, y: number): number => {
  if (!inside(BODY, x, y)) return 0;
  if (inside(FACE, x, y)) return 1;
  if (inside(LEFT, x, y)) return 2;
  if (inside(RIGHT, x, y)) return 3;
  return x < 24 ? 4 : 5;
};
const TONE = ['', INK.paper, INK.light, INK.shade, INK.shade, INK.ink] as const;

function drawDie(g: CanvasRenderingContext2D, turn: number): void {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const part = (px: number, py: number): number => {
    const x = px + 0.5 - 24;
    const y = py + 0.5 - 24;
    return partAt(x * cos + y * sin + 24, -x * sin + y * cos + 24);
  };
  g.clearRect(0, 0, SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const p = part(x, y);
      if (!p) continue;
      const edge = [part(x - 1, y), part(x + 1, y), part(x, y - 1), part(x, y + 1)].some((q) => q < p);
      g.fillStyle = edge ? INK.ink : (TONE[p] ?? INK.ink);
      g.fillRect(x, y, 1, 1);
    }
  }
}

// ---------------------------------------------------------------- ウィンドウ
export interface DiceView {
  roll: RollView;
  /** 選んだこと（「窓から確認する」など） */
  title: string;
  statName: string;
}

/** サイコロを出す。止まって「次へ」を押したら、閉じて done を呼ぶ */
export function openDice(host: HTMLElement, view: DiceView, signal: AbortSignal, done: () => void): void {
  const { mod, target, dice, helper } = view.roll;
  const faces = faceResults(mod, target);
  const el = document.createElement('dialog');
  el.className = 'dice';
  el.setAttribute('aria-label', `${view.statName}の判定`);
  el.innerHTML = `
    <div class="dice-head"><b></b><span></span></div>
    <p class="dice-need"></p>
    <div class="dice-stage"><div class="die"><canvas width="${SIZE}" height="${SIZE}" aria-hidden="true"></canvas><span class="die-num" aria-hidden="true"></span></div></div>
    <ol class="dice-faces" aria-hidden="true">${faces.map((r, i) => `<li class="${r}">${i + 1}</li>`).join('')}</ol>
    <p class="dice-legend" aria-hidden="true"><i class="success"></i>成功${faces.includes('partial') ? '<i class="partial"></i>かろうじて' : ''}<i class="failure"></i>失敗</p>
    <p class="dice-result" aria-live="assertive"><b></b><span></span></p>
    <button type="button" class="cmd primary dice-go"></button>`;
  const q = <T extends Element>(sel: string): T => el.querySelector(sel) as T;
  q<HTMLElement>('.dice-head b').textContent = `${view.statName}の判定`;
  q<HTMLElement>('.dice-head span').textContent = view.title;
  q<HTMLElement>('.dice-need').textContent = needText(mod, target);
  const g = q<HTMLCanvasElement>('canvas').getContext('2d');
  const dieEl = q<HTMLElement>('.die');
  const numEl = q<HTMLElement>('.die-num');
  const resultEl = q<HTMLElement>('.dice-result');
  const go = q<HTMLButtonElement>('.dice-go');
  const cells = Array.from(el.querySelectorAll<HTMLLIElement>('.dice-faces li'));

  /** 動きを出さない設定：回さずに「？」を出し、押したらすぐ目を見せる */
  const still = settings.fx === 'off' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let phase: 'spin' | 'slow' | 'stopped' = 'spin';
  let at = 0;
  let tick = 0;
  let timer: number | undefined;

  const show = (n: number | null, turn: number): void => {
    if (g) drawDie(g, turn);
    numEl.textContent = n === null ? '？' : String(n);
  };
  const spinStep = (): void => {
    tick++;
    show(SPIN[tick % SPIN.length] ?? 7, (tick % 8) * (Math.PI / 4));
  };
  const spin = (): void => {
    phase = 'spin';
    resultEl.className = 'dice-result';
    resultEl.querySelector('b')!.textContent = '';
    resultEl.querySelector('span')!.textContent = `出た目 ${mod < 0 ? '−' : '＋'} ${Math.abs(mod)} が ${target} 以上なら成功`;
    go.textContent = still ? 'サイコロを振る' : 'タップして止める';
    for (const li of cells) li.classList.remove('hit');
    dieEl.classList.remove('landed');
    dieEl.classList.toggle('rolling', !still);
    if (still) show(null, 0);
    else {
      spinStep();
      timer = window.setInterval(spinStep, 70);
    }
  };
  const land = (): void => {
    window.clearTimeout(timer);
    phase = 'stopped';
    const d = dice[at];
    if (!d) return;
    show(d.roll, 0);
    dieEl.classList.remove('rolling');
    if (!still) dieEl.classList.add('landed');
    cells[d.roll - 1]?.classList.add('hit');
    resultEl.className = `dice-result ${d.result}`;
    resultEl.querySelector('b')!.textContent = RESULT_LABEL[d.result];
    const more = at < dice.length - 1;
    resultEl.querySelector('span')!.textContent = more && helper ? `${helper}の助言で、もう一度だけ振れる` : sumText(d.roll, mod, target);
    go.textContent = more ? 'もう一度振る' : '次へ ▶';
    sfx.decide();
  };
  /** だんだん遅くなって止まる */
  const slowDown = (): void => {
    window.clearInterval(timer);
    if (still) {
      land();
      return;
    }
    phase = 'slow';
    dieEl.classList.remove('rolling');
    const others = SPIN.filter((n) => n !== dice[at]?.roll);
    let i = 0;
    const next = (): void => {
      const wait = SLOW[i];
      if (wait === undefined) {
        land();
        return;
      }
      show(others[(tick + i) % others.length] ?? 7, i % 2 ? Math.PI / 8 : -Math.PI / 8);
      sfx.move();
      i++;
      timer = window.setTimeout(next, wait);
    };
    next();
  };
  const close = (): void => {
    window.clearInterval(timer);
    window.clearTimeout(timer);
    signal.removeEventListener('abort', close);
    if (el.open) el.close();
    el.remove();
  };
  const advance = (): void => {
    // サイコロの絵を押すとボタンの選択が外れるので、戻しておく（続けてEnterでも進めるように）
    go.focus({ preventScroll: true });
    if (phase === 'spin') slowDown();
    else if (phase === 'slow') land();
    else if (at < dice.length - 1) {
      at++;
      sfx.decide();
      spin();
    } else {
      sfx.decide();
      close();
      done();
    }
  };

  // ウィンドウのどこを押しても進む（ボタンのクリックも、ここに上がってくる）
  el.addEventListener('click', advance);
  // Escでは閉じない（出目はもう決まっているので、取り消しにはならない）
  el.addEventListener('cancel', (e) => e.preventDefault());
  el.addEventListener('keydown', (e) => {
    // 選択肢を決めたキーを押したままでも、止まらないように
    if (e.repeat || e.key === 'Escape') {
      e.preventDefault();
      return;
    }
    if (/^z$/i.test(e.key)) advance();
  });
  signal.addEventListener('abort', close);
  host.appendChild(el);
  spin();
  el.showModal();
  go.focus({ preventScroll: true });
}

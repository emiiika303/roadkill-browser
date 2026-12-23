/**
 * 起動画面：ゲームを開いたとき、タイトルの前に1回だけ出す（GDD 4.1、C64）。
 * 「電源を入れる」を押すと液晶がつき、ロゴが降りる。押すのを待つのは、ブラウザが最初の操作まで音を出させないため。
 * 音が出せなくても、時間がくれば必ずタイトルへ進む。色は style.css の --g0〜--g3・--red を読む。
 */
import { playSound } from './audio/sound';
import { player } from './audio/output';
import { BOOT_H, BOOT_W, bootEnd, bootFrame, type BootFrame, bootLand, FIGURE, GLYPHS, LOGO, LOGO_SPLIT, LOGO_Y, pickOddity, TEXT_EDITION, TEXT_ODD, TEXT_YEAR, textWidth } from './bootTimeline';
import { settings } from './settings';

/** 押した直後の2回目のタップで、すぐ飛ばされないようにする（ミリ秒） */
const SKIP_GUARD = 400;
/** 音の準備がこれより遅れたら、その音は鳴らさない（ミリ秒） */
const LATE = 500;
const IGNORED_KEYS = new Set(['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

export function mountBoot(root: HTMLElement, seed: number, onDone: () => void, signal: AbortSignal): void {
  root.innerHTML = `
    <main class="boot" aria-label="起動画面">
      <canvas class="boot-lcd" width="${BOOT_W}" height="${BOOT_H}" aria-hidden="true"></canvas>
      <p class="visually-hidden" role="status"></p>
      <div class="boot-off">
        <button type="button" class="boot-power"><span aria-hidden="true">▶ </span>電源を入れる</button>
        <p>音が出ます</p>
      </div>
    </main>`;
  const el = root.querySelector<HTMLElement>('.boot');
  const canvas = root.querySelector<HTMLCanvasElement>('.boot-lcd');
  const off = root.querySelector<HTMLElement>('.boot-off');
  const button = root.querySelector<HTMLButtonElement>('.boot-power');
  const status = root.querySelector<HTMLElement>('[role="status"]');
  const g = canvas?.getContext('2d');
  if (!el || !canvas || !off || !button || !status || !g) {
    onDone();
    return;
  }

  const quiet = settings.fx === 'off' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const opts = { quiet, blink: settings.blink, oddity: pickOddity(seed, settings.jump, quiet) };
  const css = getComputedStyle(document.documentElement);
  const color = (name: string): string => css.getPropertyValue(name).trim();
  const tones = [color('--g0'), color('--g1'), color('--g2'), color('--g3')] as const;
  const red = color('--red');

  // 画面の細かさに合わせて、1ドットがそろった大きさになるように拡大する。
  // まん中の160×144を基準に、まわりの余りも同じドットで描く（ox・oy は余りの大きさ）
  let ox = 0;
  let oy = 0;
  const fit = (): void => {
    const dpr = window.devicePixelRatio || 1;
    const room = Math.min(window.innerWidth / BOOT_W, window.innerHeight / BOOT_H, 4);
    const px = Math.max(1, Math.floor(room * dpr)) / dpr;
    ox = Math.max(0, Math.ceil((window.innerWidth / px - BOOT_W) / 2));
    oy = Math.max(0, Math.ceil((window.innerHeight / px - BOOT_H) / 2));
    canvas.width = BOOT_W + ox * 2;
    canvas.height = BOOT_H + oy * 2;
    canvas.style.width = `${canvas.width * px}px`;
    canvas.style.height = `${canvas.height * px}px`;
    shown = '';
  };
  let shown = '';
  fit();
  window.addEventListener('resize', fit, { signal });

  const bitmap = (rows: readonly string[], x: number, y: number, from = 0, to = Number.POSITIVE_INFINITY, k = 1): void => {
    rows.forEach((row, ry) => {
      for (let rx = from; rx < Math.min(to, row.length); rx++) if (row[rx] === '#') g.fillRect(x + rx * k, y + ry * k, k, k);
    });
  };
  const text = (s: string, y: number): void => {
    let x = Math.floor((BOOT_W - textWidth(s)) / 2);
    for (const ch of s) {
      bitmap(GLYPHS[ch] ?? [], x, y);
      x += 6;
    }
  };
  const draw = (f: BootFrame): void => {
    el.style.backgroundColor = tones[f.tone];
    g.setTransform(1, 0, 0, 1, ox, oy);
    g.clearRect(-ox, -oy, canvas.width, canvas.height);
    if (f.band !== null) {
      g.fillStyle = tones[1];
      g.fillRect(-ox, f.band, canvas.width, 24);
    }
    if (f.oddity === 'figure') {
      g.fillStyle = red;
      bitmap(FIGURE, 60, LOGO_Y - 62, 0, Number.POSITIVE_INFINITY, 2);
    }
    if (f.logoY !== null) {
      const x = Math.floor((BOOT_W - (LOGO[0]?.length ?? 0)) / 2);
      g.fillStyle = tones[3];
      bitmap(LOGO, x, f.logoY, 0, LOGO_SPLIT);
      bitmap(LOGO, x, f.logoY + f.sag, LOGO_SPLIT);
    }
    if (f.oddity === 'words') {
      g.fillStyle = red;
      text(TEXT_ODD, LOGO_Y + 36);
      return;
    }
    g.fillStyle = tones[2];
    if (f.year) text(TEXT_YEAR, LOGO_Y + 24);
    if (f.edition) text(TEXT_EDITION, LOGO_Y + 36);
  };

  let startAt: number | null = null;
  let done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    window.clearTimeout(timer);
    onDone();
  };
  let timer = 0;

  /** at ミリ秒に鳴らす音。音の準備が間に合わなければ、鳴らさずに進む */
  const sounds = [
    { id: 'powerOn', at: 0, played: false },
    { id: 'boot', at: bootLand(quiet), played: false },
  ];
  const loop = (): void => {
    if (signal.aborted || done || startAt === null) return;
    const t = performance.now() - startAt;
    for (const s of sounds) {
      if (s.played || t < s.at) continue;
      if (t > s.at + LATE) s.played = true;
      else if (player.ready) {
        s.played = true;
        playSound(s.id);
      }
    }
    const f = bootFrame(t, { ...opts, margin: oy });
    const key = JSON.stringify(f);
    if (key !== shown) {
      shown = key;
      draw(f);
    }
    requestAnimationFrame(loop);
  };

  const powerOn = (): void => {
    if (startAt !== null) return;
    startAt = performance.now();
    off.remove();
    status.textContent = `ROADKILL ${TEXT_YEAR} ${TEXT_EDITION}`;
    // 描く処理が止まっていても、時間がくればタイトルへ進む
    timer = window.setTimeout(finish, bootEnd(quiet));
    loop();
  };
  const canSkip = (): boolean => startAt !== null && performance.now() - startAt > SKIP_GUARD;

  el.addEventListener('click', () => {
    if (startAt === null) powerOn();
    else if (canSkip()) finish();
  }, { signal });
  // キーは、押して離したところで飛ばす（押しっぱなしのキーが、次のタイトル画面で「決定」にならないように）
  let pressed: string | null = null;
  window.addEventListener('keydown', (e) => {
    if (IGNORED_KEYS.has(e.key) || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (startAt === null) {
      e.preventDefault();
      powerOn();
    } else pressed = e.key;
  }, { signal });
  window.addEventListener('keyup', (e) => {
    if (pressed === e.key && canSkip()) finish();
    pressed = null;
  }, { signal });
  signal.addEventListener('abort', () => window.clearTimeout(timer));

  button.focus({ preventScroll: true });
}

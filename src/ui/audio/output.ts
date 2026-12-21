/**
 * 音の出口（ブラウザの Web Audio）。BGMと効果音は別々の音量を通って、スピーカーへ出る。
 * ブラウザの決まりに合わせ、最初の操作（タップ・キー）のあとに音を出し始める（GDD 4.3）。
 * BGMと効果音は新しい8bit音源（src/sound/）が鳴らす。雨音とラジオはこれまでどおり musicBus を通る。
 */
import { SoundPlayer } from '../../sound/player';

/** 音量の段階（0〜5）。0は消音 */
export const LEVEL_MAX = 5;
const LEVEL_GAIN = [0, 0.12, 0.25, 0.45, 0.7, 1] as const;
/** BGMは効果音より控えめにする */
const MUSIC_SCALE = 0.55;
/** 効果音は段階3で、これまでの音量と同じになる */
const SFX_SCALE = 2.2;

/**
 * 新しい音源の音量の補正（同じ段階で、これまでの音とほぼ同じ大きさに聞こえるように。測った値は docs/sound-8bit.md 15）。
 *   ・曲：これまでより約3dB小さく聞こえるので持ち上げる。段階5でも音が割れないように+2dBにとどめる
 *   ・効果音：これまでより約3dB大きいので下げる
 */
const NEW_BGM_TRIM = 1.3;
const NEW_SFX_TRIM = 0.7;

/** 新しい8bit音源。音量の保存はゲームの設定（settings.ts）がするので、ここでは保存しない */
export const player = new SoundPlayer(null, { bgm: NEW_BGM_TRIM, sfx: NEW_SFX_TRIM });

let ctx: AudioContext | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let levels = { bgm: 3, sfx: 3 };
let unlocked = false;
const onUnlock: (() => void)[] = [];

export function clampLevel(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(LEVEL_MAX, Math.round(v))) : fallback;
}

function gainOf(level: number, scale: number): number {
  return (LEVEL_GAIN[clampLevel(level, 0)] ?? 0) * scale;
}

function ensure(): AudioContext | null {
  if (!unlocked) return null;
  if (!ctx) {
    // iPhone：本体の消音スイッチが入っていても、音楽として鳴らす（対応する版だけ）
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) {
      try {
        session.type = 'playback';
      } catch {
        // 対応していなければそのまま
      }
    }
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
    musicBus = ctx.createGain();
    sfxBus = ctx.createGain();
    musicBus.gain.value = gainOf(levels.bgm, MUSIC_SCALE);
    sfxBus.gain.value = gainOf(levels.sfx, SFX_SCALE);
    musicBus.connect(ctx.destination);
    sfxBus.connect(ctx.destination);
    void player.start({ ctx, destination: ctx.destination }).catch(() => undefined);
  }
  // 止まっていたら動かす（iPhone では、電話などで止まった「中断」の状態もある）
  if (ctx.state !== 'running' && ctx.state !== 'closed' && document.visibilityState === 'visible') void ctx.resume();
  return ctx;
}

export function setLevels(bgm: number, sfx: number): void {
  levels = { bgm: clampLevel(bgm, 3), sfx: clampLevel(sfx, 3) };
  // 新しい音源は0〜10の段階。2倍にしてわたす（1→2 … 5→10）
  player.setSettings({ bgm: levels.bgm * 2, sfx: levels.sfx * 2, mute: false });
  if (ctx && musicBus && sfxBus) {
    musicBus.gain.setTargetAtTime(gainOf(levels.bgm, MUSIC_SCALE), ctx.currentTime, 0.05);
    sfxBus.gain.setTargetAtTime(gainOf(levels.sfx, SFX_SCALE), ctx.currentTime, 0.02);
  }
}

export function musicLevel(): number {
  return levels.bgm;
}

/** 効果音の出口（効果音が0なら null） */
export function sfxOutput(): { ctx: AudioContext; out: AudioNode } | null {
  if (levels.sfx === 0) return null;
  const ac = ensure();
  return ac && sfxBus ? { ctx: ac, out: sfxBus } : null;
}

/** BGMの出口（まだ操作がなければ null） */
export function musicOutput(): { ctx: AudioContext; out: AudioNode } | null {
  const ac = ensure();
  return ac && musicBus ? { ctx: ac, out: musicBus } : null;
}

/** 最初の操作で音を出せるようにする。fn は、そのときに1回だけ呼ぶ */
export function whenUnlocked(fn: () => void): void {
  if (unlocked) fn();
  else onUnlock.push(fn);
}

/** 起動時に1回呼ぶ：最初の操作を待つ。画面が隠れたら音を止める */
export function installAudio(): void {
  const unlock = (): void => {
    if (unlocked) return;
    unlocked = true;
    ensure();
    for (const fn of onUnlock.splice(0)) fn();
  };
  // iPhone の Safari は、指を離したとき・クリック・キーのときにしか音を出し始めさせない（触れた瞬間ではだめ）。
  // 最初の1回で止まったままのこともあるので、操作のたびに「止まっていたら動かす」を試す
  const kick = (): void => {
    if (!unlocked) unlock();
    else ensure();
  };
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const) window.addEventListener(type, kick, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.visibilityState === 'hidden') void ctx.suspend();
    else void ctx.resume();
  });
}

/**
 * BGMを鳴らす（新しい8bit音源）。曲と、曲にかける演出（夜・絶望値・速さ・心音）を受け取る。
 * 最初の操作の前なら、操作のあとに鳴らす。同じ曲なら頭から鳴らし直さない。
 */
import type { MusicChoice } from './choose';
import { player } from './output';

/** 倒れたとき：音を止めて倒れた効果音を鳴らし、そのあとでゲームオーバーの曲にする（ミリ秒） */
const DEATH_GAP_MS = 1600;

let wanted: string | null | undefined;
let gapTimer: number | null = null;
let effects = { night: false, despair: 0, tempo: 1, heartbeat: 0 };

function applyEffects(m: MusicChoice): void {
  if (m.night !== effects.night || m.despair !== effects.despair || m.tempo !== effects.tempo) {
    // 変わったときだけ送る（代わりの方法では、曲を作り直すため）
    player.setParams({ night: m.night, despair: m.despair, tempo: m.tempo });
  }
  if (m.heartbeat !== effects.heartbeat) player.setHeartbeat(m.heartbeat);
  effects = { night: m.night, despair: m.despair, tempo: m.tempo, heartbeat: m.heartbeat };
}

/** 場面の曲と演出にする */
export function applyMusic(m: MusicChoice): void {
  applyEffects(m);
  if (m.id === wanted) return;
  wanted = m.id;
  if (gapTimer !== null) window.clearTimeout(gapTimer);
  gapTimer = null;
  if (m.id === 'gameover') {
    player.playMusic(null);
    gapTimer = window.setTimeout(() => {
      gapTimer = null;
      if (wanted === 'gameover') player.playMusic('gameover', true);
    }, DEATH_GAP_MS);
    return;
  }
  player.playMusic(m.id);
}

/** この曲にする（演出なし。null で無音） */
export function playMusic(id: string | null): void {
  applyMusic({ id, night: false, despair: 0, tempo: 1, heartbeat: 0 });
}

/** seconds 秒のあいだ、曲を小さくする */
export function duckMusic(seconds: number): void {
  player.duck(seconds);
}

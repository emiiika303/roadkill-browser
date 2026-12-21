/**
 * BGMを鳴らす。曲は synth.ts で波形にし（裏の作業スレッドで）、継ぎ目なくくり返す。
 * 曲が変わるときは、前の曲を小さくしながら止め、次の曲が用意できしだい鳴らす。
 */
import { musicOutput, whenUnlocked } from './output';
import { SONGS, type SongId } from './songs';
import { renderSong } from './synth';

/** 曲を作るときの細かさ（高い音は削っているので、これで十分。メモリを節約する） */
const SAMPLE_RATE = 24000;
const FADE_OUT = 0.6;
const FADE_IN = 0.25;
/** よく使う曲は、手が空いたときに先に作っておく */
const PREFETCH: SongId[] = ['combat', 'explore', 'base', 'baseNight', 'boss'];

const cache = new Map<SongId, Float32Array<ArrayBuffer>>();
const pending = new Set<SongId>();
let worker: Worker | null | undefined;
let wanted: SongId | null = null;
let playing: { id: SongId; src: AudioBufferSourceNode; gain: GainNode } | null = null;
/** ラジオなどのあいだ、曲だけを小さくする */
let duck: { ctx: AudioContext; gain: GainNode } | null = null;

function duckNode(ac: AudioContext, out: AudioNode): GainNode {
  if (!duck || duck.ctx !== ac) {
    const gain = ac.createGain();
    gain.connect(out);
    duck = { ctx: ac, gain };
  }
  return duck.gain;
}

function received(id: SongId, data: Float32Array<ArrayBuffer>): void {
  cache.set(id, data);
  pending.delete(id);
  apply();
  // 1曲ずつ先に作る（いま欲しい曲が長く待たされないように）
  if (pending.size === 0) {
    const next = PREFETCH.find((x) => !cache.has(x));
    if (next) request(next);
  }
}

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: SongId; data: Float32Array<ArrayBuffer> }>) => received(e.data.id, e.data.data);
    worker.onerror = () => {
      // 裏で作れなければ、画面側で作る
      worker = null;
      const waiting = [...pending];
      pending.clear();
      for (const id of waiting) request(id);
    };
  } catch {
    worker = null;
  }
  return worker;
}

function request(id: SongId): void {
  if (cache.has(id) || pending.has(id)) return;
  const w = getWorker();
  if (w) {
    pending.add(id);
    w.postMessage({ id, rate: SAMPLE_RATE });
  } else {
    received(id, renderSong(SONGS[id], SAMPLE_RATE));
  }
}

function stopCurrent(ac: AudioContext): void {
  if (!playing) return;
  const { src, gain } = playing;
  const t = ac.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(gain.gain.value, t);
  gain.gain.linearRampToValueAtTime(0, t + FADE_OUT);
  src.stop(t + FADE_OUT + 0.05);
  playing = null;
}

function apply(): void {
  const o = musicOutput();
  if (!o) return;
  const { ctx: ac, out } = o;
  if (playing && playing.id === wanted) return;
  stopCurrent(ac);
  if (!wanted) return;
  const data = cache.get(wanted);
  if (!data) {
    request(wanted);
    return;
  }
  const buffer = ac.createBuffer(1, data.length, SAMPLE_RATE);
  buffer.copyToChannel(data, 0);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.loop = SONGS[wanted].loop;
  const gain = ac.createGain();
  const t = ac.currentTime;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(1, t + FADE_IN);
  src.connect(gain).connect(duckNode(ac, out));
  src.start(t);
  // 1回だけの曲（ゲームオーバー）は、鳴り終わっても playing に残し、同じ場面のあいだは鳴らし直さない
  playing = { id: wanted, src, gain };
}

/** この曲にする（null で無音）。同じ曲なら何もしない。最初の操作の前なら、操作のあとに鳴らす */
export function playMusic(id: SongId | null): void {
  if (id === wanted) return;
  wanted = id;
  whenUnlocked(apply);
  apply();
}

/** seconds 秒のあいだ、曲を小さくする */
export function duckMusic(seconds: number): void {
  const o = musicOutput();
  if (!o) return;
  const g = duckNode(o.ctx, o.out).gain;
  const t = o.ctx.currentTime;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(0.3, t + 0.2);
  g.setValueAtTime(0.3, t + Math.max(0.2, seconds - 0.4));
  g.linearRampToValueAtTime(1, t + seconds + 0.4);
}

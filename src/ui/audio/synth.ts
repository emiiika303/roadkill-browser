/**
 * ファミコン風の音源（矩形波2・三角波1・ノイズ1）で曲を波形に書き出す。
 * 純粋な関数だけでできている（DOMも現在時刻も乱数も使わない）。
 * 同じ曲からは必ず同じ波形が出るので、ブラウザでもWAVの書き出しでも同じ音になる。
 *
 * 楽譜の書き方（1パートぶんの文字列。空白・改行・「|」は区切り）：
 *   c4 / c#4 / bb3   音の高さ（ドの4＝中央のド）
 *   :4               長さ（ステップ数。1ステップ＝16分音符）。書くと以後もその長さ
 *   r                休み
 *   -                直前の音をのばす（今の長さぶん）
 *   v10              音の強さ（0〜15）。書くと以後もその強さ
 *   k s h o c        ノイズのパートだけ：バスドラ・スネア・閉じたハイハット・開いたハイハット・シンバル
 */

export type Wave = 'pulse12' | 'pulse25' | 'pulse50' | 'triangle' | 'noise';

export interface Envelope {
  /** 立ち上がり（秒） */
  attack: number;
  /** 減衰（秒）：この時間で sustain まで下がる */
  decay: number;
  /** 持続の強さ（0〜1） */
  sustain: number;
  /** 余韻（秒） */
  release: number;
}

export interface Part {
  wave: Wave;
  /** パートの音量（0〜1） */
  volume: number;
  env?: Partial<Envelope>;
  /** 音符の長さのうち、実際に鳴らす割合（0〜1）。初期値 0.92 */
  gate?: number;
  /** ビブラート：深さ（半音）・速さ（Hz）・かかり始め（秒） */
  vibrato?: { depth: number; rate: number; delay: number };
  notes: string;
}

export interface Echo {
  /** 遅れ（ステップ数） */
  steps: number;
  feedback: number;
  mix: number;
}

export interface Song {
  id: string;
  title: string;
  bpm: number;
  /** くり返す曲か（ゲームオーバーのように1回で終わる曲は false） */
  loop: boolean;
  echo?: Echo;
  /** 音の明るさ（高い音を削る境目のHz）。小さいほど暗くこもる。初期値 7500 */
  brightness?: number;
  parts: Part[];
}

export const STEPS_PER_BEAT = 4;
const DEFAULT_ENV: Envelope = { attack: 0.004, decay: 0.3, sustain: 0.7, release: 0.06 };
/** 1回で終わる曲のうしろに足す余韻（秒） */
const TAIL_SECONDS = 2.5;

export type Drum = 'k' | 's' | 'h' | 'o' | 'c';

export interface NoteEvent {
  start: number;
  length: number;
  /** MIDIの音番号（ノイズのパートでは null） */
  midi: number | null;
  drum: Drum | null;
  velocity: number;
}

const NOTE_BASE: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const TOKEN = /^(?:([a-g])(#|b)?(\d)|(r)|(-)|([ksohc]))(?::(\d+))?$/;

/** 楽譜の文字列を音の並びにする。書き方の誤りは例外で知らせる */
export function parseNotes(text: string, isNoise: boolean): { events: NoteEvent[]; steps: number } {
  const events: NoteEvent[] = [];
  let pos = 0;
  let len = 1;
  let velocity = 1;
  for (const raw of text.split(/[\s|]+/)) {
    if (!raw) continue;
    const vel = /^v(\d+)$/.exec(raw);
    if (vel) {
      const v = Number(vel[1]);
      if (v > 15) throw new Error(`強さは0〜15：${raw}`);
      velocity = v / 15;
      continue;
    }
    const m = TOKEN.exec(raw);
    if (!m) throw new Error(`読めない音符：${raw}`);
    if (m[7] !== undefined) {
      len = Number(m[7]);
      if (len < 1) throw new Error(`長さは1以上：${raw}`);
    }
    if (m[1]) {
      if (isNoise) throw new Error(`ノイズのパートに音の高さは書けない：${raw}`);
      const accidental = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
      const midi = (Number(m[3]) + 1) * 12 + (NOTE_BASE[m[1]] ?? 0) + accidental;
      events.push({ start: pos, length: len, midi, drum: null, velocity });
    } else if (m[6]) {
      if (!isNoise) throw new Error(`打楽器はノイズのパートだけ：${raw}`);
      events.push({ start: pos, length: len, midi: null, drum: m[6] as Drum, velocity });
    } else if (m[5]) {
      const last = events[events.length - 1];
      if (!last || last.start + last.length !== pos) throw new Error('「-」の前に音がない');
      last.length += len;
    }
    pos += len;
  }
  return { events, steps: pos };
}

/** 曲の長さ（ステップ数）。全パートが同じ長さであること */
export function songSteps(song: Song): number {
  let steps = 0;
  for (const p of song.parts) steps = Math.max(steps, parseNotes(p.notes, p.wave === 'noise').steps);
  return steps;
}

export function stepSeconds(song: Song): number {
  return 60 / song.bpm / STEPS_PER_BEAT;
}

/** 曲の長さ（秒）。くり返す曲は1周ぶん */
export function songSeconds(song: Song): number {
  return songSteps(song) * stepSeconds(song);
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function polyBlep(t: number, dt: number): number {
  if (t < dt) {
    const x = t / dt;
    return x + x - x * x - 1;
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt;
    return x * x + x + x + 1;
  }
  return 0;
}

const DUTY: Record<'pulse12' | 'pulse25' | 'pulse50', number> = { pulse12: 0.125, pulse25: 0.25, pulse50: 0.5 };

/** 帯域を抑えた矩形波（直流分を引いて0を中心にする） */
function pulse(phase: number, dt: number, duty: number): number {
  let v = phase < duty ? 1 : -1;
  v += polyBlep(phase, dt);
  v -= polyBlep((phase - duty + 1) % 1, dt);
  return v - (2 * duty - 1);
}

/** ファミコンの三角波（16段の階段） */
function triangle(phase: number): number {
  const level = Math.floor(phase * 32);
  const step = level < 16 ? level : 31 - level;
  return (step / 7.5 - 1) * 0.95;
}

/** 15ビットの線形帰還シフトレジスタ（ファミコンのノイズと同じ作り。乱数は使わない） */
class Lfsr {
  private reg = 1;
  bit(): number {
    return this.reg & 1 ? 1 : -1;
  }
  clock(): void {
    const fb = (this.reg ^ (this.reg >> 1)) & 1;
    this.reg = (this.reg >> 1) | (fb << 14);
  }
}

interface DrumSpec {
  /** ノイズを進める速さ（Hz） */
  clock: number;
  decay: number;
  gain: number;
  /** 三角波で足す胴鳴り（バスドラ） */
  thump?: { from: number; to: number; time: number; gain: number };
}

const DRUMS: Record<Drum, DrumSpec> = {
  k: { clock: 2200, decay: 0.05, gain: 0.5, thump: { from: 140, to: 42, time: 0.14, gain: 1.4 } },
  s: { clock: 11000, decay: 0.13, gain: 0.9 },
  h: { clock: 44100, decay: 0.03, gain: 0.45 },
  o: { clock: 44100, decay: 0.2, gain: 0.4 },
  c: { clock: 7000, decay: 0.9, gain: 0.7 },
};

/** 1つの音を buffer に足す。くり返す曲では端を先頭に回す */
function addSample(buf: Float32Array, i: number, v: number, wrap: boolean): void {
  if (i < buf.length) buf[i] = (buf[i] ?? 0) + v;
  else if (wrap) {
    const j = i % buf.length;
    buf[j] = (buf[j] ?? 0) + v;
  }
}

function envelopeAt(t: number, gateTime: number, env: Envelope): number {
  const held = (x: number): number => {
    if (x < env.attack) return x / env.attack;
    const d = x - env.attack;
    if (d >= env.decay) return env.sustain;
    return 1 - (1 - env.sustain) * (d / env.decay);
  };
  if (t < gateTime) return held(t);
  const r = t - gateTime;
  if (r >= env.release) return 0;
  return held(gateTime) * (1 - r / env.release);
}

function renderPart(part: Part, song: Song, buf: Float32Array, sr: number, wrap: boolean): void {
  const isNoise = part.wave === 'noise';
  const { events } = parseNotes(part.notes, isNoise);
  const stepSec = stepSeconds(song);
  const env: Envelope = { ...DEFAULT_ENV, ...part.env };
  const gate = part.gate ?? 0.92;
  const lfsr = new Lfsr();
  for (const ev of events) {
    const startSample = Math.round(ev.start * stepSec * sr);
    if (ev.drum) {
      const spec = DRUMS[ev.drum];
      const dur = Math.max(spec.decay * 5, spec.thump?.time ?? 0);
      const n = Math.floor(dur * sr);
      const clockStep = Math.min(spec.clock, sr) / sr;
      let acc = 0;
      let thumpPhase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        acc += clockStep;
        while (acc >= 1) {
          lfsr.clock();
          acc -= 1;
        }
        let v = lfsr.bit() * spec.gain * Math.exp(-t / spec.decay);
        if (spec.thump && t < spec.thump.time) {
          const k = t / spec.thump.time;
          const f = spec.thump.from * Math.pow(spec.thump.to / spec.thump.from, k);
          thumpPhase = (thumpPhase + f / sr) % 1;
          v += triangle(thumpPhase) * spec.thump.gain * (1 - k);
        }
        addSample(buf, startSample + i, v * part.volume * ev.velocity, wrap);
      }
      continue;
    }
    if (ev.midi === null) continue;
    const base = midiToFreq(ev.midi);
    const gateTime = ev.length * stepSec * gate;
    const n = Math.floor((gateTime + env.release) * sr);
    let phase = 0;
    let f = base;
    const vib = part.vibrato;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      // ビブラートの高さは16サンプルごとに計算する（耳では分からず、ずっと速い）
      if (vib && (i & 15) === 0 && t > vib.delay) {
        const ramp = Math.min(1, (t - vib.delay) / 0.2);
        f = base * Math.pow(2, (vib.depth * ramp * Math.sin(2 * Math.PI * vib.rate * (t - vib.delay))) / 12);
      }
      const dt = f / sr;
      phase += dt;
      if (phase >= 1) phase -= 1;
      const w = part.wave === 'triangle' ? triangle(phase) : pulse(phase, dt, DUTY[part.wave as keyof typeof DUTY]);
      addSample(buf, startSample + i, w * envelopeAt(t, gateTime, env) * part.volume * ev.velocity, wrap);
    }
  }
}

function applyEcho(buf: Float32Array, echo: Echo, song: Song, sr: number, wrap: boolean): void {
  const d = Math.round(echo.steps * stepSeconds(song) * sr);
  if (d <= 0 || d >= buf.length) return;
  const dry = buf.slice();
  const wet = new Float32Array(buf.length);
  // くり返す曲は、終わりの響きが頭に続くように数回まわして落ち着かせる
  const passes = wrap ? 4 : 1;
  for (let p = 0; p < passes; p++) {
    for (let i = 0; i < buf.length; i++) {
      let j = i - d;
      if (j < 0) {
        if (!wrap) continue;
        j += buf.length;
      }
      wet[i] = (dry[j] ?? 0) + echo.feedback * (wet[j] ?? 0);
    }
  }
  for (let i = 0; i < buf.length; i++) buf[i] = (dry[i] ?? 0) + echo.mix * (wet[i] ?? 0);
}

/** 角を少し丸める（高い音の耳ざわりを抑える） */
function lowPass(buf: Float32Array, sr: number, cutoff: number, wrap: boolean): void {
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / sr);
  let y = 0;
  if (wrap) for (let i = Math.max(0, buf.length - 4096); i < buf.length; i++) y += a * ((buf[i] ?? 0) - y);
  for (let i = 0; i < buf.length; i++) {
    y += a * ((buf[i] ?? 0) - y);
    buf[i] = y;
  }
}

/** 曲を波形にする。くり返す曲は1周ぶんちょうど（そのまま継ぎ目なくくり返せる）、1回の曲は余韻つき */
export function renderSong(song: Song, sampleRate: number): Float32Array<ArrayBuffer> {
  const wrap = song.loop;
  const seconds = songSeconds(song) + (wrap ? 0 : TAIL_SECONDS);
  const buf = new Float32Array(Math.round(seconds * sampleRate));
  for (const part of song.parts) renderPart(part, song, buf, sampleRate, wrap);
  if (song.echo) applyEcho(buf, song.echo, song, sampleRate, wrap);
  lowPass(buf, sampleRate, song.brightness ?? 7500, wrap);
  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v));
  if (peak > 0.9) {
    const k = 0.9 / peak;
    for (let i = 0; i < buf.length; i++) buf[i] = (buf[i] ?? 0) * k;
  }
  return buf;
}

/** 16ビット・モノラルのWAVにする */
export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, s: string): void => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(44 + i * 2, Math.round(v * 32767), true);
  }
  return bytes;
}

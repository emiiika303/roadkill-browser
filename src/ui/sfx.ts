/**
 * ファミコン風の効果音（矩形波・三角波・ノイズ）。
 * 音量は設定の「効果音」に従う（audio/output.ts）。最初の操作の後にだけ音を出す（GDD 4.3）。
 */
import { whiteNoise } from './audio/noise';
import { sfxOutput } from './audio/output';

/** 効果音を鳴らす先（ふだんは効果音の音量を通ったスピーカー。試聴用の書き出しでは録音先） */
export interface SfxOut {
  ctx: BaseAudioContext;
  out: AudioNode;
}

interface ToneOpts {
  /** 鳴り始めるまでの秒数 */
  delay?: number;
  slideTo?: number;
  type?: OscillatorType;
  /** ビブラート（速さHz・幅Hz） */
  wobble?: { rate: number; depth: number };
}

function tone(o: SfxOut, freq: number, duration: number, volume = 0.05, opts: ToneOpts = {}): void {
  const { ctx: ac, out } = o;
  const t = ac.currentTime + (opts.delay ?? 0);
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = opts.type ?? 'square';
  osc.frequency.setValueAtTime(freq, t);
  if (opts.slideTo) osc.frequency.linearRampToValueAtTime(opts.slideTo, t + duration);
  if (opts.wobble) {
    const lfo = ac.createOscillator();
    const depth = ac.createGain();
    lfo.frequency.value = opts.wobble.rate;
    depth.gain.value = opts.wobble.depth;
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(t);
    lfo.stop(t + duration);
  }
  gain.gain.setValueAtTime(0, ac.currentTime);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + duration);
}

interface NoiseOpts {
  delay?: number;
  filter: BiquadFilterType;
  freq: number;
  freqTo?: number;
  q?: number;
  /** 立ち上がり（秒）。0ならいきなり鳴る */
  attack?: number;
}

let noiseBuf: { ctx: BaseAudioContext; buffer: AudioBuffer } | null = null;

function noise(o: SfxOut, duration: number, volume: number, opts: NoiseOpts): void {
  const { ctx: ac, out } = o;
  if (!noiseBuf || noiseBuf.ctx !== ac) {
    const data = whiteNoise(ac.sampleRate);
    const buffer = ac.createBuffer(1, data.length, ac.sampleRate);
    buffer.copyToChannel(data, 0);
    noiseBuf = { ctx: ac, buffer };
  }
  const t = ac.currentTime + (opts.delay ?? 0);
  const src = ac.createBufferSource();
  src.buffer = noiseBuf.buffer;
  src.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = opts.filter;
  filter.Q.value = opts.q ?? 1;
  filter.frequency.setValueAtTime(opts.freq, t);
  if (opts.freqTo) filter.frequency.exponentialRampToValueAtTime(opts.freqTo, t + duration);
  const gain = ac.createGain();
  const attack = opts.attack ?? 0;
  gain.gain.setValueAtTime(0, ac.currentTime);
  if (attack > 0) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + attack);
  } else gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  src.connect(filter).connect(gain).connect(out);
  src.start(t);
  src.stop(t + duration);
}

/** 音の並び（秒の間隔で順に鳴らす） */
function notes(o: SfxOut, freqs: number[], step: number, last: number, volume: number, type: OscillatorType = 'square'): void {
  freqs.forEach((f, i) => tone(o, f, i === freqs.length - 1 ? last : step * 1.1, volume, { delay: i * step, type }));
}

/** 効果音の作り方（鳴らす先を受け取る） */
export const SFX_DEFS = {
  move: (o: SfxOut) => tone(o, 660, 0.05),
  decide: (o: SfxOut) => tone(o, 880, 0.12, 0.05, { slideTo: 1320 }),
  cancel: (o: SfxOut) => tone(o, 330, 0.12, 0.05, { slideTo: 220 }),
  text: (o: SfxOut) => tone(o, 1200, 0.015, 0.02),
  hit: (o: SfxOut) => tone(o, 180, 0.18, 0.07, { slideTo: 60 }),
  strike: (o: SfxOut) => tone(o, 520, 0.08, 0.05, { slideTo: 260 }),
  good: (o: SfxOut) => {
    tone(o, 660, 0.08, 0.04);
    tone(o, 990, 0.12, 0.04, { delay: 0.08 });
  },
  alarm: (o: SfxOut) => tone(o, 240, 0.3, 0.05, { slideTo: 480 }),

  /** 噛まれた：鈍い打撃に、肉を噛みちぎるような音を2回 */
  bite: (o: SfxOut) => {
    tone(o, 150, 0.22, 0.08, { slideTo: 45 });
    noise(o, 0.14, 0.35, { filter: 'bandpass', freq: 1100, freqTo: 400, q: 1.5 });
    noise(o, 0.16, 0.3, { filter: 'bandpass', freq: 900, freqTo: 300, q: 1.5, delay: 0.09 });
  },
  /** 火炎瓶：瓶の割れる音と、炎が広がる音 */
  molotov: (o: SfxOut) => {
    noise(o, 0.12, 0.3, { filter: 'highpass', freq: 3500 });
    tone(o, 2600, 0.05, 0.02, { delay: 0.02 });
    tone(o, 3300, 0.05, 0.015, { delay: 0.07 });
    noise(o, 1.0, 0.45, { filter: 'lowpass', freq: 300, freqTo: 2000, q: 0.8, attack: 0.3, delay: 0.08 });
  },
  /** 叫び声（叫び手）：ふるえながら上がっていく高い声 */
  scream: (o: SfxOut) => {
    tone(o, 480, 0.75, 0.06, { slideTo: 1250, type: 'sawtooth', wobble: { rate: 13, depth: 40 } });
    tone(o, 510, 0.75, 0.04, { slideTo: 1320, wobble: { rate: 11, depth: 35 } });
    noise(o, 0.7, 0.2, { filter: 'bandpass', freq: 1500, freqTo: 2600, q: 3 });
  },
  /** 増援：遠くから近づく低い足音と、低い警告音 */
  reinforce: (o: SfxOut) => {
    for (let i = 0; i < 4; i++) noise(o, 0.07, 0.15 + i * 0.07, { filter: 'lowpass', freq: 500, delay: i * 0.12 });
    tone(o, 98, 0.16, 0.07, { delay: 0.5 });
    tone(o, 98, 0.16, 0.07, { delay: 0.7 });
    tone(o, 92, 0.5, 0.07, { delay: 0.9, slideTo: 70 });
  },
  /** レベルアップ：上がっていく4つの音 */
  levelUp: (o: SfxOut) => notes(o, [523, 659, 784, 1047], 0.07, 0.3, 0.065),
  /** 仲間が加わる：やわらかく上がる3つの音（三角波） */
  recruit: (o: SfxOut) => notes(o, [440, 554, 659], 0.13, 0.4, 0.13, 'triangle'),
  /** 仲間が離れる・亡くなる：ゆっくり下がる3つの音（三角波） */
  companionLost: (o: SfxOut) => notes(o, [523, 494, 392], 0.32, 0.8, 0.1, 'triangle'),
  /** 部品を手に入れた：短いファンファーレ */
  part: (o: SfxOut) => {
    notes(o, [784, 988, 1175, 1568], 0.09, 0.35, 0.04);
    tone(o, 392, 0.6, 0.12, { type: 'triangle' });
  },
  /** 脱出の成功：長めのファンファーレ */
  escape: (o: SfxOut) => {
    notes(o, [523, 659, 784, 1047], 0.13, 0.8, 0.045);
    tone(o, 262, 0.4, 0.1, { type: 'triangle' });
    tone(o, 392, 0.9, 0.1, { type: 'triangle', delay: 0.39 });
  },
};

export type SfxId = keyof typeof SFX_DEFS;

/** 効果音を鳴らす（効果音の音量が0、または最初の操作の前なら鳴らない） */
export const sfx = Object.fromEntries(
  (Object.keys(SFX_DEFS) as SfxId[]).map((id) => [
    id,
    () => {
      const o = sfxOutput();
      if (o) SFX_DEFS[id](o);
    },
  ]),
) as Record<SfxId, () => void>;

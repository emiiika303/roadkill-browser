/**
 * ゲームボーイの音源（gb/apu.ts）でBGMを鳴らすドライバ。純粋な計算だけ。
 * 曲のデータ・楽譜の読み進め方はファミコン風のドライバ（driver.ts）と同じものを使い、鳴らすところだけを変える。
 *   ・三角波 → 波形メモリ（曲ごとの波形）、DPCM の太鼓 → 波形メモリの音程落とし
 *   ・音量の動き → エンベロープ（まっすぐ上がる・下がるだけ）の組み合わせに直す
 * 効果音は別の音源で鳴るので、曲のチャンネルは奪われない。
 */
import { CPU_HZ, NOISE_PERIODS, midiFreq, pulseFreq, pulsePeriod, FRAME_HZ, type Duty } from '../apu';
import { advance, despairCents, defaultParams, macroAt, type ChannelMeter, type CompiledSeq, type DriverParams, type Sequencer, type SongData, Sequencer as Seq } from '../driver';
import { gbNoiseClock, gbPulseX, gbWaveX, type Envelope, type GbApu } from './apu';
import { GB_DRUMS, type GbDrum, gbTone, type GbTone, WAVES } from './songs';

export interface EnvelopeStep extends Envelope {
  /** 音の始まりから何フレーム目に鳴らし直すか */
  frame: number;
}

/** エンベロープ1つを鳴らしたときの、f フレーム後の音量 */
export function envelopeAt(e: Envelope, f: number): number {
  const steps = e.pace ? Math.floor(((f / FRAME_HZ) * 64) / e.pace) : 0;
  return Math.max(0, Math.min(15, e.init + (e.up ? steps : -steps)));
}

/** これ以上ずれるなら、エンベロープ1つでは表せない（平均のずれ、段） */
const FIT = 1.3;

/**
 * 音量の列を、エンベロープの組に直す。
 *   ・上がる・下がる・平らの区切りごとに、いちばん近いエンベロープを1つ選ぶ
 *   ・ゆっくりすぎて1つで表せない区切りは、音量が変わるたびに鳴らし直す（当時の作り方と同じ）
 *   ・最後に0になる音は、そこで切る
 */
export function toEnvelopes(seq: readonly number[]): EnvelopeStep[] {
  let end = seq.length;
  while (end > 1 && seq[end - 1] === 0) end--;
  const at = (f: number): number => seq[f] ?? 0;
  const out: EnvelopeStep[] = [];
  let i = 0;
  while (i < end) {
    let flat = i;
    while (flat + 1 < end && at(flat + 1) === at(i)) flat++;
    if (flat === end - 1 || flat - i >= 8) {
      out.push({ frame: i, init: at(i), up: false, pace: 0 });
      i = flat + 1;
      continue;
    }
    const dir = Math.sign(at(flat + 1) - at(i));
    let to = flat + 1;
    while (to + 1 < end && Math.sign(at(to + 1) - at(to)) !== -dir) {
      let same = to;
      while (same + 1 < end && at(same + 1) === at(to)) same++;
      if (same - to >= 24) break;
      to++;
    }
    let best: EnvelopeStep | null = null;
    let err = Infinity;
    for (let pace = 1; pace <= 7; pace++) {
      for (const init of [at(i), at(i) - 1, at(i) - 2, at(i) + 1]) {
        if (init < 0 || init > 15) continue;
        const e = { frame: i, init, up: dir > 0, pace };
        let sum = 0;
        for (let f = i; f <= to; f++) sum += (envelopeAt(e, f - i) - at(f)) ** 2;
        const rms = Math.sqrt(sum / (to - i + 1));
        if (rms < err - 1e-9) [best, err] = [e, rms];
      }
    }
    if (best && err <= FIT) out.push(best);
    else for (let f = i; f <= to; f++) if (f === i || at(f) !== at(f - 1)) out.push({ frame: f, init: at(f), up: false, pace: 0 });
    i = to + 1;
  }
  // 終わりの値で止まる（動いたままにすると、最大まで上がるか0まで下がり続ける）
  if (end < seq.length || out[out.length - 1]?.pace) out.push({ frame: end, init: end < seq.length ? 0 : at(end - 1), up: false, pace: 0 });
  return out;
}

/** ノイズはほかのチャンネルより強く聞こえるので、楽譜の音量を少し下げて鳴らす */
const NOISE_SCALE = 0.72;

const cache = new Map<string, EnvelopeStep[]>();
function envelopesFor(macro: readonly number[] | undefined, vol: number): EnvelopeStep[] {
  const seq = (macro?.length ? macro : [15]).map((v) => (v > 0 && vol > 0 ? Math.max(1, Math.round((v * vol) / 15)) : 0));
  const key = seq.join(',');
  let hit = cache.get(key);
  if (!hit) {
    hit = toEnvelopes(seq);
    cache.set(key, hit);
  }
  return hit;
}

export class GbDriver {
  music: Sequencer | null = null;
  params: DriverParams = defaultParams();
  frameCount = 0;
  /** パルス1・パルス2・波形・ノイズ・（なし）。並びは CHANNELS と同じ */
  meters: ChannelMeter[] = Array.from({ length: 5 }, () => ({ owner: null, volume: 0, pitch: 0 }));
  private tone: GbTone = gbTone('');
  private drum: { data: GbDrum; at: number } | null = null;
  /** 太鼓のノイズを鳴らしているあいだ（次の音が来るまで） */
  private drumNoise = false;

  constructor(readonly apu: GbApu) {}

  playMusic(seq: CompiledSeq | null): void {
    this.music = seq ? new Seq(seq) : null;
    this.drum = null;
    this.drumNoise = false;
    this.tone = gbTone(seq?.data.id ?? '');
    this.apu.master = this.tone.master;
  }

  frame(): void {
    const { apu, params: p } = this;
    this.frameCount += 1;
    apu.gain = p.bgmGain;
    const m = this.music;
    if (m && !m.done) m.tick(p.tempo, p.loop);
    const night = new Set(p.night ? ((m?.seq.data as SongData | undefined)?.night ?? []) : []);
    let waveOn = false;
    let noiseOn = false;
    const heard = { p1: false, p2: false };
    for (const v of m && !m.done ? m.voices : []) {
      const muted = p.mutes[v.ch] || night.has(v.ch);
      const fresh = v.active && v.frame === 0;
      if (v.ch === 'dpcm') {
        const d = v.dmcStart ? GB_DRUMS[v.dmcStart] : undefined;
        v.dmcStart = null;
        v.dmcStop = false;
        if (d && !muted) {
          this.drum = { data: d, at: 0 };
          const n = m?.voices.find((x) => x.ch === 'noise');
          const busy = apu.noise.on && !this.drumNoise && apu.noise.env.volume > 0;
          const starts = n?.active && n.frame <= 1 && !p.mutes.noise && !night.has('noise');
          if (d.noise && !busy && !starts) {
            this.setNoise(d.noise[0], false);
            apu.noise.trigger({ init: d.noise[1], up: false, pace: d.noise[2] });
            this.drumNoise = true;
          }
        }
        advance(v);
        continue;
      }
      if (v.active && !muted) {
        const inst = v.inst;
        const steps = v.ch === 'tri' ? null : envelopesFor(inst.vol?.seq, v.ch === 'noise' ? v.vol * NOISE_SCALE : v.vol);
        // 消したチャンネルを途中で戻したときなども、鳴っていなければ鳴らし直す
        const env = steps?.find((s) => s.frame === v.frame);
        const arp = macroAt(inst.arp, v.pos.arp, 0);
        const duty = macroAt(inst.duty, v.pos.duty, 2);
        v.pitchAcc += macroAt(inst.pitch, v.pos.pitch, 0);
        if (v.ch === 'noise') {
          noiseOn = true;
          if (fresh || !this.drumNoise) {
            this.drumNoise = false;
            this.setNoise(v.pitch + arp, (duty & 1) === 1);
            if (env) apu.noise.trigger(env);
          }
        } else {
          const cents = this.glide(v, arp);
          if (v.ch === 'tri') {
            const level = macroAt(inst.vol, v.pos.vol, 15) > 0 && v.vol > 0;
            waveOn = level;
            if (level) {
              apu.wave.x = gbWaveX(midiFreq(cents / 100));
              apu.wave.level = this.tone.bass.reduce((l, [f, k]) => (v.frame >= f ? k : l), this.tone.bass[0]?.[1] ?? 1);
              apu.wave.table = WAVES[this.tone.wave];
            }
          } else {
            const ch = apu.pulse[v.ch === 'p1' ? 0 : 1];
            const f = midiFreq((cents + despairCents(v.ch, this.frameCount, p.despair)) / 100);
            ch.x = gbPulseX(v.pitchAcc ? pulseFreq(Math.max(8, pulsePeriod(f) - v.pitchAcc)) : f);
            ch.duty = (duty & 3) as Duty;
            if (env) ch.env.trigger(env);
            heard[v.ch] = true;
          }
        }
      }
      v.trigger = false;
      advance(v);
    }
    apu.pulse[0].on = heard.p1;
    apu.pulse[1].on = heard.p2;
    this.runDrum(waveOn);
    apu.wave.on = waveOn || this.drum !== null;
    if (!noiseOn && !this.drumNoise) apu.noise.on = false;
    else apu.noise.on = !(this.drumNoise && p.mutes.dpcm);
    const volumes = [heard.p1 ? apu.pulse[0].env.volume : 0, heard.p2 ? apu.pulse[1].env.volume : 0, apu.wave.on ? 15 >> (apu.wave.level - 1) : 0, apu.noise.on ? apu.noise.env.volume : 0, 0];
    this.meters = volumes.map((volume) => ({ owner: volume > 0 ? 'bgm' : null, volume, pitch: 0 }));
  }

  /** 太鼓：波形メモリの音の高さを落とす。低音が鳴っていれば、頭の数フレームだけ割りこむ */
  private runDrum(bass: boolean): void {
    const d = this.drum;
    if (!d) return;
    const pitch = d.data.drop[d.at];
    if (pitch === undefined || (bass && d.at >= d.data.steal)) {
      this.drum = null;
      return;
    }
    this.apu.wave.x = gbWaveX(midiFreq(pitch));
    this.apu.wave.level = d.data.level;
    this.apu.wave.table = WAVES.soft;
    d.at += 1;
  }

  private setNoise(pitch: number, short: boolean): void {
    const index = Math.max(0, Math.min(15, pitch));
    this.apu.noise.clock = gbNoiseClock(CPU_HZ / (NOISE_PERIODS[15 - index] ?? 4068));
    this.apu.noise.short = short;
  }

  /** ポルタメント・速い分散和音・ビブラートをかけた音の高さ（セント）。driver.ts と同じ動き */
  private glide(v: Sequencer['voices'][number], arp: number): number {
    const target = v.pitch * 100;
    if (v.porta > 0 && v.cents !== target) v.cents = v.cents < target ? Math.min(target, v.cents + v.porta) : Math.max(target, v.cents - v.porta);
    else v.cents = target;
    let cents = v.cents + arp * 100;
    if (v.vib) {
      const t = v.frame / FRAME_HZ;
      const ramp = Math.max(0, Math.min(1, (t - 0.15) / 0.25));
      cents += v.vib.depth * ramp * Math.sin(2 * Math.PI * v.vib.rate * t);
    }
    return cents;
  }
}

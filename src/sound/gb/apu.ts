/**
 * ゲームボーイ（DMG）の音源をまねた音の部品。純粋な計算だけでできている（DOM・現在時刻・乱数を使わない）。
 *
 * 4つのチャンネル：
 *   パルス波1・2  … デューティ比 12.5/25/50/75%、11ビットの周期（いちばん低い音は64Hz）
 *   波形メモリ    … 4ビット×32個の波形を鳴らす。音量は 100/50/25/0% の4段階だけ
 *   ノイズ        … 15ビットのシフトレジスタ。短い周期（7ビット）もある
 * パルス波とノイズの音量は「エンベロープ」が動かす：始まりの音量（0〜15）から、1/64秒を単位に1段ずつ、上がるか下がるだけ。
 * ファミコンのように毎フレーム好きな音量にはできない。これがゲームボーイらしい、まっすぐな減り方になる。
 *
 * 4チャンネルを同じ重さで足し、本体の出口と同じく、低い音をわずかに削る。
 */
import { polyBlep, DUTY_EDGES, type Duty } from '../apu';

/** DMG の動作クロック（Hz） */
export const DMG_HZ = 4194304;
const X_MAX = 2047;

/** 周波数 → パルス波の11ビットの値（実機と同じく整数に丸める） */
export function gbPulseX(freq: number): number {
  return Math.max(0, Math.min(X_MAX, Math.round(2048 - 131072 / freq)));
}
export function gbPulseFreq(x: number): number {
  return 131072 / (2048 - x);
}
/** 周波数 → 波形メモリの11ビットの値（32個で1周期。いちばん低い音は32Hz） */
export function gbWaveX(freq: number): number {
  return Math.max(0, Math.min(X_MAX, Math.round(2048 - 65536 / freq)));
}
export function gbWaveFreq(x: number): number {
  return 65536 / (2048 - x);
}

/** ノイズの進む速さ（何クロックごとか）。割る数8種×ずらし14種の組み合わせだけが使える */
const NOISE_CLOCKS: readonly number[] = [
  ...new Set(Array.from({ length: 14 }, (_, s) => [8, 16, 32, 48, 64, 80, 96, 112].map((d) => d << s)).flat()),
].sort((a, b) => a - b);

/** 進む速さ（Hz）に、いちばん近いノイズの設定（クロック数） */
export function gbNoiseClock(rate: number): number {
  const want = DMG_HZ / rate;
  let best = NOISE_CLOCKS[0] ?? 8;
  for (const c of NOISE_CLOCKS) if (Math.abs(Math.log(c / want)) < Math.abs(Math.log(best / want))) best = c;
  return best;
}

/** エンベロープ：始まりの音量・向き・1段にかける時間（1/64秒の何倍か。0で動かない） */
export interface Envelope {
  init: number;
  up: boolean;
  pace: number;
}

class EnvelopeUnit {
  volume = 0;
  private up = false;
  private pace = 0;
  private count = 0;
  trigger(e: Envelope): void {
    this.volume = Math.max(0, Math.min(15, e.init));
    this.up = e.up;
    this.pace = Math.max(0, Math.min(7, e.pace));
    this.count = this.pace;
  }
  /** 1/64秒ごと */
  clock(): void {
    if (this.pace === 0) return;
    this.count -= 1;
    if (this.count > 0) return;
    this.count = this.pace;
    if (this.up && this.volume < 15) this.volume += 1;
    else if (!this.up && this.volume > 0) this.volume -= 1;
  }
}

class GbPulse {
  readonly env = new EnvelopeUnit();
  on = false;
  x = 0;
  duty: Duty = 2;
  private phase = 0;
  sample(sr: number): number {
    const dt = gbPulseFreq(this.x) / sr;
    this.phase += dt;
    this.phase -= Math.floor(this.phase);
    const a = this.on ? this.env.volume : 0;
    if (a === 0 || dt > 0.5) return 0;
    const [rise, fall0] = DUTY_EDGES[this.duty] ?? [0.125, 0.625];
    const fall = fall0 % 1;
    const p = this.phase;
    const high = rise < fall ? p >= rise && p < fall : p >= rise || p < fall;
    let v = high ? a : 0;
    v += (a / 2) * polyBlep((p - rise + 1) % 1, dt);
    v -= (a / 2) * polyBlep((p - fall + 1) % 1, dt);
    return v;
  }
}

/** 波形メモリの音量（0=消す 1=100% 2=50% 3=25%。実機の番号と同じ） */
export type WaveLevel = 0 | 1 | 2 | 3;

class GbWave {
  on = false;
  x = 0;
  level: WaveLevel = 1;
  table: readonly number[] = Array.from({ length: 32 }, () => 0);
  private phase = 0;
  /** 1サンプルのあいだの平均（段の角で折り返しの雑音が出にくい） */
  sample(sr: number): number {
    if (!this.on || this.level === 0) return 0;
    const shift = this.level - 1;
    let left = (gbWaveFreq(this.x) / sr) * 32;
    const all = left;
    let acc = 0;
    while (left > 1e-9) {
      const i = Math.floor(this.phase);
      const seg = Math.min(left, i + 1 - this.phase);
      acc += ((this.table[i & 31] ?? 0) >> shift) * seg;
      this.phase += seg;
      if (this.phase >= 32) this.phase -= 32;
      left -= seg;
    }
    return acc / all;
  }
}

class GbNoise {
  readonly env = new EnvelopeUnit();
  on = false;
  clock = 1024;
  short = false;
  private reg = 0x7fff;
  private timer = 0;
  sample(cycles: number): number {
    let remaining = cycles;
    let high = 0;
    while (remaining > 0) {
      const seg = Math.min(remaining, this.timer);
      if ((this.reg & 1) === 0) high += seg;
      this.timer -= seg;
      remaining -= seg;
      if (this.timer <= 0) {
        const fb = (this.reg ^ (this.reg >> 1)) & 1;
        this.reg = (this.reg >> 1) | (fb << 14);
        if (this.short) this.reg = (this.reg & ~0x40) | (fb << 6);
        this.timer += this.clock;
      }
    }
    return this.on ? (this.env.volume * high) / cycles : 0;
  }
  /** 鳴らし直すと、シフトレジスタは頭に戻る（実機と同じ） */
  trigger(e: Envelope): void {
    this.env.trigger(e);
    this.reg = 0x7fff;
  }
}

export class GbApu {
  readonly pulse: [GbPulse, GbPulse] = [new GbPulse(), new GbPulse()];
  readonly wave = new GbWave();
  readonly noise = new GbNoise();
  /** 全体の音量（実機の NR50 と同じ1〜8の段階。曲ごとに決める） */
  master = 6;
  /** 出口の倍率（BGMの音量の設定） */
  gain = 1;
  private readonly cycles: number;
  private envTimer = 0;
  private readonly hpA: number;
  private readonly lpA: number;
  private prevIn = 0;
  private prevOut = 0;
  private lp = 0;

  constructor(readonly sampleRate: number) {
    this.cycles = DMG_HZ / sampleRate;
    this.hpA = Math.pow(0.999958, this.cycles);
    this.lpA = 1 - Math.exp((-2 * Math.PI * Math.min(12000, sampleRate * 0.45)) / sampleRate);
  }

  /** out[offset] から count サンプルを足す（効果音の音源の上に重ねるため、上書きしない） */
  add(out: Float32Array, offset: number, count: number): void {
    const sr = this.sampleRate;
    const k = (this.master / 8 / 60) * this.gain * OUTPUT_GAIN;
    for (let i = 0; i < count; i++) {
      this.envTimer += 64 / sr;
      if (this.envTimer >= 1) {
        this.envTimer -= 1;
        this.pulse[0].env.clock();
        this.pulse[1].env.clock();
        this.noise.env.clock();
      }
      const x = (this.pulse[0].sample(sr) + this.pulse[1].sample(sr) + this.wave.sample(sr) + this.noise.sample(this.cycles)) * k;
      const hp = this.hpA * (this.prevOut + x - this.prevIn);
      this.prevIn = x;
      this.prevOut = hp;
      this.lp += this.lpA * (hp - this.lp);
      out[offset + i] = (out[offset + i] ?? 0) + this.lp;
    }
  }
}

/** これまでの音源の曲とだいたい同じ大きさになるように上げる */
const OUTPUT_GAIN = 1.5;

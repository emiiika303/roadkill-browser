/**
 * ファミコンの音源（Ricoh 2A03 の APU）をまねた音の部品。純粋な計算だけでできている
 * （DOM・現在時刻・乱数を使わない）。同じ書き込みの列からは必ず同じ波形が出る。
 *
 * 5つのチャンネル：
 *   パルス波1・2  … デューティ比 12.5/25/50/75%、音量16段階、11ビットの周期（音程がわずかにずれる）、スイープ
 *   三角波        … 32段の階段。音量は変えられない（鳴る・止まるだけ。止めると今の段で止まる）
 *   ノイズ        … 15ビットのシフトレジスタ。周期16種類、長い周期（ザー）と短い周期（金属的な音）
 *   DPCM          … 1ビットの差分で録音を鳴らす。7ビットの出力（0〜127）
 *
 * 混ぜ方は実機の非線形ミキサーの式。そのあと、ファミコン本体の出口に近いフィルタ（低い音を少し削る・高い音を丸める）を通す。
 */

/** 2A03 の CPU の速さ（NTSC、Hz） */
export const CPU_HZ = 1789773;
/** 画面の書きかえ（1フレーム）の速さ（NTSC、Hz）。音のドライバはこの速さで動く */
export const FRAME_HZ = 60.0988;

export type Duty = 0 | 1 | 2 | 3;
/** デューティ比（0=12.5%, 1=25%, 2=50%, 3=75%）。高い区間の [始まり, 終わり)（1周期を1とする） */
export const DUTY_EDGES: readonly (readonly [number, number])[] = [
  [1 / 8, 2 / 8],
  [1 / 8, 3 / 8],
  [1 / 8, 5 / 8],
  [3 / 8, 9 / 8],
];

/** ノイズの周期（CPUの何クロックごとに進むか。添え字0がいちばん高い音） */
export const NOISE_PERIODS = [4, 8, 16, 32, 64, 96, 128, 160, 202, 254, 380, 508, 762, 1016, 2034, 4068] as const;
/** DPCMの速さ（1ビットあたりのCPUクロック。添え字15がいちばん速い＝約33kHz） */
export const DMC_RATES = [428, 380, 340, 320, 286, 254, 226, 214, 190, 160, 142, 128, 106, 84, 72, 54] as const;

/** 三角波の32段（15→0→15） */
const TRI_SEQ: readonly number[] = Array.from({ length: 32 }, (_, i) => (i < 16 ? 15 - i : i - 16));

export const PULSE_PERIOD_MAX = 0x7ff;

/** 周波数 → パルス波の周期（整数。実機と同じく丸めるので、高い音ほど音程がずれる） */
export function pulsePeriod(freq: number): number {
  return Math.max(0, Math.min(PULSE_PERIOD_MAX, Math.round(CPU_HZ / (16 * freq) - 1)));
}

/** 周波数 → 三角波の周期（パルス波より1オクターブ低く鳴る作り） */
export function trianglePeriod(freq: number): number {
  return Math.max(0, Math.min(PULSE_PERIOD_MAX, Math.round(CPU_HZ / (32 * freq) - 1)));
}

export function pulseFreq(period: number): number {
  return CPU_HZ / (16 * (period + 1));
}

export function triangleFreq(period: number): number {
  return CPU_HZ / (32 * (period + 1));
}

/** MIDIの音番号 → 周波数 */
export function midiFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** 帯域制限のための小さな補正（PolyBLEP）。角の部分のギザギザ（折り返しの雑音）を抑える */
export function polyBlep(t: number, dt: number): number {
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

export interface Sweep {
  /** 何回の半フレーム（1/120秒）ごとに音程を動かすか（1〜8） */
  period: number;
  /** 動かす量（周期を 2^shift で割った分。1〜7） */
  shift: number;
  /** true で音程が上がる（周期が短くなる） */
  up: boolean;
}

class PulseCh {
  phase = 0;
  period = 0;
  volume = 0;
  duty: Duty = 2;
  sweep: Sweep | null = null;
  private sweepDiv = 0;
  constructor(private readonly ones: boolean) {}

  /** 実機と同じ：周期が8未満、またはスイープの行き先が範囲を越えると鳴らない */
  muted(): boolean {
    if (this.period < 8) return true;
    if (this.sweep && !this.sweep.up && this.period + (this.period >> this.sweep.shift) > PULSE_PERIOD_MAX) return true;
    return false;
  }

  halfFrame(): void {
    const s = this.sweep;
    if (!s) return;
    if (this.sweepDiv <= 0) {
      this.sweepDiv = s.period;
      if (!this.muted() && s.shift > 0) {
        const delta = this.period >> s.shift;
        // パルス波1は1の補数で引く（実機のくせ）
        this.period = s.up ? this.period - delta - (this.ones ? 1 : 0) : this.period + delta;
        this.period = Math.max(0, Math.min(PULSE_PERIOD_MAX, this.period));
      }
    } else this.sweepDiv -= 1;
  }

  resetSweep(): void {
    this.sweepDiv = 0;
  }

  /** 1サンプルぶん。level は音量×出口の倍率 */
  sample(sr: number, gain: number): number {
    const f = pulseFreq(this.period);
    const dt = f / sr;
    this.phase += dt;
    if (this.phase >= 1) this.phase -= Math.floor(this.phase);
    if (this.volume === 0 || this.muted() || gain === 0) return 0;
    const a = this.volume * gain;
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

class TriangleCh {
  phase = 0;
  period = 0;
  on = false;
  sample(sr: number): number {
    // 止めると今の段のまま止まる（実機と同じ。直流はあとのフィルタで消える）
    if (this.on && this.period >= 2) {
      this.phase += triangleFreq(this.period) / sr;
      if (this.phase >= 1) this.phase -= Math.floor(this.phase);
    }
    return TRI_SEQ[Math.floor(this.phase * 32) & 31] ?? 0;
  }
}

class NoiseCh {
  private reg = 1;
  private timer = 0;
  periodIndex = 0;
  short = false;
  volume = 0;
  /** 1サンプルのあいだの平均（高い周期でも折り返しの雑音が出にくい） */
  sample(cycles: number, gain: number): number {
    const period = NOISE_PERIODS[this.periodIndex] ?? 4068;
    let remaining = cycles;
    let high = 0;
    while (remaining > 0) {
      const seg = Math.min(remaining, this.timer);
      if ((this.reg & 1) === 0) high += seg;
      this.timer -= seg;
      remaining -= seg;
      if (this.timer <= 0) {
        const fb = (this.reg ^ (this.reg >> (this.short ? 6 : 1))) & 1;
        this.reg = (this.reg >> 1) | (fb << 14);
        this.timer += period;
      }
    }
    return (this.volume * gain * high) / cycles;
  }
}

export interface DmcSample {
  /** 1ビットの差分（下位ビットから順に読む） */
  bytes: Uint8Array;
  /** 鳴らし始める前の出力（0〜127） */
  start: number;
  /** 速さ（DMC_RATES の添え字） */
  rate: number;
}

class DmcCh {
  level = 0;
  private sample: DmcSample | null = null;
  private bit = 0;
  private timer = 0;
  gain = 1;
  play(s: DmcSample): void {
    this.sample = s;
    this.bit = 0;
    this.timer = 0;
    this.level = s.start;
  }
  stop(): void {
    this.sample = null;
  }
  playing(): boolean {
    return this.sample !== null;
  }
  out(cycles: number): number {
    const s = this.sample;
    if (!s) return this.level;
    const period = DMC_RATES[s.rate] ?? 428;
    let remaining = cycles;
    let acc = 0;
    while (remaining > 0 && this.sample) {
      const seg = Math.min(remaining, period - this.timer);
      acc += this.level * seg;
      remaining -= seg;
      this.timer += seg;
      if (this.timer >= period) {
        this.timer -= period;
        const byte = s.bytes[this.bit >> 3] ?? 0;
        if ((byte >> (this.bit & 7)) & 1) {
          if (this.level <= 125) this.level += 2;
        } else if (this.level >= 2) this.level -= 2;
        this.bit += 1;
        if (this.bit >= s.bytes.length * 8) this.sample = null;
      }
    }
    acc += this.level * remaining;
    return acc / cycles;
  }
}

/** 1チャンネルの出口の倍率（BGMと効果音の音量。どちらが使っているかで変わる） */
export type ChannelGains = [number, number, number, number, number];

export class Apu {
  readonly pulse: [PulseCh, PulseCh] = [new PulseCh(true), new PulseCh(false)];
  readonly tri = new TriangleCh();
  readonly noise = new NoiseCh();
  readonly dmc = new DmcCh();
  /** パルス1・パルス2・三角波・ノイズ・DPCM の倍率（0〜1） */
  gains: ChannelGains = [1, 1, 1, 1, 1];
  private readonly cyclesPerSample: number;
  // フィルタ（ファミコン本体の出口：低域を37Hzあたりから、高域を14kHzあたりから削る）
  private hpPrevIn = 0;
  private hpPrevOut = 0;
  private lp = 0;
  private readonly hpA: number;
  private readonly lpA: number;

  constructor(readonly sampleRate: number) {
    this.cyclesPerSample = CPU_HZ / sampleRate;
    const rc = 1 / (2 * Math.PI * 37);
    this.hpA = rc / (rc + 1 / sampleRate);
    this.lpA = 1 - Math.exp((-2 * Math.PI * Math.min(14000, sampleRate * 0.45)) / sampleRate);
    // 起動時に DPCM の出力を真ん中（64）にしておき、フィルタも無音の状態に落ち着かせる
    // （実機のゲームも最初に書きこむ。しないと最初のDPCMで「ボツッ」と鳴る）
    this.dmc.level = 64;
    this.hpPrevIn = mix(0, this.tri.sample(sampleRate), 0, 64);
  }

  /** 半フレーム（1/120秒）ごとに呼ぶ：スイープを進める */
  halfFrame(): void {
    this.pulse[0].halfFrame();
    this.pulse[1].halfFrame();
  }

  /** out[offset] から count サンプルを書く（足すのではなく上書き） */
  render(out: Float32Array, offset: number, count: number): void {
    const sr = this.sampleRate;
    const [g1, g2, gt, gn, gd] = this.gains;
    for (let i = 0; i < count; i++) {
      const p = this.pulse[0].sample(sr, g1) + this.pulse[1].sample(sr, g2);
      const t = this.tri.sample(sr) * gt;
      const n = this.noise.sample(this.cyclesPerSample, gn);
      const d = this.dmc.out(this.cyclesPerSample) * gd;
      const x = mix(p, t, n, d);
      const hp = this.hpA * (this.hpPrevOut + x - this.hpPrevIn);
      this.hpPrevIn = x;
      this.hpPrevOut = hp;
      this.lp += this.lpA * (hp - this.lp);
      out[offset + i] = this.lp * OUTPUT_GAIN;
    }
  }
}

/** 実機の非線形ミキサー（パルス2つで1組、三角波・ノイズ・DPCMで1組）。出力は0〜1ほど */
export function mix(pulses: number, tri: number, noise: number, dmc: number): number {
  const pulseOut = pulses > 0 ? 95.88 / (8128 / pulses + 100) : 0;
  const tndIn = tri / 8227 + noise / 12241 + dmc / 22638;
  const tndOut = tndIn > 0 ? 159.79 / (1 / tndIn + 100) : 0;
  return pulseOut + tndOut;
}

/** 実機の出力は0〜1ほど。ふつうの曲で最大0.5前後になるように少し上げる */
const OUTPUT_GAIN = 1.6;

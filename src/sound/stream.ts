/**
 * ドライバとAPUを、決まった数ずつ波形にしていく（ブラウザの音の部品が128サンプルずつ欲しがるため）。
 * 効果音はいつもファミコン風の音源（driver）、BGMは params.chip で選んだ音源（driver か gb）で鳴らし、足し合わせる。
 * 純粋な計算だけ。書き出し（render.ts）と同じ順番でフレームと半フレームを進めるので、同じ音になる。
 */
import { Apu, FRAME_HZ } from './apu';
import { type ChannelMeter, type CompiledSeq, Driver, type DriverParams, type Sequencer } from './driver';
import { GbApu } from './gb/apu';
import { GbDriver } from './gb/driver';

export class Stream {
  readonly driver: Driver;
  readonly gb: GbDriver;
  private frame = 0;
  /** 今のフレームの中の位置と長さ（サンプル） */
  private pos = 0;
  private len = 0;
  private samplesBefore = 0;
  private readonly spf: number;

  constructor(readonly sampleRate: number) {
    this.driver = new Driver(new Apu(sampleRate));
    this.gb = new GbDriver(new GbApu(sampleRate));
    this.spf = sampleRate / FRAME_HZ;
  }

  /** 今の曲（どちらの音源で鳴っていても） */
  get music(): Sequencer | null {
    return this.gb.music ?? this.driver.music;
  }

  playMusic(seq: CompiledSeq | null): void {
    const gb = this.driver.params.chip === 'gb';
    this.driver.playMusic(gb ? null : seq);
    this.gb.playMusic(gb ? seq : null);
  }

  setParams(p: Partial<DriverParams>): void {
    const before = this.driver.params;
    const next: DriverParams = { ...before, ...p, mutes: { ...before.mutes, ...(p.mutes ?? {}) } };
    this.driver.params = next;
    this.gb.params = next;
    // 音源を替えたら、同じ曲を頭から鳴らし直す
    if (next.chip !== before.chip && this.music && !this.music.done) this.playMusic(this.music.seq);
  }

  /** チャンネルのようす。効果音が使っているチャンネルは、効果音のほうを見せる */
  meters(): ChannelMeter[] {
    if (this.driver.params.chip !== 'gb') return this.driver.meters;
    return this.driver.meters.map((m, i) => (m.owner === 'sfx' ? m : (this.gb.meters[i] ?? m)));
  }

  private startFrame(): void {
    this.driver.frame();
    if (this.driver.params.chip === 'gb') this.gb.frame();
    const end = Math.round((this.frame + 1) * this.spf);
    this.len = end - this.samplesBefore;
    this.samplesBefore = end;
    this.frame += 1;
    this.pos = 0;
  }

  /** out の先頭から count サンプルを書く */
  fill(out: Float32Array, count: number): void {
    let i = 0;
    while (i < count) {
      if (this.pos >= this.len) this.startFrame();
      const half = this.len >> 1;
      const stop = this.pos < half ? half : this.len;
      const k = Math.min(count - i, stop - this.pos);
      this.driver.apu.render(out, i, k);
      if (this.driver.params.chip === 'gb') this.gb.apu.add(out, i, k);
      i += k;
      this.pos += k;
      if (this.pos === half || this.pos === this.len) this.driver.apu.halfFrame();
    }
  }
}

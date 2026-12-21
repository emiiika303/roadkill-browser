/**
 * ドライバとAPUを、決まった数ずつ波形にしていく（ブラウザの音の部品が128サンプルずつ欲しがるため）。
 * 純粋な計算だけ。書き出し（render.ts）と同じ順番でフレームと半フレームを進めるので、同じ音になる。
 */
import { Apu, FRAME_HZ } from './apu';
import { Driver } from './driver';

export class Stream {
  readonly driver: Driver;
  private frame = 0;
  /** 今のフレームの中の位置と長さ（サンプル） */
  private pos = 0;
  private len = 0;
  private samplesBefore = 0;
  private readonly spf: number;

  constructor(readonly sampleRate: number) {
    this.driver = new Driver(new Apu(sampleRate));
    this.spf = sampleRate / FRAME_HZ;
  }

  private startFrame(): void {
    this.driver.frame();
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
      i += k;
      this.pos += k;
      if (this.pos === half || this.pos === this.len) this.driver.apu.halfFrame();
    }
  }
}

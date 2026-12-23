/**
 * 曲と効果音を、その場で波形に書き出す（純粋な関数）。WAVの書き出しとテストで使う。
 * ブラウザで鳴らすときも同じ Driver と Apu を使うので、書き出した音と同じ音になる。
 */
import { Apu, FRAME_HZ } from './apu';
import { GbApu } from './gb/apu';
import { GbDriver } from './gb/driver';
import { compile, Driver, defaultParams, type DriverParams, type Sequence } from './driver';

/** 1フレームぶんを鳴らす（半フレームごとにスイープを進める） */
export function renderFrame(driver: Driver, out: Float32Array, pos: number, count: number): void {
  driver.frame();
  const half = count >> 1;
  driver.apu.render(out, pos, half);
  driver.apu.halfFrame();
  driver.apu.render(out, pos + half, count - half);
  driver.apu.halfFrame();
}

export interface SongRender {
  samples: Float32Array<ArrayBuffer>;
  /** くり返す曲：くり返しの始まりと終わり（サンプル位置）。2周目を継ぎ目なくくり返せる */
  loopStart: number | null;
  loopEnd: number | null;
}

/**
 * 曲を波形にする。くり返す曲は「前奏＋2周」を書き、2周目の始まりと終わりを返す
 * （2周目は1周目の余韻を受けて始まるので、そこをくり返すと継ぎ目が出ない）。
 * 1回で終わる曲は、終わりのあとに余韻を足す。
 */
export function renderSong(song: Sequence, sampleRate: number, params: Partial<DriverParams> = {}, maxSeconds = 600): SongRender {
  const full: DriverParams = { ...defaultParams(), ...params };
  const loop = song.loop && full.loop;
  full.loop = loop;
  const gb = full.chip === 'gb' ? new GbDriver(new GbApu(sampleRate)) : null;
  const nes = gb ? null : new Driver(new Apu(sampleRate));
  const driver = (gb ?? nes) as GbDriver | Driver;
  driver.params = full;
  driver.playMusic(compile(song));
  const spf = sampleRate / FRAME_HZ;
  const max = Math.round(maxSeconds * sampleRate);
  const buf = new Float32Array(max);
  let pos = 0;
  let frame = 0;
  const marks: number[] = [];
  let tail = -1;
  while (pos < max) {
    const music = driver.music;
    const before = music?.loops ?? 0;
    const end = Math.min(max, Math.round((frame + 1) * spf));
    if (nes) renderFrame(nes, buf, pos, end - pos);
    else if (gb) {
      gb.frame();
      gb.apu.add(buf, pos, end - pos);
    }
    if (music && music.loops !== before) marks.push(pos);
    frame += 1;
    pos = end;
    if (loop && marks.length >= 2) break;
    if (!loop && music?.done && tail < 0) tail = pos + Math.round(1.5 * sampleRate);
    if (tail >= 0 && pos >= tail) break;
  }
  const samples = buf.slice(0, pos);
  if (loop && marks.length >= 2) {
    // 2周目の終わりで切る：[前奏][1周目][2周目]。くり返すのは2周目
    const start = marks[0] as number;
    const stop = marks[1] as number;
    return { samples: samples.slice(0, stop), loopStart: start, loopEnd: stop };
  }
  return { samples, loopStart: null, loopEnd: null };
}

/** 効果音を波形にする（鳴り終わって0.3秒まで） */
export function renderSfx(sfx: Sequence, sampleRate: number, params: Partial<DriverParams> = {}): Float32Array<ArrayBuffer> {
  const driver = new Driver(new Apu(sampleRate));
  driver.params = { ...defaultParams(), ...params };
  const ok = driver.playSfx(compile(sfx));
  if (!ok) return new Float32Array(0);
  const spf = sampleRate / FRAME_HZ;
  const max = Math.round(10 * sampleRate);
  const buf = new Float32Array(max);
  let pos = 0;
  let frame = 0;
  let tail = -1;
  while (pos < max) {
    const end = Math.min(max, Math.round((frame + 1) * spf));
    renderFrame(driver, buf, pos, end - pos);
    frame += 1;
    pos = end;
    if (tail < 0 && !driver.sfxActive() && !driver.apu.dmc.playing()) tail = pos + Math.round(0.3 * sampleRate);
    if (tail >= 0 && pos >= tail) break;
  }
  return buf.slice(0, pos);
}

/** 試聴用：くり返す曲を「全体＋くり返し部分をもう少し」にして、終わりを小さくしていく */
export function withLoopPreview(r: SongRender, sampleRate: number, extraSeconds = 8, fadeSeconds = 3): Float32Array<ArrayBuffer> {
  if (r.loopStart === null || r.loopEnd === null) return r.samples;
  const loopLen = r.loopEnd - r.loopStart;
  const extra = Math.min(loopLen, Math.round(extraSeconds * sampleRate));
  const fade = Math.round(fadeSeconds * sampleRate);
  const out = new Float32Array(r.samples.length + extra);
  out.set(r.samples);
  for (let i = 0; i < extra; i++) {
    const k = i < extra - fade ? 1 : (extra - i) / fade;
    out[r.samples.length + i] = (r.samples[r.loopStart + i] ?? 0) * k;
  }
  return out;
}

/**
 * 環境音：雨音（くり返し）とラジオのノイズ（1回）。音量はBGMと同じ設定に従う。
 */
import { duckMusic } from './music';
import { renderRadio, renderRain } from './noise';
import { musicOutput, whenUnlocked } from './output';

export type RainLevel = 'off' | 'outdoor' | 'indoor';

const SAMPLE_RATE = 24000;
/** 外では曲の下にしく大きさ、屋内では小さく */
const RAIN_GAIN: Record<RainLevel, number> = { off: 0, outdoor: 0.6, indoor: 0.18 };

let wanted: RainLevel = 'off';
let rain: { ctx: AudioContext; gain: GainNode } | null = null;
let rainData: Float32Array<ArrayBuffer> | null = null;
let radioData: Float32Array<ArrayBuffer> | null = null;

function applyRain(): void {
  const o = musicOutput();
  if (!o) return;
  if (!rain || rain.ctx !== o.ctx) {
    if (wanted === 'off') return;
    rainData ??= renderRain(SAMPLE_RATE);
    const buffer = o.ctx.createBuffer(1, rainData.length, SAMPLE_RATE);
    buffer.copyToChannel(rainData, 0);
    const src = o.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const gain = o.ctx.createGain();
    gain.gain.value = 0;
    src.connect(gain).connect(o.out);
    src.start();
    rain = { ctx: o.ctx, gain };
  }
  rain.gain.gain.setTargetAtTime(RAIN_GAIN[wanted], o.ctx.currentTime, 0.35);
}

/** 雨音の大きさを変える（同じなら何もしない） */
export function setRain(level: RainLevel): void {
  if (level === wanted) return;
  wanted = level;
  whenUnlocked(applyRain);
  applyRain();
}

/** ラジオのノイズを1回鳴らす（そのあいだ曲を小さくする） */
export function playRadio(): void {
  const o = musicOutput();
  if (!o) return;
  radioData ??= renderRadio(SAMPLE_RATE);
  const buffer = o.ctx.createBuffer(1, radioData.length, SAMPLE_RATE);
  buffer.copyToChannel(radioData, 0);
  const src = o.ctx.createBufferSource();
  src.buffer = buffer;
  const gain = o.ctx.createGain();
  gain.gain.value = 0.9;
  src.connect(gain).connect(o.out);
  src.start();
  duckMusic(buffer.duration);
}

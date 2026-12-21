/**
 * DPCMチャンネルで鳴らす「録音」を、コードで作る（純粋な関数）。
 * 実機と同じ1ビットの差分（1つ進むごとに出力を±2）に変換するので、ざらついた低い音になる。
 * 外の音源は使わない。ざらつきは固定シードの Rng で作るので、毎回同じ録音になる。
 */
import { Rng } from '../core/rng';
import { CPU_HZ, DMC_RATES, type DmcSample } from './apu';

/** 波形（-1〜1、t秒の値）を1ビットの差分にする */
export function encodeDpcm(wave: (t: number) => number, seconds: number, rate: number, start = 64): DmcSample {
  const bitHz = CPU_HZ / (DMC_RATES[rate] ?? 428);
  const bits = Math.ceil((seconds * bitHz) / 8) * 8;
  const bytes = new Uint8Array(bits / 8);
  let level = start;
  for (let i = 0; i < bits; i++) {
    const target = start + Math.max(-1, Math.min(1, wave(i / bitHz))) * 62;
    if (target > level) {
      bytes[i >> 3] = (bytes[i >> 3] ?? 0) | (1 << (i & 7));
      if (level <= 125) level += 2;
    } else if (level >= 2) level -= 2;
  }
  return { bytes, start, rate };
}

const TAU = Math.PI * 2;

/** 音程が下がっていく正弦波（太鼓の胴鳴り） */
function boom(from: number, to: number, sweep: number, decay: number): (t: number) => number {
  let phase = 0;
  let last = 0;
  return (t) => {
    const k = Math.min(1, t / sweep);
    const f = from * Math.pow(to / from, k);
    phase += f * (t - last);
    last = t;
    return Math.sin(TAU * phase) * Math.exp(-t / decay);
  };
}

function noiseSource(seed: number): () => number {
  const rng = new Rng(seed);
  return () => rng.next() * 2 - 1;
}

/** 低い太鼓（戦闘のバスドラ） */
function kick(): DmcSample {
  return encodeDpcm(boom(170, 48, 0.09, 0.07), 0.18, 15);
}

/** 短く固い太鼓（低音を控えめにした、速い曲のバスドラ）。頭に小さなざらつきを足して輪郭を出す */
function punch(): DmcSample {
  const n = noiseSource(23);
  const b = boom(240, 90, 0.035, 0.04);
  return encodeDpcm((t) => b(t) * 0.75 + n() * 0.35 * Math.exp(-t / 0.006), 0.11, 15);
}

/** 遠くで何かが落ちる・叩かれるような、低く重い音 */
function thud(): DmcSample {
  const n = noiseSource(11);
  const b = boom(95, 38, 0.2, 0.16);
  return encodeDpcm((t) => b(t) * 0.9 + n() * 0.25 * Math.exp(-t / 0.02), 0.45, 12);
}

/** 遠くで鳴る、くぐもった重い音（曲の区切りに使う。小さめ） */
function far(): DmcSample {
  const b = boom(62, 36, 0.3, 0.3);
  return encodeDpcm((t) => b(t) * 0.5, 0.9, 9);
}

/** 心臓の鼓動（ドクン：低い2つの音） */
function heart(): DmcSample {
  const lub = boom(70, 46, 0.08, 0.05);
  const dub = boom(84, 52, 0.07, 0.04);
  return encodeDpcm((t) => (t < 0.17 ? lub(t) : dub(t - 0.17) * 0.8), 0.4, 10);
}

/** 銃声の芯：ざらついた破裂 */
function blast(): DmcSample {
  const n = noiseSource(23);
  const b = boom(140, 50, 0.06, 0.06);
  let held = 0;
  let step = -1;
  return encodeDpcm((t) => {
    // 少し間引いたノイズで、粗い破裂にする
    const k = Math.floor(t * 9000);
    if (k !== step) {
      step = k;
      held = n();
    }
    return held * Math.exp(-t / 0.045) + b(t) * 0.7;
  }, 0.24, 15);
}

/** 感染者の叫び：上ずってゆれる声。「アー」の響き（900Hzと2300Hzあたり）を強くする */
function scream(): DmcSample {
  const n = noiseSource(37);
  let phase = 0;
  let last = 0;
  let jitter = 0;
  return encodeDpcm((t) => {
    const env = Math.min(1, t / 0.05) * (t < 0.5 ? 1 : Math.max(0, 1 - (t - 0.5) / 0.25));
    const glide = t < 0.25 ? 330 + (t / 0.25) * 330 : 660 - ((t - 0.25) / 0.5) * 180;
    jitter += (n() * 0.5 - jitter) * 0.08;
    const f = glide * (1 + 0.03 * Math.sin(TAU * 11 * t) + 0.04 * jitter);
    phase += f * (t - last);
    last = t;
    let v = 0;
    for (let h = 1; h <= 8; h++) {
      const hf = f * h;
      const formant = Math.exp(-(((hf - 900) / 450) ** 2)) + 0.6 * Math.exp(-(((hf - 2300) / 600) ** 2));
      v += Math.sin(TAU * phase * h) * (formant + 0.08) / h ** 0.3;
    }
    return (v * 0.45 + n() * 0.25) * env;
  }, 0.78, 13);
}

export const DPCM_SAMPLES: Record<string, DmcSample> = {
  kick: kick(),
  punch: punch(),
  thud: thud(),
  far: far(),
  heart: heart(),
  blast: blast(),
  scream: scream(),
};

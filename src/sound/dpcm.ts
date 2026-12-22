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

// ─────────────────────────────────────────────
// ホラー調の効果音の素材（2026-12-22）。どれも低く、こもった音にする。外の音源は使わない
// ─────────────────────────────────────────────

type Wave = (t: number) => number;

/** こもったノイズ：fc（Hz）より上を丸める。音の大きさは fc によらずほぼ同じ */
function dull(seed: number): (t: number, fc: number) => number {
  const n = noiseSource(seed);
  let last = 0;
  let a1 = 0;
  let a2 = 0;
  return (t, fc) => {
    const dt = Math.max(1e-6, t - last);
    last = t;
    const a = 1 - Math.exp(-TAU * fc * dt);
    a1 += (n() - a1) * a;
    a2 += (a1 - a2) * a;
    return Math.max(-1, Math.min(1, a2 / Math.sqrt(a + 1e-6)));
  };
}

/** 響き（共鳴）：入れた音のうち f（Hz）のあたりだけが、decay 秒ほど鳴り続ける */
function resonator(f: number, decay: number): (x: number, t: number) => number {
  let y1 = 0;
  let y2 = 0;
  let last = 0;
  return (x, t) => {
    const dt = Math.max(1e-6, t - last);
    last = t;
    const r = Math.exp(-dt / decay);
    const y = 2 * r * Math.cos(TAU * f * dt) * y1 - r * r * y2 + x * Math.sin(TAU * f * dt);
    y2 = y1;
    y1 = y;
    return y;
  };
}

/** 倍音のそろわない響き（鉄・鐘） */
function partials(list: readonly (readonly [f: number, amp: number, decay: number])[]): Wave {
  return (t) => list.reduce((v, [f, a, d]) => v + a * Math.sin(TAU * f * t) * Math.exp(-t / d), 0);
}

/** のどの声：低い声の高さ f0 と、口の形（強く響く高さ）で作る。rough は声の割れ方 */
function throat(seed: number, f0: (t: number) => number, formants: readonly (readonly [f: number, width: number, amp: number])[], rough: number, air: number): Wave {
  const n = noiseSource(seed);
  let phase = 0;
  let last = 0;
  let jitter = 0;
  return (t) => {
    jitter += (n() - jitter) * 0.02;
    const f = f0(t) * (1 + jitter * rough);
    phase += f * (t - last);
    last = t;
    let v = 0;
    for (let h = 1; h <= 12; h++) {
      const hf = f * h;
      let g = 0.05;
      for (const [ff, w, a] of formants) g += a * Math.exp(-(((hf - ff) / w) ** 2));
      v += Math.sin(TAU * phase * h) * g;
    }
    // 声帯が1回おきにしか閉じない「つぶれた声」
    const crush = 1 - rough * 0.5 * (1 + Math.sin(Math.PI * phase));
    return v * crush + n() * air;
  };
}

const rise = (t: number, a: number): number => Math.min(1, t / a);
const until = (t: number, end: number, len: number): number => Math.max(0, Math.min(1, (end - t) / len));
const glide = (t: number, points: readonly (readonly [t: number, v: number])[]): number => {
  let prev = points[0] ?? [0, 0];
  for (const p of points) {
    if (t < p[0]) return prev[1] + ((p[1] - prev[1]) * (t - prev[0])) / Math.max(1e-6, p[0] - prev[0]);
    prev = p;
  }
  return prev[1];
};

/** 肉を打つ、こもった音 */
function meat(): DmcSample {
  const n = dull(101);
  const b = boom(150, 52, 0.07, 0.07);
  return encodeDpcm((t) => b(t) * 0.85 + n(t, 250 + 900 * Math.exp(-t / 0.03)) * 0.7 * Math.exp(-t / 0.05), 0.24, 14);
}

/** 濡れたものに刺さり、引き抜く音 */
function wet(): DmcSample {
  const n = dull(103);
  const b = boom(120, 60, 0.05, 0.05);
  return encodeDpcm((t) => {
    const squish = Math.sin(TAU * (9 + 14 * t) * t) ** 2;
    const env = Math.exp(-t / 0.05) + 0.8 * rise(Math.max(0, t - 0.12), 0.05) * until(t, 0.34, 0.12);
    return b(t) * 0.6 + n(t, 220 + 900 * squish) * (0.35 + 0.65 * squish) * env;
  }, 0.36, 14);
}

/** 重いもので打ち、骨が砕ける音 */
function crush(): DmcSample {
  const n = dull(107);
  const b = boom(125, 36, 0.14, 0.12);
  const crack = resonator(520, 0.008);
  const at = [0.012, 0.034, 0.052, 0.085, 0.13];
  return encodeDpcm((t) => {
    const snap = at.reduce((v, x, i) => (t >= x ? v + Math.exp(-(t - x) / 0.004) * (1 - i * 0.13) : v), 0);
    return b(t) * 0.8 + crack(n(t, 1800) * snap, t) * 0.2 + n(t, 300) * 0.4 * Math.exp(-t / 0.07);
  }, 0.42, 14);
}

/** ひざ、続いて体が床に落ちる音 */
function collapse(): DmcSample {
  const n = dull(109);
  const knee = boom(100, 55, 0.06, 0.05);
  const body = boom(82, 34, 0.18, 0.15);
  return encodeDpcm((t) => {
    const u = t - 0.17;
    const a = knee(t) * 0.55 + n(t, 420) * 0.35 * Math.exp(-t / 0.03);
    return u < 0 ? a : a + body(u) * 0.95 + n(t, 380) * 0.5 * Math.exp(-u / 0.07);
  }, 0.62, 12);
}

/** 重くにごった鉄（車の部品・取っ手）。高い響きは入れない */
function iron(): DmcSample {
  const n = dull(113);
  const p = partials([[104, 0.5, 0.12], [171, 0.4, 0.16], [262, 0.28, 0.12], [397, 0.18, 0.07], [583, 0.1, 0.04]]);
  return encodeDpcm((t) => p(t) * 0.75 + n(t, 700) * 0.5 * Math.exp(-t / 0.012), 0.4, 14);
}

/** 古い木の戸がきしむ音（引っかかってはすべる） */
function creak(): DmcSample {
  const n = noiseSource(127);
  const low = resonator(310, 0.012);
  const mid = resonator(640, 0.007);
  let phase = 0;
  let last = 0;
  let wob = 0;
  return encodeDpcm((t) => {
    wob += (n() - wob) * 0.01;
    phase += glide(t, [[0, 24], [0.16, 62], [0.3, 44], [0.46, 78], [0.6, 30]]) * (1 + wob * 1.5) * (t - last);
    last = t;
    let kick = 0;
    if (phase >= 1) {
      phase -= Math.floor(phase);
      kick = 1;
    }
    const env = rise(t, 0.05) * until(t, 0.62, 0.12);
    return (low(kick * 2, t) + mid(kick * 1.6, t)) * env;
  }, 0.62, 14);
}

/** 重い戸が閉まる音 */
function slam(): DmcSample {
  const n = dull(131);
  const b = boom(92, 34, 0.16, 0.15);
  return encodeDpcm((t) => b(t) * 0.9 + n(t, 200 + 700 * Math.exp(-t / 0.02)) * 0.7 * Math.exp(-t / 0.05), 0.45, 12);
}

/** すぐそばで吐く、しめった息 */
function breath(): DmcSample {
  const n = dull(137);
  const r1 = resonator(430, 0.004);
  const r2 = resonator(900, 0.002);
  return encodeDpcm((t) => {
    const x = n(t, 1500) * rise(t, 0.16) * until(t, 0.62, 0.4);
    return x * 0.1 + r1(x, t) * 0.03 + r2(x, t) * 0.03;
  }, 0.62, 14);
}

/** 低いうめき */
function groan(): DmcSample {
  const v = throat(139, (t) => glide(t, [[0, 84], [0.18, 108], [0.7, 66]]), [[330, 130, 0.5], [720, 160, 0.25]], 0.5, 0.05);
  return encodeDpcm((t) => v(t) * 0.75 * rise(t, 0.08) * until(t, 0.72, 0.3), 0.72, 14);
}

/** 感染者の叫び：低いところから割れながら上がり、力つきて落ちる */
function howl(): DmcSample {
  const v = throat(149, (t) => glide(t, [[0, 120], [0.14, 245], [0.42, 225], [0.78, 118]]), [[560, 200, 0.5], [1050, 220, 0.3]], 0.85, 0.16);
  return encodeDpcm((t) => v(t) * 1.3 * rise(t, 0.04) * until(t, 0.78, 0.25), 0.78, 14);
}

/** 体の中で何かが泡立つ音 */
function gurgle(): DmcSample {
  const n = dull(151);
  const at = [0.02, 0.1, 0.16, 0.25, 0.31, 0.38, 0.49, 0.56];
  return encodeDpcm((t) => {
    let v = n(t, 160) * 0.35;
    at.forEach((x, i) => {
      const u = t - x;
      if (u >= 0 && u < 0.09) v += Math.sin(TAU * (90 + (i % 3) * 28 + 900 * u) * u) * Math.sin((Math.PI * u) / 0.09) * 0.75;
    });
    return v * 0.65 * until(t, 0.7, 0.15);
  }, 0.7, 13);
}

/** 遠くの寺の、低くにごった鐘 */
function bell(): DmcSample {
  const p = partials([[73, 0.4, 0.9], [74.6, 0.25, 0.9], [147, 0.26, 0.6], [176, 0.22, 0.5], [219, 0.14, 0.35], [331, 0.1, 0.18]]);
  const n = dull(157);
  return encodeDpcm((t) => (p(t) * 0.7 + n(t, 400) * 0.25 * Math.exp(-t / 0.02)) * until(t, 1.05, 0.5), 1.05, 12);
}

/** 胸の内側から聞こえる鼓動。スマホでも分かるように、こもった中くらいの高さを少し足す */
function pulse(): DmcSample {
  const n = dull(163);
  const lub = boom(105, 44, 0.09, 0.06);
  const dub = boom(120, 50, 0.07, 0.045);
  return encodeDpcm((t) => {
    const u = t - 0.19;
    const a = lub(t) + n(t, 260) * 0.35 * Math.exp(-t / 0.03);
    return u < 0 ? a : a + dub(u) * 0.7 + n(t, 260) * 0.2 * Math.exp(-u / 0.025);
  }, 0.42, 12);
}

/** 厚い木の戸を、こぶしで叩く音 */
function rap(): DmcSample {
  const n = dull(167);
  const b = boom(175, 105, 0.03, 0.035);
  const panel = resonator(265, 0.02);
  return encodeDpcm((t) => b(t) * 0.6 + panel(n(t, 1200) * Math.exp(-t / 0.006), t) * 0.12, 0.17, 14);
}

/** 重い銃声の芯。破裂がすぐにつぶれ、低い響きが残る */
function gun(): DmcSample {
  const n = dull(173);
  const b = boom(160, 34, 0.12, 0.13);
  return encodeDpcm((t) => b(t) * 0.75 + n(t, 180 + 3200 * Math.exp(-t / 0.03)) * 0.95 * Math.exp(-t / 0.09), 0.46, 15);
}

/** 炎が立ち上がる、低い轟き */
function roar(): DmcSample {
  const n = dull(179);
  const flick = dull(181);
  return encodeDpcm((t) => {
    const env = rise(t, 0.1) * until(t, 0.85, 0.55);
    return n(t, 150 + 420 * rise(t, 0.16) * until(t, 0.7, 0.5)) * env * (0.75 + 0.6 * flick(t, 14));
  }, 0.85, 14);
}

/** 静けさを破る一撃：床が抜けるような低音と、つぶれた叫び */
function shock(): DmcSample {
  const n = dull(191);
  const b = boom(140, 30, 0.22, 0.22);
  const v = throat(193, (t) => glide(t, [[0, 210], [0.5, 90]]), [[620, 220, 0.5], [1150, 240, 0.25]], 0.9, 0.2);
  return encodeDpcm((t) => b(t) * 0.55 + v(t) * 0.6 * Math.exp(-t / 0.2) + n(t, 200 + 2000 * Math.exp(-t / 0.06)) * 0.55 * Math.exp(-t / 0.12), 0.8, 14);
}

export const DPCM_SAMPLES: Record<string, DmcSample> = {
  kick: kick(),
  punch: punch(),
  thud: thud(),
  far: far(),
  heart: heart(),
  blast: blast(),
  scream: scream(),
  meat: meat(),
  wet: wet(),
  crush: crush(),
  collapse: collapse(),
  iron: iron(),
  creak: creak(),
  slam: slam(),
  breath: breath(),
  groan: groan(),
  howl: howl(),
  gurgle: gurgle(),
  bell: bell(),
  pulse: pulse(),
  rap: rap(),
  gun: gun(),
  roar: roar(),
  shock: shock(),
};

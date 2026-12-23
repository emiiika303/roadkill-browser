/**
 * 音のドライバ（ファミコンのゲームに入っていた「サウンドドライバ」のまね）。純粋な計算だけでできている。
 * 1フレーム（1/60秒）ごとに楽譜を読み進め、音色の動き（音量・音程・デューティ比の変化）を計算して、APUに書きこむ。
 *
 * BGMと効果音は同じ5チャンネルを取り合う。効果音が使うチャンネルは、そのあいだBGMの音が消える
 * （BGMは裏で進み続け、効果音が終わるとすぐ戻る。実機のゲームと同じ）。
 */
import { Apu, type Duty, type Sweep, midiFreq, pulsePeriod, trianglePeriod, PULSE_PERIOD_MAX, FRAME_HZ } from './apu';
import { DPCM_SAMPLES } from './dpcm';
import { parseTrack, type ParsedTrack, type SeqEvent, type TrackKind } from './mml';

export type ChannelId = 'p1' | 'p2' | 'tri' | 'noise' | 'dpcm';
export const CHANNELS: readonly ChannelId[] = ['p1', 'p2', 'tri', 'noise', 'dpcm'];

/** 音色の動き（1フレームに1つずつ進む値の列） */
export interface Macro {
  seq: number[];
  /** 終わりまで来たら、この位置へ戻ってくり返す */
  loop?: number;
  /** 音を離すまでは、この位置の手前で止まる（またはくり返す）。離すとここから先へ進む */
  release?: number;
}

/**
 * 音色。どれも省略できる。
 *   vol   音量（0〜15）
 *   arp   音程のずれ（半音）。速い分散和音や、打楽器の音の高さの動きに使う
 *   pitch 音程の動き（周期の単位、たまっていく。正の数で上がる）
 *   duty  デューティ比（0=12.5% 1=25% 2=50% 3=75%）。ノイズでは 1 で短い周期（金属的な音）
 *   sweep パルス波のハードウェアのスイープ（音程を自動で動かす）
 */
export interface Instrument {
  vol?: Macro;
  arp?: Macro;
  pitch?: Macro;
  duty?: Macro;
  sweep?: Sweep;
}

export interface Track {
  ch: ChannelId;
  /** 最初の音色 */
  inst: string;
  notes?: string;
  /** ほかのチャンネルを遅らせて小さくまねる（ファミコンでよく使われた「やまびこ」） */
  echoOf?: { ch: ChannelId; rows: number; quieter: number; inst?: string };
}

export interface Sequence {
  id: string;
  title: string;
  /** 何をねらった音か（試聴画面に出す） */
  note: string;
  /** 1行の長さ（フレーム数）。配列ならその順にくり返す（はね・もたつき） */
  speed: number | number[];
  /** 1拍の行数（テンポ表示のため）。初期値4 */
  rowsPerBeat?: number;
  loop: boolean;
  /** くり返すときに戻る行（前奏のある曲） */
  loopRow?: number;
  instruments: Record<string, Instrument>;
  tracks: Track[];
}

export interface SongData extends Sequence {
  /** 夜に音を抜くチャンネル */
  night?: ChannelId[];
}

export interface SfxData extends Sequence {
  /** 高いほど優先。鳴っている効果音より低い効果音は、そのチャンネルを奪えない */
  priority: number;
}

export interface CompiledSeq {
  data: Sequence;
  tracks: Map<ChannelId, ParsedTrack>;
  rows: number;
}

const KIND: Record<ChannelId, TrackKind> = { p1: 'tone', p2: 'tone', tri: 'tone', noise: 'noise', dpcm: 'dpcm' };

/** 楽譜を読みこみ、チャンネルごとの出来事の列にする。書き方の誤り・長さの不ぞろいは例外で知らせる */
export function compile(data: Sequence): CompiledSeq {
  const tracks = new Map<ChannelId, ParsedTrack>();
  let rows = -1;
  for (const t of data.tracks) {
    if (tracks.has(t.ch)) throw new Error(`${data.id}：チャンネルが重なっている（${t.ch}）`);
    if (!data.instruments[t.inst]) throw new Error(`${data.id}：音色がない（${t.inst}）`);
    if (t.notes === undefined) continue;
    const parsed = parseTrack(t.notes, KIND[t.ch], t.inst);
    for (const ev of parsed.events) {
      if (!data.instruments[ev.inst]) throw new Error(`${data.id}/${t.ch}：音色がない（${ev.inst}）`);
      if (ev.sample !== undefined && !DPCM_SAMPLES[ev.sample]) throw new Error(`${data.id}：録音がない（${ev.sample}）`);
    }
    if (rows >= 0 && parsed.rows !== rows) throw new Error(`${data.id}：${t.ch} の長さ ${parsed.rows} 行が、ほかと違う（${rows} 行）`);
    rows = parsed.rows;
    tracks.set(t.ch, parsed);
  }
  if (rows <= 0) throw new Error(`${data.id}：楽譜がない`);
  for (const t of data.tracks) {
    if (!t.echoOf) continue;
    const src = tracks.get(t.echoOf.ch);
    if (!src) throw new Error(`${data.id}：まねる元がない（${t.echoOf.ch}）`);
    if (t.echoOf.inst && !data.instruments[t.echoOf.inst]) throw new Error(`${data.id}：音色がない（${t.echoOf.inst}）`);
    const loopRow = data.loopRow ?? 0;
    const events: SeqEvent[] = [];
    for (const ev of src.events) {
      let row = ev.row + t.echoOf.rows;
      if (row >= rows) {
        if (!data.loop) continue;
        row = row - rows + loopRow;
      }
      events.push({ ...ev, row, vol: Math.max(0, ev.vol - t.echoOf.quieter), inst: t.echoOf.inst ?? ev.inst });
    }
    events.sort((a, b) => a.row - b.row);
    tracks.set(t.ch, { events, rows });
  }
  const loopRow = data.loopRow ?? 0;
  if (loopRow < 0 || loopRow >= rows) throw new Error(`${data.id}：戻る行が範囲の外`);
  return { data, tracks, rows };
}

/** 1チャンネルの、1フレームぶんの出力 */
export interface ChanOut {
  /** 鳴っているか */
  on: boolean;
  /** 音量（0〜15）。三角波は on だけを見る */
  volume: number;
  period: number;
  duty: Duty;
  /** この1フレームで音を鳴らし直した（パルス波の波形の位置を頭に戻す） */
  restart: boolean;
  sweep: Sweep | null;
  /** ノイズ：周期の添え字（0がいちばん高い）と、短い周期か */
  noiseIndex: number;
  short: boolean;
  /** DPCM：鳴らし始める録音・止める */
  dmcStart: string | null;
  dmcStop: boolean;
}

function silent(): ChanOut {
  return { on: false, volume: 0, period: 0, duty: 2, restart: false, sweep: null, noiseIndex: 0, short: false, dmcStart: null, dmcStop: false };
}

export function macroAt(m: Macro | undefined, pos: number, fallback: number): number {
  if (!m || m.seq.length === 0) return fallback;
  return m.seq[Math.min(pos, m.seq.length - 1)] ?? fallback;
}

function macroNext(m: Macro | undefined, pos: number, released: boolean): number {
  if (!m) return pos + 1;
  const end = !released && m.release !== undefined ? m.release : m.seq.length;
  if (pos + 1 < end) return pos + 1;
  const canLoop = m.loop !== undefined && m.loop < end && (!released || m.release === undefined || m.loop >= m.release);
  if (canLoop) return m.loop as number;
  return Math.max(0, end - 1);
}

class Voice {
  idx = 0;
  active = false;
  pitch = 0;
  /** 今の音程（セント）。ポルタメントで目標へ近づく */
  cents = 0;
  inst: Instrument = {};
  instName = '';
  vol = 15;
  vib: SeqEvent['vib'] = null;
  porta = 0;
  released = false;
  frame = 0;
  pos = { vol: 0, arp: 0, pitch: 0, duty: 0 };
  pitchAcc = 0;
  trigger = false;
  dmcStart: string | null = null;
  dmcStop = false;
  constructor(
    readonly ch: ChannelId,
    readonly track: ParsedTrack,
  ) {}

  apply(ev: SeqEvent, instruments: Record<string, Instrument>): void {
    if (ev.kind === 'rest') {
      this.active = false;
      if (this.ch === 'dpcm') this.dmcStop = true;
      return;
    }
    if (ev.kind === 'release') {
      this.released = true;
      const i = this.inst;
      if (i.vol?.release !== undefined) this.pos.vol = i.vol.release;
      if (i.arp?.release !== undefined) this.pos.arp = i.arp.release;
      if (i.pitch?.release !== undefined) this.pos.pitch = i.pitch.release;
      if (i.duty?.release !== undefined) this.pos.duty = i.duty.release;
      return;
    }
    const glide = ev.porta > 0 && this.active;
    this.active = true;
    this.pitch = ev.pitch;
    if (!glide) this.cents = ev.pitch * 100;
    this.inst = instruments[ev.inst] ?? {};
    this.instName = ev.inst;
    this.vol = ev.vol;
    this.vib = ev.vib;
    this.porta = ev.porta;
    this.released = false;
    this.frame = 0;
    this.pos = { vol: 0, arp: 0, pitch: 0, duty: 0 };
    this.pitchAcc = 0;
    this.trigger = !glide;
    if (this.ch === 'dpcm' && ev.sample) this.dmcStart = ev.sample;
  }
}

/** 楽譜を1つ鳴らす（BGMにも効果音にも使う） */
export class Sequencer {
  readonly voices: Voice[];
  row = 0;
  private rowClock = 0;
  /** くり返した回数（書き出しで継ぎ目の位置を知るため） */
  loops = 0;
  done = false;
  constructor(readonly seq: CompiledSeq) {
    this.voices = [...seq.tracks.entries()].map(([ch, t]) => new Voice(ch, t));
  }

  private rowFrames(row: number): number {
    const s = this.seq.data.speed;
    if (typeof s === 'number') return s;
    return s[row % s.length] ?? 6;
  }

  private seek(row: number): void {
    for (const v of this.voices) {
      v.idx = v.track.events.findIndex((e) => e.row >= row);
      if (v.idx < 0) v.idx = v.track.events.length;
    }
  }

  /** 1フレーム進める。tempo は速さの倍率（1でそのまま）。loop を false にすると、くり返す曲も1周で終える */
  tick(tempo: number, loop: boolean): void {
    if (this.done) return;
    while (this.rowClock <= 0) {
      if (this.row >= this.seq.rows) {
        if (loop && this.seq.data.loop) {
          this.row = this.seq.data.loopRow ?? 0;
          this.seek(this.row);
          this.loops += 1;
        } else {
          this.done = true;
          for (const v of this.voices) v.active = false;
          return;
        }
      }
      for (const v of this.voices) {
        let ev = v.track.events[v.idx];
        while (ev && ev.row === this.row) {
          v.apply(ev, this.seq.data.instruments);
          v.idx += 1;
          ev = v.track.events[v.idx];
        }
      }
      this.rowClock += this.rowFrames(this.row) / Math.max(0.25, tempo);
      this.row += 1;
    }
    this.rowClock -= 1;
  }
}

export type Chip = 'nes' | 'gb';

export interface DriverParams {
  /** 速さの倍率（危険な状況で上げる） */
  tempo: number;
  /** 絶望値（0〜1）。高いほど旋律の音程がゆらぎ、2つのパルス波がずれてうなる */
  despair: number;
  /** 夜：曲が決めたチャンネルを抜いて音数を減らす */
  night: boolean;
  /** 試聴用：BGMのチャンネルを消す */
  mutes: Record<ChannelId, boolean>;
  /** BGMをくり返すか（試聴用。false なら1周で止まる） */
  loop: boolean;
  bgmGain: number;
  sfxGain: number;
  /** BGMを鳴らす音源：nes＝ファミコン風、gb＝ゲームボーイ風（効果音はいつもファミコン風） */
  chip: Chip;
}

export function defaultParams(): DriverParams {
  return {
    tempo: 1,
    despair: 0,
    night: false,
    mutes: { p1: false, p2: false, tri: false, noise: false, dpcm: false },
    loop: true,
    bgmGain: 1,
    sfxGain: 1,
    chip: 'nes',
  };
}


/** 1チャンネルの今のようす（試聴画面のメーターに使う） */
export interface ChannelMeter {
  owner: 'bgm' | 'sfx' | null;
  volume: number;
  pitch: number;
}

export class Driver {
  music: Sequencer | null = null;
  /** チャンネルごとに、使っている効果音 */
  private sfx = new Map<ChannelId, Sequencer>();
  params: DriverParams = defaultParams();
  /** 低い体力の心音（何フレームごとに鳴らすか。0で止める） */
  private heart: { data: CompiledSeq; every: number; count: number } | null = null;
  frameCount = 0;
  meters: ChannelMeter[] = CHANNELS.map(() => ({ owner: null, volume: 0, pitch: 0 }));
  /** 効果音が終わってBGMへ戻るとき、パルス波を鳴らし直す */
  private reclaim = new Set<ChannelId>();

  constructor(readonly apu: Apu) {}

  playMusic(seq: CompiledSeq | null): void {
    this.music = seq ? new Sequencer(seq) : null;
    if (!seq) {
      if (![...this.sfx.keys()].includes('dpcm')) this.apu.dmc.stop();
    }
  }

  /** 効果音を鳴らす。優先度が足りずに鳴らせなければ false */
  playSfx(seq: CompiledSeq): boolean {
    const prio = (seq.data as SfxData).priority ?? 0;
    const chans = [...seq.tracks.keys()];
    for (const ch of chans) {
      const cur = this.sfx.get(ch);
      if (cur && !cur.done && ((cur.seq.data as SfxData).priority ?? 0) > prio) return false;
    }
    const s = new Sequencer(seq);
    for (const ch of chans) {
      const cur = this.sfx.get(ch);
      // 同じ効果音が別のチャンネルも使っていれば、そちらも止める
      if (cur) for (const [c2, s2] of this.sfx) if (s2 === cur && !chans.includes(c2)) {
        this.sfx.delete(c2);
        this.reclaim.add(c2);
      }
      this.sfx.set(ch, s);
    }
    return true;
  }

  /** 鳴っている効果音があるか */
  sfxActive(): boolean {
    return [...this.sfx.values()].some((s) => !s.done);
  }

  stopSfx(): void {
    for (const ch of this.sfx.keys()) this.reclaim.add(ch);
    this.sfx.clear();
  }

  setHeartbeat(seq: CompiledSeq | null, everyFrames: number): void {
    this.heart = seq && everyFrames > 0 ? { data: seq, every: everyFrames, count: this.heart?.count ?? 0 } : null;
  }

  /** 1フレーム進めて、APUに書きこむ */
  frame(): void {
    const p = this.params;
    this.frameCount += 1;
    if (this.heart) {
      this.heart.count -= 1;
      if (this.heart.count <= 0) {
        this.heart.count = this.heart.every;
        this.playSfx(this.heart.data);
      }
    }
    const musicOut = new Map<ChannelId, ChanOut>();
    if (this.music && !this.music.done) {
      this.music.tick(p.tempo, p.loop);
      for (const v of this.music.voices) musicOut.set(v.ch, this.voiceOut(v, true));
    }
    const sfxOut = new Map<ChannelId, ChanOut>();
    const ticked = new Set<Sequencer>();
    for (const s of this.sfx.values()) {
      if (ticked.has(s)) continue;
      ticked.add(s);
      s.tick(1, false);
    }
    for (const [ch, s] of [...this.sfx]) {
      if (s.done) {
        this.sfx.delete(ch);
        this.reclaim.add(ch);
        continue;
      }
      const v = s.voices.find((x) => x.ch === ch);
      if (v) sfxOut.set(ch, this.voiceOut(v, false));
    }
    const night = new Set(p.night ? ((this.music?.seq.data as SongData | undefined)?.night ?? []) : []);
    CHANNELS.forEach((ch, i) => {
      const fromSfx = sfxOut.get(ch);
      let out = fromSfx;
      let owner: ChannelMeter['owner'] = fromSfx ? 'sfx' : null;
      if (!out) {
        const m = musicOut.get(ch);
        if (m && !p.mutes[ch] && !night.has(ch)) {
          out = m;
          owner = 'bgm';
          if (this.reclaim.has(ch) && m.on) m.restart = true;
        } else if (m) {
          // 消したチャンネルでも、DPCMの止める指示は通す
          out = { ...silent(), dmcStop: m.dmcStop };
          owner = null;
        }
      }
      if (out?.on) this.reclaim.delete(ch);
      this.apu.gains[i] = owner === 'sfx' ? p.sfxGain : p.bgmGain;
      this.write(ch, out ?? silent());
      const meter = this.meters[i];
      if (meter) {
        meter.owner = out?.on || (ch === 'dpcm' && this.apu.dmc.playing()) ? owner : null;
        meter.volume = ch === 'dpcm' ? (this.apu.dmc.playing() ? 15 : 0) : out?.on ? (ch === 'tri' ? 15 : out.volume) : 0;
        meter.pitch = out?.period ?? 0;
      }
    });
  }

  private voiceOut(v: Voice, isMusic: boolean): ChanOut {
    const out = silent();
    const inst = v.inst;
    out.restart = v.trigger;
    out.dmcStart = v.dmcStart;
    out.dmcStop = v.dmcStop;
    v.trigger = false;
    v.dmcStart = null;
    v.dmcStop = false;
    if (!v.active || v.ch === 'dpcm') {
      advance(v);
      return out;
    }
    const instVol = macroAt(inst.vol, v.pos.vol, 15);
    const volume = instVol > 0 && v.vol > 0 ? Math.max(1, Math.round((instVol * v.vol) / 15)) : 0;
    const arp = macroAt(inst.arp, v.pos.arp, 0);
    const duty = macroAt(inst.duty, v.pos.duty, 2);
    v.pitchAcc += macroAt(inst.pitch, v.pos.pitch, 0);
    out.volume = volume;
    out.on = volume > 0;
    if (v.ch === 'noise') {
      const index = Math.max(0, Math.min(15, v.pitch + arp));
      out.noiseIndex = 15 - index;
      out.short = (duty & 1) === 1;
    } else {
      const target = v.pitch * 100;
      if (v.porta > 0 && v.cents !== target) {
        v.cents = v.cents < target ? Math.min(target, v.cents + v.porta) : Math.max(target, v.cents - v.porta);
      } else v.cents = target;
      let cents = v.cents + arp * 100;
      if (v.vib) {
        const t = v.frame / FRAME_HZ;
        // かかり始めはなめらかに（最初の0.15秒はかけない）
        const ramp = Math.max(0, Math.min(1, (t - 0.15) / 0.25));
        cents += v.vib.depth * ramp * Math.sin(2 * Math.PI * v.vib.rate * t);
      }
      if (isMusic && v.ch !== 'tri') cents += despairCents(v.ch, this.frameCount, this.params.despair);
      const f = midiFreq(cents / 100);
      const base = v.ch === 'tri' ? trianglePeriod(f) : pulsePeriod(f);
      out.period = Math.max(0, Math.min(PULSE_PERIOD_MAX, base - v.pitchAcc));
      out.duty = (duty & 3) as Duty;
      out.sweep = inst.sweep ?? null;
    }
    advance(v);
    return out;
  }

  private write(ch: ChannelId, o: ChanOut): void {
    const apu = this.apu;
    if (ch === 'p1' || ch === 'p2') {
      const pc = apu.pulse[ch === 'p1' ? 0 : 1];
      pc.volume = o.on ? o.volume : 0;
      if (o.on) {
        pc.duty = o.duty;
        pc.sweep = o.sweep;
        // スイープ中は、ハードウェアが動かした音程を上書きしない
        if (o.restart || !o.sweep) pc.period = o.period;
        if (o.restart) {
          pc.phase = 0;
          pc.resetSweep();
        }
      }
    } else if (ch === 'tri') {
      apu.tri.on = o.on;
      if (o.on) apu.tri.period = o.period;
    } else if (ch === 'noise') {
      apu.noise.volume = o.on ? o.volume : 0;
      apu.noise.periodIndex = o.noiseIndex;
      apu.noise.short = o.short;
    } else {
      if (o.dmcStop) apu.dmc.stop();
      if (o.dmcStart) {
        const s = DPCM_SAMPLES[o.dmcStart];
        if (s) apu.dmc.play(s);
      }
    }
  }
}

export function advance(v: Voice): void {
  const i = v.inst;
  v.pos.vol = macroNext(i.vol, v.pos.vol, v.released);
  v.pos.arp = macroNext(i.arp, v.pos.arp, v.released);
  v.pos.pitch = macroNext(i.pitch, v.pos.pitch, v.released);
  v.pos.duty = macroNext(i.duty, v.pos.duty, v.released);
  v.frame += 1;
}

/**
 * 絶望値による音程のゆらぎ（セント）。乱数を使わず、ゆっくりした2つのゆれを重ねる。
 * パルス2はパルス1より少し高くずらして、うなり（気持ちの悪い揺れ）を出す。
 */
export function despairCents(ch: ChannelId, frame: number, despair: number): number {
  if (despair <= 0) return 0;
  const t = frame / FRAME_HZ;
  const d = Math.min(1, despair);
  const wow = Math.sin(2 * Math.PI * 0.43 * t) * 0.6 + Math.sin(2 * Math.PI * 0.17 * t + 1.3) * 0.4;
  const spread = ch === 'p2' ? 14 : 0;
  return d * d * (wow * 32 + spread) + d * (ch === 'p2' ? 6 : 0);
}

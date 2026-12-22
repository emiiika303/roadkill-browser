/**
 * ブラウザの音の部品（AudioWorklet）の中で、ドライバとAPUをその場で動かす。
 * 画面の動きとは別のところで動くので、画面が重くても音が途切れにくい。
 * 曲と効果音のデータはここで読みこむ（画面からは名前だけを送る）。
 */
import { BGM } from './data/bgm';
import { SFX } from './data/sfx';
import { horrorSfx } from './data/sfx-horror';
import { compile, type CompiledSeq, type DriverParams } from './driver';
import { FRAME_HZ } from './apu';
import { Stream } from './stream';

// AudioWorklet の中だけにあるもの（TypeScript の DOM の型にはない）
declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: new () => AudioWorkletProcessorBase): void;
interface AudioWorkletProcessorBase {
  readonly port: MessagePort;
  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean;
}
declare const AudioWorkletProcessor: { prototype: AudioWorkletProcessorBase; new (): AudioWorkletProcessorBase };

export type ToWorklet =
  | { type: 'music'; id: string | null; restart?: boolean }
  | { type: 'sfx'; id: string }
  | { type: 'stopSfx' }
  | { type: 'params'; params: Partial<DriverParams> }
  | { type: 'heart'; bpm: number };

export interface MeterMsg {
  type: 'meter';
  music: string | null;
  row: number;
  rows: number;
  loops: number;
  done: boolean;
  channels: { owner: 'bgm' | 'sfx' | null; volume: number }[];
}

const compiled = new Map<string, CompiledSeq>();
function get(kind: 'bgm' | 'sfx', id: string): CompiledSeq | null {
  const key = `${kind}:${id}`;
  const hit = compiled.get(key);
  if (hit) return hit;
  const data = kind === 'bgm' ? BGM[id] : (SFX[id] ?? horrorSfx(id));
  if (!data) return null;
  const c = compile(data);
  compiled.set(key, c);
  return c;
}

class RoadkillApu extends AudioWorkletProcessor {
  private readonly stream = new Stream(sampleRate);
  private musicId: string | null = null;
  private meterCount = 0;
  private buf = new Float32Array(128);

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent<ToWorklet>) => this.receive(e.data);
  }

  private receive(m: ToWorklet): void {
    const d = this.stream.driver;
    if (m.type === 'music') {
      // 同じ曲なら鳴らし直さない（二重再生・頭出しの防止）
      if (m.id === this.musicId && !m.restart && d.music && !d.music.done) return;
      this.musicId = m.id;
      d.playMusic(m.id ? get('bgm', m.id) : null);
    } else if (m.type === 'sfx') {
      const s = get('sfx', m.id);
      if (s) d.playSfx(s);
    } else if (m.type === 'stopSfx') d.stopSfx();
    else if (m.type === 'params') d.params = { ...d.params, ...m.params, mutes: { ...d.params.mutes, ...(m.params.mutes ?? {}) } };
    else if (m.type === 'heart') d.setHeartbeat(m.bpm > 0 ? get('sfx', 'heartbeat') : null, Math.round((60 / Math.max(1, m.bpm)) * FRAME_HZ));
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0];
    const first = out?.[0];
    if (!out || !first) return true;
    if (this.buf.length !== first.length) this.buf = new Float32Array(first.length);
    this.stream.fill(this.buf, first.length);
    for (const ch of out) ch.set(this.buf);
    this.meterCount += first.length;
    if (this.meterCount >= sampleRate / 20) {
      this.meterCount = 0;
      const d = this.stream.driver;
      const msg: MeterMsg = {
        type: 'meter',
        music: this.musicId,
        row: d.music?.row ?? 0,
        rows: d.music?.seq.rows ?? 0,
        loops: d.music?.loops ?? 0,
        done: d.music?.done ?? true,
        channels: d.meters.map((x) => ({ owner: x.owner, volume: x.volume })),
      };
      this.port.postMessage(msg);
    }
    return true;
  }
}

registerProcessor('roadkill-apu', RoadkillApu);

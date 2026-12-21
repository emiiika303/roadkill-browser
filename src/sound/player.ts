/**
 * 新しい音源をブラウザで鳴らす（Web Audio）。
 *   ・最初の操作（タップ・キー）のあとに音を出し始める（ブラウザの決まり。iPhone の Safari も）
 *   ・ふだんは AudioWorklet の中でドライバを動かす。使えないブラウザでは、波形を先に作って鳴らす（代わりの方法）
 *   ・BGMは1つの枠しかないので、二重に鳴らない。同じ曲を頼んでも頭から鳴らし直さない
 *   ・BGMと効果音の音量は別々。ミュートあり。設定はこの端末に保存する
 *   ・タブが隠れたら止め、戻ったら続きから鳴らす
 */
import workletUrl from './worklet.ts?worker&url';
import { BGM } from './data/bgm';
import { SFX } from './data/sfx';
import { defaultParams, type DriverParams } from './driver';
import { renderSfx, renderSong } from './render';
import type { MeterMsg, ToWorklet } from './worklet';
import { levelGain, parseSettings, SETTINGS_KEY, type SoundSettings } from './settings';

export { LEVEL_MAX } from './settings';

type Mode = 'worklet' | 'buffer';

export class SoundPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private node: AudioWorkletNode | null = null;
  private starting: Promise<void> | null = null;
  mode: Mode | null = null;
  settings: SoundSettings;
  params: DriverParams = defaultParams();
  private musicId: string | null = null;
  private heartBpm = 0;
  private heartTimer: number | null = null;
  private bufferMusic: { id: string; src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private onMeter: ((m: MeterMsg) => void) | null = null;
  /** 利用者が止めたのではなく、タブが隠れて止めたか */
  private hiddenSuspend = false;

  constructor(private readonly storage: Storage | null) {
    let raw: string | null = null;
    try {
      raw = storage?.getItem(SETTINGS_KEY) ?? null;
    } catch {
      raw = null;
    }
    this.settings = parseSettings(raw);
    this.applyGains();
  }

  /** 音が出せる状態か */
  get ready(): boolean {
    return this.mode !== null;
  }

  /** 最初の操作の中で呼ぶ。2回目以降は何もしない */
  start(): Promise<void> {
    if (this.starting) return this.starting;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return Promise.reject(new Error('このブラウザは Web Audio に対応していない'));
    // iPhone：本体の消音スイッチが入っていても、音楽として鳴らす（対応する版だけ）
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) {
      try {
        session.type = 'playback';
      } catch {
        // 対応していなければそのまま
      }
    }
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    void ctx.resume();
    const master = ctx.createGain();
    master.gain.value = this.settings.mute ? 0 : 1;
    master.connect(ctx.destination);
    this.master = master;
    document.addEventListener('visibilitychange', () => this.visibility());
    this.starting = (async () => {
      try {
        if (!ctx.audioWorklet) throw new Error('AudioWorklet なし');
        await ctx.audioWorklet.addModule(workletUrl);
        const node = new AudioWorkletNode(ctx, 'roadkill-apu', { numberOfInputs: 0, outputChannelCount: [2] });
        node.port.onmessage = (e: MessageEvent<MeterMsg>) => this.onMeter?.(e.data);
        node.connect(master);
        this.node = node;
        this.mode = 'worklet';
      } catch {
        this.mode = 'buffer';
      }
      this.sendParams();
      this.setHeartbeat(this.heartBpm);
      if (this.musicId) this.playMusic(this.musicId, true);
    })();
    return this.starting;
  }

  setMeterListener(fn: ((m: MeterMsg) => void) | null): void {
    this.onMeter = fn;
  }

  private post(m: ToWorklet): void {
    this.node?.port.postMessage(m);
  }

  private visibility(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (document.visibilityState === 'hidden') {
      if (ctx.state === 'running') {
        this.hiddenSuspend = true;
        void ctx.suspend();
      }
    } else if (this.hiddenSuspend) {
      this.hiddenSuspend = false;
      void ctx.resume();
    }
  }

  /** この曲にする（null で止める）。同じ曲なら何もしない。restart で頭から */
  playMusic(id: string | null, restart = false): void {
    const same = id === this.musicId;
    this.musicId = id;
    if (!this.mode) return;
    if (this.mode === 'worklet') {
      this.post({ type: 'music', id, restart });
      return;
    }
    if (same && !restart && this.bufferMusic) return;
    this.renderBufferMusic();
  }

  get currentMusic(): string | null {
    return this.musicId;
  }

  playSfx(id: string): void {
    if (!this.mode || !this.ctx || !this.master) return;
    if (this.mode === 'worklet') {
      this.post({ type: 'sfx', id });
      return;
    }
    const data = SFX[id];
    if (!data) return;
    const ctx = this.ctx;
    const samples = renderSfx(data, ctx.sampleRate);
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.copyToChannel(samples, 0);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.value = levelGain(this.settings.sfx);
    src.connect(g).connect(this.master);
    src.start();
  }

  /** 低い体力の心音（1分あたりの回数。0で止める） */
  setHeartbeat(bpm: number): void {
    this.heartBpm = bpm;
    this.post({ type: 'heart', bpm });
    // 代わりの方法では、画面側の時計でくり返す
    if (this.heartTimer !== null) window.clearInterval(this.heartTimer);
    this.heartTimer = null;
    if (this.mode === 'buffer' && bpm > 0) this.heartTimer = window.setInterval(() => this.playSfx('heartbeat'), 60000 / bpm);
  }

  setParams(p: Partial<DriverParams>): void {
    const needRender = this.mode === 'buffer' && (['tempo', 'despair', 'night', 'mutes', 'loop'] as const).some((k) => k in p);
    this.params = { ...this.params, ...p, mutes: { ...this.params.mutes, ...(p.mutes ?? {}) } };
    this.sendParams();
    if (needRender && this.musicId) this.renderBufferMusic();
  }

  setSettings(s: Partial<SoundSettings>): void {
    this.settings = { ...this.settings, ...s };
    try {
      this.storage?.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      // 保存できなくても鳴らす
    }
    this.applyGains();
    this.sendParams();
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.settings.mute ? 0 : 1, this.ctx.currentTime, 0.02);
    if (this.bufferMusic && this.ctx) this.bufferMusic.gain.gain.setTargetAtTime(levelGain(this.settings.bgm), this.ctx.currentTime, 0.02);
  }

  private applyGains(): void {
    this.params.bgmGain = levelGain(this.settings.bgm);
    this.params.sfxGain = levelGain(this.settings.sfx);
  }

  private sendParams(): void {
    this.post({ type: 'params', params: this.params });
  }

  /** 代わりの方法：曲を先に波形にして、くり返し部分をくり返す */
  private renderBufferMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    if (this.bufferMusic) {
      const old = this.bufferMusic;
      old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      old.src.stop(ctx.currentTime + 0.3);
      this.bufferMusic = null;
    }
    const id = this.musicId;
    const data = id ? BGM[id] : undefined;
    if (!id || !data) return;
    const r = renderSong(data, ctx.sampleRate, { ...this.params, bgmGain: 1, sfxGain: 1 });
    const buffer = ctx.createBuffer(1, r.samples.length, ctx.sampleRate);
    buffer.copyToChannel(r.samples, 0);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    if (r.loopStart !== null && r.loopEnd !== null) {
      src.loop = true;
      src.loopStart = r.loopStart / ctx.sampleRate;
      src.loopEnd = r.loopEnd / ctx.sampleRate;
    }
    const gain = ctx.createGain();
    gain.gain.value = levelGain(this.settings.bgm);
    src.connect(gain).connect(this.master);
    src.start();
    this.bufferMusic = { id, src, gain };
  }
}

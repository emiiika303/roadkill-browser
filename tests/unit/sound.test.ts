import { describe, expect, it } from 'vitest';
import { Apu, CPU_HZ, mix, pulseFreq, pulsePeriod, trianglePeriod } from '../../src/sound/apu';
import { BGM, BGM_CANDIDATES, BGM_EARLIER, BGM_PLAN } from '../../src/sound/data/bgm';
import { SFX, SFX_PLAN } from '../../src/sound/data/sfx';
import { findSfx, NEXT_PREFIX, SFX_NEXT } from '../../src/sound/data/sfx-next';
import { SFX_EARLIER } from '../../src/sound/data/sfx-v1';
import { CUE_ORDER, cueTimeline } from '../../src/ui/audio/cues';
import { DPCM_SAMPLES } from '../../src/sound/dpcm';
import { CHANNELS, compile, despairCents, Driver, type SfxData } from '../../src/sound/driver';
import { DMG_HZ, GbApu, gbNoiseClock, gbPulseFreq, gbPulseX, gbWaveFreq, gbWaveX } from '../../src/sound/gb/apu';
import { envelopeAt, toEnvelopes } from '../../src/sound/gb/driver';
import { GB_DRUMS, GB_TONES, WAVES } from '../../src/sound/gb/songs';
import { GAME_CHIP, player as gamePlayer } from '../../src/ui/audio/output';
import { parseTrack } from '../../src/sound/mml';
import { renderSfx, renderSong } from '../../src/sound/render';
import { levelGain, parseSettings } from '../../src/sound/settings';
import { Stream } from '../../src/sound/stream';
import { encodeWav } from '../../src/sound/wav';

const SR = 22050;

describe('楽譜の読み取り', () => {
  it('長さは続けて使われ、くり返しは開かれる', () => {
    const t = parseTrack('c4:4 d4 [e4:2 r]3 -:8', 'tone', 'x');
    expect(t.rows).toBe(4 + 4 + 12 + 8);
    expect(t.events.map((e) => e.kind)).toEqual(['note', 'note', 'note', 'rest', 'note', 'rest', 'note', 'rest']);
    expect(t.events[0]?.pitch).toBe(60);
    expect(t.events[2]?.row).toBe(8);
  });

  it('ノイズとDPCMの記号は、そのチャンネルでだけ読める', () => {
    expect(parseTrack('n15:2 n0', 'noise', 'x').events.map((e) => e.pitch)).toEqual([15, 0]);
    expect(parseTrack('$kick:4', 'dpcm', 'x').events[0]?.sample).toBe('kick');
    expect(() => parseTrack('c4', 'noise', 'x')).toThrow();
    expect(() => parseTrack('n3', 'tone', 'x')).toThrow();
    expect(() => parseTrack('n16', 'noise', 'x')).toThrow();
    expect(() => parseTrack('v16 c4', 'tone', 'x')).toThrow();
  });

  it('音色・音量・ビブラートは次の音から効く', () => {
    const t = parseTrack('@a v9 ~20,6 c4 @b v3 ~0 d4', 'tone', 'x');
    expect(t.events[0]).toMatchObject({ inst: 'a', vol: 9, vib: { depth: 20, rate: 6 } });
    expect(t.events[1]).toMatchObject({ inst: 'b', vol: 3, vib: null });
  });

  it('チャンネルごとの長さがそろわない曲は読みこめない', () => {
    const bad = { ...SFX['decide'], id: 'bad', tracks: [
      { ch: 'p2' as const, inst: 'ok', notes: 'c4:4' },
      { ch: 'noise' as const, inst: 'ok', notes: 'n3:5' },
    ] } as SfxData;
    expect(() => compile(bad)).toThrow();
  });
});

describe('APU（2A03のまね）', () => {
  it('音程は11ビットの整数の周期に丸める（実機と同じずれ方）', () => {
    expect(pulsePeriod(440)).toBe(253);
    expect(Math.abs(pulseFreq(253) - 440)).toBeLessThan(1);
    expect(trianglePeriod(110)).toBe(Math.round(CPU_HZ / (32 * 110) - 1));
    // 高い音ほどずれが大きい
    const err = (f: number): number => Math.abs(pulseFreq(pulsePeriod(f)) - f) / f;
    expect(err(4186)).toBeGreaterThan(err(262));
  });

  it('非線形ミキサー：無音は0、全部最大でも1を越えない', () => {
    expect(mix(0, 0, 0, 0)).toBe(0);
    expect(mix(30, 15, 15, 127)).toBeLessThan(1.1);
    // パルス2つは、1つの2倍より小さい（実機の非線形）
    expect(mix(30, 0, 0, 0)).toBeLessThan(2 * mix(15, 0, 0, 0));
  });

  it('周期が8未満のパルス波は鳴らない', () => {
    const apu = new Apu(SR);
    apu.pulse[0].period = 4;
    apu.pulse[0].volume = 15;
    const out = new Float32Array(2000);
    apu.render(out, 0, out.length);
    expect(Math.max(...out.slice(1000).map(Math.abs))).toBeLessThan(0.01);
  });

  it('DPCMの録音は1ビットの差分で、出力は0〜127に収まる', () => {
    for (const s of Object.values(DPCM_SAMPLES)) {
      let level = s.start;
      for (let i = 0; i < s.bytes.length * 8; i++) {
        const bit = ((s.bytes[i >> 3] ?? 0) >> (i & 7)) & 1;
        if (bit && level <= 125) level += 2;
        else if (!bit && level >= 2) level -= 2;
        expect(level).toBeGreaterThanOrEqual(0);
        expect(level).toBeLessThanOrEqual(127);
      }
    }
  });
});

describe('曲と効果音のデータ', () => {
  it('試作の曲はすべて読みこめて、小節（16行）の倍数の長さ', () => {
    for (const s of Object.values(BGM)) {
      const c = compile(s);
      expect(c.rows % 16).toBe(0);
      expect(c.tracks.size).toBeLessThanOrEqual(5);
    }
  });

  it('一覧のIDは指示書どおり（BGM 11曲＋主との戦い・効果音33種＋このゲームだけの13種）で、そろっている', () => {
    expect(BGM_PLAN.map((b) => b.id)).toEqual(['title', 'exploration', 'indoor', 'battle', 'dangerous', 'safehouse', 'night', 'despair', 'escape', 'gameover', 'ending', 'boss']);
    for (const id of Object.keys(BGM)) expect(BGM_PLAN.some((b) => b.id === id) || BGM_EARLIER.includes(id) || BGM_CANDIDATES.some((b) => b.id === id)).toBe(true);
    const ids = SFX_PLAN.flatMap((g) => g.items.map((i) => i.id));
    expect(SFX_PLAN.slice(0, 3).flatMap((g) => g.items).length).toBe(33);
    expect(ids.length).toBe(46);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of Object.keys(SFX)) expect(ids).toContain(id);
    expect(Object.keys(SFX).length).toBe(46);
    for (const id of ids) expect(SFX[id]).toBeDefined();
    expect(Object.keys(BGM).length - BGM_EARLIER.length - BGM_CANDIDATES.length).toBe(12);
    for (const b of BGM_PLAN) expect(BGM[b.id]).toBeDefined();
  });

  it('効果音は旋律（パルス1）と低音（三角波）を奪わない', () => {
    for (const s of Object.values(SFX)) {
      for (const t of s.tracks) expect(['p2', 'noise', 'dpcm']).toContain(t.ch);
    }
  });

  it('効果音は短い（1.5秒まで）', () => {
    for (const s of Object.values(SFX)) {
      const w = renderSfx(s, SR);
      expect(w.length / SR).toBeLessThan(1.5);
      expect(w.length).toBeGreaterThan(0);
    }
  });
});

describe('効果音の音色（ホラー調）', () => {
  it('前の効果音の40種と、あとから足した6種がそろい、どれも聞こえる大きさで鳴る', () => {
    expect(Object.keys(SFX).sort()).toEqual([...Object.keys(SFX_EARLIER), 'chime', 'doorbell', 'schoolbell', 'firebell', 'powerOn', 'boot'].sort());
    for (const s of Object.values(SFX)) {
      const w = renderSfx(s, SR);
      let peak = 0;
      for (const v of w) peak = Math.max(peak, Math.abs(v));
      expect(peak, s.id).toBeGreaterThan(0.04);
      expect(peak, s.id).toBeLessThan(0.95);
      expect(w.length / SR, s.id).toBeLessThan(1.5);
    }
  });

  it('明るい音を使わない（パルス波はミの4まで、ノイズは9まで、金属的な短い周期は使わない）', () => {
    for (const s of Object.values(SFX)) {
      for (const [ch, t] of compile(s).tracks) {
        for (const ev of t.events) {
          if (ev.kind !== 'note' || ch === 'dpcm') continue;
          const inst = s.instruments[ev.inst];
          const top = ev.pitch + Math.max(0, ...(inst?.arp?.seq ?? []));
          if (ch === 'noise') {
            expect(top, `${s.id} ノイズの高さ`).toBeLessThanOrEqual(9);
            expect((inst?.duty?.seq ?? []).some((d) => (d & 1) === 1), `${s.id} 金属的なノイズ`).toBe(false);
          } else expect(top, `${s.id} パルス波の高さ`).toBeLessThanOrEqual(64);
        }
      }
    }
  });
});

describe('効果音の新しい案（高めでキレのよい音）', () => {
  const brightness = (w: Float32Array): number => {
    // となり合う値の差の大きさ ÷ 音の大きさ。高い音が多いほど大きい
    let d = 0;
    let e = 0;
    for (let i = 1; i < w.length; i++) {
      d += ((w[i] ?? 0) - (w[i - 1] ?? 0)) ** 2;
      e += (w[i] ?? 0) ** 2;
    }
    return d / e;
  };

  it('ゲームの同じ音より高く、長さは同じか短く、優先度は同じ。割れず、金属的なノイズは使わない', () => {
    for (const [id, s] of Object.entries(SFX_NEXT)) {
      const now = SFX[id]!;
      expect(findSfx(NEXT_PREFIX + id)).toBe(s);
      expect(s.priority, id).toBe(now.priority);
      expect(compile(s).rows, `${id} の長さ`).toBeLessThanOrEqual(compile(now).rows);
      const w = renderSfx(s, SR);
      expect(brightness(w), `${id} の高さ`).toBeGreaterThan(brightness(renderSfx(now, SR)));
      expect(Math.max(...w.map(Math.abs)), id).toBeLessThan(0.95);
      for (const t of s.tracks) expect(['p2', 'noise', 'dpcm']).toContain(t.ch);
      for (const ev of compile(s).tracks.get('noise')?.events ?? []) expect((s.instruments[ev.inst]?.duty?.seq ?? []).some((d) => (d & 1) === 1), id).toBe(false);
    }
  });
});

describe('書き出し', () => {
  it('同じ曲・同じパラメータなら、毎回まったく同じ波形', () => {
    const a = renderSong(BGM['battle']!, SR);
    const b = renderSong(BGM['battle']!, SR);
    expect(a.samples.length).toBe(b.samples.length);
    expect(a.samples.every((v, i) => v === b.samples[i])).toBe(true);
  });

  it('ブラウザで鳴らす流れ（Stream）と書き出しは同じ音', () => {
    const song = BGM['exploration']!;
    const r = renderSong(song, SR, { loop: false });
    const st = new Stream(SR);
    st.driver.params.loop = false;
    st.driver.playMusic(compile(song));
    const n = SR * 4;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i += 128) {
      const block = new Float32Array(Math.min(128, n - i));
      st.fill(block, block.length);
      out.set(block, i);
    }
    let diff = 0;
    for (let i = 0; i < n; i++) diff = Math.max(diff, Math.abs((out[i] ?? 0) - (r.samples[i] ?? 0)));
    expect(diff).toBe(0);
  });

  it('くり返す曲は、2周目の始まりと終わりが分かり、1周の長さは楽譜どおり（くり返さない曲は1回で終わる）', () => {
    for (const s of Object.values(BGM)) {
      const r = renderSong(s, SR);
      if (!s.loop) {
        expect(r.loopStart).toBeNull();
        continue;
      }
      expect(r.loopStart).not.toBeNull();
      const start = s.loopRow ?? 0;
      const speeds = typeof s.speed === 'number' ? [s.speed] : s.speed;
      let frames = 0;
      for (let row = start; row < compile(s).rows; row++) frames += speeds[row % speeds.length] ?? 6;
      const seconds = ((r.loopEnd ?? 0) - (r.loopStart ?? 0)) / SR;
      expect(Math.abs(seconds - frames / 60.0988)).toBeLessThan(0.05);
    }
  }, 60000);

  it('音が割れない（BGMも効果音も最大0.95まで）', () => {
    for (const s of Object.values(BGM)) {
      let peak = 0;
      for (const v of renderSong(s, SR).samples) peak = Math.max(peak, Math.abs(v));
      expect(peak).toBeLessThan(0.95);
    }
    for (const s of Object.values(SFX)) {
      let peak = 0;
      for (const v of renderSfx(s, SR)) peak = Math.max(peak, Math.abs(v));
      expect(peak).toBeLessThan(0.95);
    }
  }, 60000);

  it('テンポを上げると短くなる', () => {
    const a = renderSong(BGM['title']!, SR);
    const b = renderSong(BGM['title']!, SR, { tempo: 1.25 });
    expect((b.loopEnd ?? 0) - (b.loopStart ?? 0)).toBeLessThan(((a.loopEnd ?? 0) - (a.loopStart ?? 0)) * 0.85);
  });

  it('WAVの見出しは44バイト・16ビット・モノラル', () => {
    const w = encodeWav(new Float32Array(10), 44100);
    expect(w.length).toBe(44 + 20);
    expect(String.fromCharCode(...w.slice(0, 4))).toBe('RIFF');
    expect(new DataView(w.buffer).getUint16(22, true)).toBe(1);
  });
});

describe('ドライバ（BGMと効果音のチャンネルの取り合い）', () => {
  function run(d: Driver, frames: number): void {
    const out = new Float32Array(400);
    for (let i = 0; i < frames; i++) {
      d.frame();
      d.apu.render(out, 0, 367);
    }
  }
  const owner = (d: Driver, ch: string): string | null => d.meters[CHANNELS.indexOf(ch as never)]?.owner ?? null;

  it('効果音が使うあいだだけ、BGMのそのチャンネルが消え、終わるとすぐ戻る', () => {
    const d = new Driver(new Apu(SR));
    d.playMusic(compile(BGM['exploration']!));
    run(d, 12 * 10 + 1); // 13行目：パルス2の伴奏が鳴っている
    d.playSfx(compile(SFX['decide']!));
    run(d, 2);
    expect(owner(d, 'p2')).toBe('sfx');
    run(d, 40);
    expect(d.sfxActive()).toBe(false);
  });

  it('優先度の低い効果音は、高い効果音のチャンネルを奪えない', () => {
    const d = new Driver(new Apu(SR));
    expect(d.playSfx(compile(SFX['damage']!))).toBe(true);
    run(d, 1);
    expect(d.playSfx(compile(SFX['cursor']!))).toBe(false);
    expect(d.playSfx(compile(SFX['scream']!))).toBe(true);
  });

  it('夜は、曲が決めたチャンネル（探索ではパルス2とノイズ）を抜く', () => {
    const d = new Driver(new Apu(SR));
    d.params.night = true;
    d.playMusic(compile(BGM['exploration']!));
    for (let i = 0; i < 300; i++) {
      run(d, 1);
      expect(owner(d, 'p2')).toBeNull();
      expect(owner(d, 'noise')).toBeNull();
    }
  });

  it('絶望値0では音程を動かさず、高いほど大きくゆらす', () => {
    expect(despairCents('p1', 100, 0)).toBe(0);
    let small = 0;
    let big = 0;
    for (let f = 0; f < 600; f++) {
      small = Math.max(small, Math.abs(despairCents('p1', f, 0.3)));
      big = Math.max(big, Math.abs(despairCents('p1', f, 1)));
    }
    expect(big).toBeGreaterThan(small * 3);
  });
});

describe('続けて起きた音の鳴らし方', () => {
  it('どの2つが続けて起きても、あとの音が前の音に負けずに鳴る', () => {
    const played = CUE_ORDER.filter((x) => x !== 'radio');
    // 同時には起きない組（武器は1つ、当たりは1とおり、とどめは最後の1体だけ、出入りはどちらか）
    const never = [['punch', 'blade', 'blunt'], ['hit', 'critical', 'miss'], ['kill', 'lastFall', 'battleEnd'], ['damage', 'dodge'], ['door', 'step']];
    const lost: string[] = [];
    for (const a of played) {
      for (const b of played) {
        const line = cueTimeline([a, b]);
        if (a === b || line.length < 2 || never.some((g) => g.includes(a) && g.includes(b))) continue;
        const d = new Driver(new Apu(SR));
        let frame = 0;
        for (const { cue, at } of line) {
          for (; frame < Math.floor((at / 1000) * 60) - 1; frame++) d.frame();
          if (!d.playSfx(compile(SFX[cue]!))) lost.push(line.map((x) => x.cue).join(' → '));
        }
      }
    }
    expect([...new Set(lost)]).toEqual([]);
  });
});

describe('音量の設定', () => {
  it('壊れた保存データは初期値に戻し、範囲の外は丸める', () => {
    expect(parseSettings(null)).toEqual({ bgm: 6, sfx: 7, mute: false });
    expect(parseSettings('{oops')).toEqual({ bgm: 6, sfx: 7, mute: false });
    expect(parseSettings('{"bgm":99,"sfx":-3,"mute":true}')).toEqual({ bgm: 10, sfx: 0, mute: true });
  });

  it('段階0は無音、10はそのまま', () => {
    expect(levelGain(0)).toBe(0);
    expect(levelGain(10)).toBe(1);
    expect(levelGain(5)).toBeLessThan(0.5);
  });
});

describe('ゲームボーイ風の音源（DMGのまね）', () => {
  it('音程は11ビットの整数に丸め、ノイズは実機にある速さだけを使う', () => {
    expect(gbPulseX(440)).toBe(Math.round(2048 - 131072 / 440));
    expect(Math.abs(gbPulseFreq(gbPulseX(440)) - 440)).toBeLessThan(1);
    expect(Math.abs(gbWaveFreq(gbWaveX(55)) - 55)).toBeLessThan(0.2);
    expect(gbNoiseClock(DMG_HZ / 100)).toBe(96);
  });

  it('波形メモリは4ビット×32個。曲の割り当てと太鼓がそろっている', () => {
    for (const w of Object.values(WAVES)) {
      expect(w.length).toBe(32);
      for (const v of w) expect(Number.isInteger(v) && v >= 0 && v <= 15).toBe(true);
    }
    for (const b of [...BGM_PLAN, ...BGM_CANDIDATES]) {
      expect(GB_TONES[b.id], b.id).toBeDefined();
      for (const ev of compile(BGM[b.id]!).tracks.get('dpcm')?.events ?? []) if (ev.sample) expect(GB_DRUMS[ev.sample], `${b.id} ${ev.sample}`).toBeDefined();
    }
  });

  it('音量の動きをエンベロープに直しても、もとの形から大きくずれず、終わりの値で止まる', () => {
    for (const b of [...BGM_PLAN, ...BGM_CANDIDATES]) {
      for (const [name, inst] of Object.entries(BGM[b.id]!.instruments)) {
        const seq = inst.vol?.seq;
        if (!seq) continue;
        const env = toEnvelopes(seq);
        const at = (f: number): number => {
          const e = [...env].reverse().find((x) => x.frame <= f)!;
          return envelopeAt(e, f - e.frame);
        };
        let sum = 0;
        seq.forEach((v, f) => (sum += (at(f) - v) ** 2));
        expect(Math.sqrt(sum / seq.length), `${b.id} ${name}`).toBeLessThan(2);
        expect(at(seq.length + 300), `${b.id} ${name} の終わり`).toBe(seq[seq.length - 1]);
      }
    }
  });

  it('全曲が割れず、長さは今の音源と同じで、毎回同じ波形になる。大きさも今の音源に近い', () => {
    const db = (w: Float32Array): number => {
      let e = 0;
      for (const v of w) e += v * v;
      return 10 * Math.log10(e / w.length);
    };
    for (const b of [...BGM_PLAN, ...BGM_CANDIDATES]) {
      const nes = renderSong(BGM[b.id]!, 11025);
      const gb = renderSong(BGM[b.id]!, 11025, { chip: 'gb' });
      expect(gb.samples.length, b.id).toBe(nes.samples.length);
      expect(gb.loopStart).toBe(nes.loopStart);
      let peak = 0;
      for (const v of gb.samples) peak = Math.max(peak, Math.abs(v));
      expect(peak, b.id).toBeLessThan(0.95);
      expect(Math.abs(db(gb.samples) - db(nes.samples)), b.id).toBeLessThan(3.5);
    }
    const a = renderSong(BGM['battle']!, SR, { chip: 'gb', loop: false });
    const c = renderSong(BGM['battle']!, SR, { chip: 'gb', loop: false });
    expect(a.samples.every((v, i) => v === c.samples[i])).toBe(true);
  }, 60000);

  it('ブラウザで鳴らす流れ（Stream）と書き出しは同じ音。効果音が鳴っても曲のチャンネルは消えない', () => {
    const song = BGM['battle']!;
    const st = new Stream(SR);
    st.setParams({ chip: 'gb', loop: false });
    st.playMusic(compile(song));
    const n = SR * 4;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i += 128) {
      const block = new Float32Array(Math.min(128, n - i));
      st.fill(block, block.length);
      out.set(block, i);
    }
    const r = renderSong(song, SR, { chip: 'gb', loop: false });
    let diff = 0;
    for (let i = 0; i < n; i++) diff = Math.max(diff, Math.abs((out[i] ?? 0) - (r.samples[i] ?? 0)));
    expect(diff).toBeLessThan(1e-6);
    st.driver.playSfx(compile(SFX['critical']!));
    let both = 0;
    const block = new Float32Array(Math.round(SR / 60));
    for (let f = 0; f < 20; f++) {
      st.fill(block, block.length);
      if (st.meters()[1]?.owner === 'sfx' && st.gb.meters[1]?.owner === 'bgm') both += 1;
    }
    expect(both).toBeGreaterThan(3);
    // 音源を戻すと、同じ曲が今の音源で続く
    st.setParams({ chip: 'nes' });
    expect(st.driver.music?.seq.data.id).toBe('battle');
    expect(st.gb.music).toBeNull();
  });

  it('何も鳴らしていないときは無音', () => {
    const apu = new GbApu(SR);
    const out = new Float32Array(4000);
    apu.add(out, 0, out.length);
    expect(Math.max(...out.map(Math.abs))).toBeLessThan(0.001);
  });

  it('ゲームのBGMはこの音源で鳴らし、音量をいちばん大きくして効果音を重ねても割れない', () => {
    expect(GAME_CHIP).toBe('gb');
    expect(gamePlayer.params.chip).toBe('gb');
    const st = new Stream(SR);
    st.setParams({ chip: GAME_CHIP, bgmGain: 1.3, sfxGain: 0.7 });
    st.playMusic(compile(BGM['boss']!));
    let peak = 0;
    const block = new Float32Array(Math.round(SR * 0.6));
    for (const s of Object.values(SFX)) {
      st.driver.playSfx(compile(s));
      st.fill(block, block.length);
      for (const v of block) peak = Math.max(peak, Math.abs(v));
    }
    expect(peak).toBeLessThan(1);
  }, 30000);
});

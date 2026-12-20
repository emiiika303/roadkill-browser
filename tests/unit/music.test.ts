import { describe, expect, it } from 'vitest';
import { SONGS } from '../../src/ui/audio/songs';
import { encodeWav, parseNotes, renderSong, songSeconds, songSteps } from '../../src/ui/audio/synth';

const SR = 8000;

describe('楽譜の読み取り', () => {
  it('長さと強さは以後も続き、「-」でのばせる', () => {
    const { events, steps } = parseNotes('c4:4 d4 v5 r:2 e4 - | f#4:1', false);
    expect(steps).toBe(4 + 4 + 2 + 4 + 1);
    expect(events.map((e) => [e.start, e.length, e.midi])).toEqual([
      [0, 4, 60],
      [4, 4, 62],
      [10, 4, 64],
      [14, 1, 66],
    ]);
    expect(events[2]?.velocity).toBeCloseTo(5 / 15);
  });

  it('書き方の誤りは例外になる', () => {
    expect(() => parseNotes('x4', false)).toThrow();
    expect(() => parseNotes('k:2', false)).toThrow();
    expect(() => parseNotes('c4', true)).toThrow();
    expect(() => parseNotes('- c4', false)).toThrow();
  });
});

describe('BGM 9曲', () => {
  const songs = Object.values(SONGS);

  it('9曲ある', () => {
    expect(songs).toHaveLength(9);
  });

  for (const song of songs) {
    describe(song.title, () => {
      it('ファミコンと同じ数のパート（矩形波2・三角波1・ノイズ1まで）', () => {
        const count = (pred: (w: string) => boolean): number => song.parts.filter((p) => pred(p.wave)).length;
        expect(count((w) => w.startsWith('pulse'))).toBeLessThanOrEqual(2);
        expect(count((w) => w === 'triangle')).toBeLessThanOrEqual(1);
        expect(count((w) => w === 'noise')).toBeLessThanOrEqual(1);
      });

      it('全パートの長さがそろい、小節の区切りで終わる', () => {
        const steps = songSteps(song);
        expect(steps % 16).toBe(0);
        for (const p of song.parts) expect(parseNotes(p.notes, p.wave === 'noise').steps).toBe(steps);
      });

      it('長さは1分以内（ゲームオーバーは15秒以内）', () => {
        const sec = songSeconds(song);
        expect(sec).toBeLessThanOrEqual(song.loop ? 65 : 15);
        expect(sec).toBeGreaterThan(5);
      });

      it('同じ曲からは同じ波形が出て、音割れしない', () => {
        const a = renderSong(song, SR);
        const b = renderSong(song, SR);
        expect(a).toEqual(b);
        let peak = 0;
        for (const v of a) peak = Math.max(peak, Math.abs(v));
        expect(peak).toBeLessThanOrEqual(0.9 + 1e-6);
        expect(peak).toBeGreaterThan(0.1);
      });
    });
  }

  it('くり返す曲は1周ぶんちょうどの長さ', () => {
    const song = SONGS.combat;
    expect(renderSong(song, SR).length).toBe(Math.round(songSeconds(song) * SR));
  });
});

describe('WAV', () => {
  it('16ビット・モノラルの見出しがつく', () => {
    const wav = encodeWav(new Float32Array([0, 1, -1]), 8000);
    const view = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(view.getUint32(24, true)).toBe(8000);
    expect(view.getInt16(46, true)).toBe(32767);
    expect(wav.length).toBe(44 + 6);
  });
});

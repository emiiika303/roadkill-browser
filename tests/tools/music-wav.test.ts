/**
 * BGMと環境音（雨・ラジオ）を試聴用のWAVに書き出す（npm run music:wav）。out/music/ に置く。
 * くり返す曲は、1周のあとに頭の8秒をつなげて（継ぎ目を聴けるように）小さくしながら終える。
 */
import { it } from 'vitest';
import { SONGS } from '../../src/ui/audio/songs';
import { renderRadio, renderRain } from '../../src/ui/audio/noise';
import { encodeWav, renderSong } from '../../src/ui/audio/synth';

const SR = 44100;
const OUT = 'out/music';

/** 型定義（@types/node）を入れずに node:fs を使う */
interface Fs {
  mkdirSync(path: string, options: { recursive: boolean }): void;
  writeFileSync(path: string, data: Uint8Array): void;
}
const FS_MODULE = 'node:fs';

it.runIf(import.meta.env['MUSIC_WAV'] === '1')('BGMをWAVに書き出す', async () => {
  const { mkdirSync, writeFileSync } = (await import(/* @vite-ignore */ FS_MODULE)) as Fs;
  mkdirSync(OUT, { recursive: true });
  let n = 0;
  for (const song of Object.values(SONGS)) {
    n += 1;
    const one = renderSong(song, SR);
    let out = one;
    if (song.loop) {
      const extra = Math.min(one.length, 8 * SR);
      const fade = 3 * SR;
      out = new Float32Array(one.length + extra);
      out.set(one);
      for (let i = 0; i < extra; i++) {
        const k = i < extra - fade ? 1 : (extra - i) / fade;
        out[one.length + i] = (one[i] ?? 0) * k;
      }
    }
    const name = `${String(n).padStart(2, '0')}_${song.id}_${song.title}.wav`;
    writeFileSync(`${OUT}/${name}`, encodeWav(out, SR));
    console.log(`${name}  ${(one.length / SR).toFixed(1)}秒${song.loop ? '（くり返し）' : ''}`);
  }
  // 雨音は2周（継ぎ目を聴けるように）、ラジオは1回
  const rain = renderRain(SR);
  const twice = new Float32Array(rain.length * 2);
  twice.set(rain);
  twice.set(rain, rain.length);
  writeFileSync(`${OUT}/10_rain_雨音.wav`, encodeWav(twice, SR));
  writeFileSync(`${OUT}/11_radio_ラジオ.wav`, encodeWav(renderRadio(SR), SR));
  console.log('10_rain_雨音.wav / 11_radio_ラジオ.wav');
});

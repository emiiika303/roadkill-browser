/**
 * 曲・効果音（src/sound/）と環境音（雨・ラジオ）を、試聴用のWAVに書き出す（npm run sound:wav）。out/sound/ に置く。
 * くり返す曲は、全体のあとにくり返し部分の頭8秒をつなげ（継ぎ目を聴けるように）、小さくしながら終える。
 */
import { it } from 'vitest';
import { BGM } from '../../src/sound/data/bgm';
import { SFX } from '../../src/sound/data/sfx';
import { renderSfx, renderSong, withLoopPreview } from '../../src/sound/render';
import { encodeWav } from '../../src/sound/wav';
import { GAME_CHIP } from '../../src/ui/audio/output';
import { renderRadio, renderRain } from '../../src/ui/audio/noise';

const SR = 44100;
const OUT = 'out/sound';

/** 型定義（@types/node）を入れずに node:fs を使う */
interface Fs {
  mkdirSync(path: string, options: { recursive: boolean }): void;
  writeFileSync(path: string, data: Uint8Array): void;
}
const FS_MODULE = 'node:fs';

it.runIf(import.meta.env['SOUND_WAV'] === '1')('試作の音をWAVに書き出す', async () => {
  const { mkdirSync, writeFileSync } = (await import(/* @vite-ignore */ FS_MODULE)) as Fs;
  mkdirSync(`${OUT}/bgm`, { recursive: true });
  mkdirSync(`${OUT}/sfx`, { recursive: true });
  const variants: [string, Parameters<typeof renderSong>[2]][] = [
    ['', {}],
    ['_night', { night: true }],
    ['_despair', { despair: 1 }],
    ['_danger', { tempo: 1.2 }],
  ];
  for (const song of Object.values(BGM)) {
    for (const [suffix, params] of variants) {
      if (suffix === '_night' && !song.night) continue;
      const r = renderSong(song, SR, { ...params, chip: GAME_CHIP });
      const name = `bgm/${song.id}${suffix}_${song.title}.wav`;
      writeFileSync(`${OUT}/${name}`, encodeWav(withLoopPreview(r, SR), SR));
      const loop = r.loopStart !== null && r.loopEnd !== null ? `くり返し ${((r.loopEnd - r.loopStart) / SR).toFixed(1)}秒` : '1回';
      console.log(`${name}  ${(r.samples.length / SR).toFixed(1)}秒（${loop}）`);
    }
  }
  let n = 0;
  for (const sfx of Object.values(SFX)) {
    n += 1;
    const s = renderSfx(sfx, SR);
    const name = `sfx/${String(n).padStart(2, '0')}_${sfx.id}_${sfx.title}.wav`;
    writeFileSync(`${OUT}/${name}`, encodeWav(s, SR));
    console.log(`${name}  ${(s.length / SR).toFixed(2)}秒`);
  }
  // 環境音：雨音は2周（継ぎ目を聴けるように）、ラジオは1回
  mkdirSync(`${OUT}/ambience`, { recursive: true });
  const rain = renderRain(SR);
  const twice = new Float32Array(rain.length * 2);
  twice.set(rain);
  twice.set(rain, rain.length);
  writeFileSync(`${OUT}/ambience/rain_雨音.wav`, encodeWav(twice, SR));
  writeFileSync(`${OUT}/ambience/radio_ラジオ.wav`, encodeWav(renderRadio(SR), SR));
  console.log('ambience/rain_雨音.wav / ambience/radio_ラジオ.wav');
}, 120_000);

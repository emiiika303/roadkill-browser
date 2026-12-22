/**
 * 効果音を鳴らす（新しい8bit音源）。画面の操作の音と、ゲームの出来事の音（cues.ts が決める）。
 * 割り当ては docs/sound-integration-plan.md（ディレクター承認済み）。最初の操作の前は鳴らない。
 */
import { playRadio } from './ambience';
import type { Cue } from './cues';
import { player } from './output';

/** 画面の操作の音 */
export const sfx = {
  /** カーソルを動かす */
  move: (): void => player.playSfx('cursor'),
  decide: (): void => player.playSfx('decide'),
  cancel: (): void => player.playSfx('cancel'),
  /** 画面（持ち物・装備など）を開く */
  menuOpen: (): void => player.playSfx('menuOpen'),
  /** 選べないものを選んだ */
  denied: (): void => player.playSfx('denied'),
};

/** ページの効果音（data/ のidをそのまま鳴らす。idは validate:data で確かめる） */
export function playSound(id: string): void {
  player.playSfx(id);
}

/** ゲームの出来事の音（ラジオだけは雨音と同じ環境音） */
export function playCue(cue: Cue): void {
  if (cue === 'radio') playRadio();
  else player.playSfx(cue);
}

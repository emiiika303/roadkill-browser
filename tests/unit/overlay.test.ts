import { describe, expect, it } from 'vitest';
import { holdOthers, releaseAll } from '../../src/ui/overlay';

describe('重ねて開く欄', () => {
  const make = () => {
    const hud = { inert: false };
    const log = { inert: false };
    const tell = { inert: false };
    return { hud, log, tell, screen: { children: [hud, log, tell] } };
  };

  it('ターンの語りを閉じたあとに開いた戦闘ログは、押せる', () => {
    const { hud, log, tell, screen } = make();
    holdOthers(screen, tell);
    expect([hud.inert, log.inert, tell.inert]).toEqual([true, true, false]);
    releaseAll(screen);
    expect([hud.inert, log.inert, tell.inert]).toEqual([false, false, false]);
    holdOthers(screen, log);
    expect([hud.inert, log.inert, tell.inert]).toEqual([true, false, true]);
    releaseAll(screen);
    expect([hud.inert, log.inert, tell.inert]).toEqual([false, false, false]);
  });

  it('前の欄を戻し忘れていても、開いた欄は必ず押せる', () => {
    const { log, tell, screen } = make();
    holdOthers(screen, tell);
    holdOthers(screen, log);
    expect(log.inert).toBe(false);
  });

  it('ゲームの画面は、押せない状態をこの2つだけで切りかえる', () => {
    const src = Object.values(import.meta.glob<string>('../../src/ui/game.ts', { query: '?raw', import: 'default', eager: true }))[0];
    expect(src).toBeTruthy();
    expect(src).not.toMatch(/\.inert\b/);
  });
});

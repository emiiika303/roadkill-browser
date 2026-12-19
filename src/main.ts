import '@fontsource/dotgothic16/japanese-400.css';
import '@fontsource/dotgothic16/latin-400.css';
import './style.css';
import { CONTENT } from './core/content';
import { newRun } from './core/engine';
import type { RunState } from './core/types';
import { mountGame } from './ui/game';
import { mountSelect } from './ui/select';
import { clearRun, forgetOldSave, loadRun, saveRun } from './ui/store';
import { mountTitle } from './ui/title';

const root = document.getElementById('app');
if (!root) throw new Error('#app が見つかりません');
const app = root;

// 画面を切り替えるたびに、前の画面のキー操作やアニメーションを止める
let screen = new AbortController();
const next = (): AbortSignal => {
  screen.abort();
  screen = new AbortController();
  window.scrollTo(0, 0);
  return screen.signal;
};

/** 新しいランのシード（ロジックではなく画面側で決める） */
function freshSeed(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] ?? 1;
}

function showTitle(): void {
  const signal = next();
  void loadRun().then((loaded) => {
    if (!signal.aborted) mountTitle(app, { loaded, onNew: showSelect, onContinue: showGame }, signal);
  });
}

function showSelect(): void {
  mountSelect(
    app,
    {
      onStart: (characterId, traitSetId) => {
        const s = newRun(CONTENT, characterId, traitSetId, freshSeed());
        void clearRun()
          .then(() => saveRun(s))
          .then(() => showGame(s));
      },
      onBack: showTitle,
    },
    next(),
  );
}

function showGame(s: RunState): void {
  mountGame(app, s, showTitle, next());
}

forgetOldSave();
showTitle();

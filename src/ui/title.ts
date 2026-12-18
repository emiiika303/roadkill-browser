import { GAME_VERSION, PHASE } from '../core/version';
import { isMuted, setMuted, sfx } from './sfx';
import { TitleScene } from './titleScene';

interface MenuItem {
  id: string;
  label: string;
  enabled: () => boolean;
  run: () => void;
}

/** タイトル画面。背景はCanvas、文字とメニューはDOM（可読性とキーボード操作のため）。 */
export function mountTitle(root: HTMLElement): void {
  root.innerHTML = `
    <main class="screen title-screen">
      <div class="scene-frame">
        <canvas class="scene" aria-hidden="true"></canvas>
        <div class="logo">
          <h1 class="logo-main">ROADKILL</h1>
          <p class="logo-sub">ESCAPE FROM HAIMI</p>
        </div>
      </div>
      <div class="window menu-window">
        <ul class="menu" role="menu" aria-label="タイトルメニュー"></ul>
      </div>
      <div class="window message-window" hidden>
        <p class="message" aria-live="polite"></p>
        <span class="message-next" aria-hidden="true">▼</span>
      </div>
      <footer class="title-footer">
        <span>v${GAME_VERSION} ${PHASE}</span>
        <span>© 2026 ROADKILL PROJECT</span>
      </footer>
    </main>
  `;

  const canvas = root.querySelector<HTMLCanvasElement>('canvas.scene');
  const menuEl = root.querySelector<HTMLUListElement>('ul.menu');
  const messageWin = root.querySelector<HTMLDivElement>('.message-window');
  const messageEl = root.querySelector<HTMLParagraphElement>('.message');
  if (!canvas || !menuEl || !messageWin || !messageEl) throw new Error('タイトル画面の要素が見つかりません');

  // 背景のアニメーション
  const scene = new TitleScene(canvas);
  const start = performance.now();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) {
    // 動きを減らす設定（OSの「アニメーション効果オフ」など）では静止画を1枚だけ描く
    scene.draw(0);
  } else {
    let lastFrame = Number.NaN;
    const loop = (now: number): void => {
      // requestAnimationFrame の時刻は start より少し前になることがあるので0未満にしない
      const t = Math.max(0, (now - start) / 1000);
      const frame = Math.floor(t * 12);
      if (frame !== lastFrame) {
        scene.draw(t);
        lastFrame = frame;
      }
      requestAnimationFrame(loop);
    };
    scene.draw(0);
    requestAnimationFrame(loop);
  }

  // メッセージウィンドウ（1文字ずつ表示。クリックかキーで全文表示→閉じる）
  let typing: number | undefined;
  let fullText = '';
  const showMessage = (text: string): void => {
    fullText = text;
    messageWin.hidden = false;
    menuEl.closest('.menu-window')?.setAttribute('hidden', '');
    messageEl.textContent = '';
    let i = 0;
    window.clearInterval(typing);
    typing = window.setInterval(() => {
      i++;
      messageEl.textContent = fullText.slice(0, i);
      if (i % 2 === 0) sfx.text();
      if (i >= fullText.length) {
        window.clearInterval(typing);
        typing = undefined;
      }
    }, 40);
  };
  const advanceMessage = (): void => {
    if (typing !== undefined) {
      window.clearInterval(typing);
      typing = undefined;
      messageEl.textContent = fullText;
      return;
    }
    messageWin.hidden = true;
    menuEl.closest('.menu-window')?.removeAttribute('hidden');
    focusItem(cursor);
  };
  messageWin.addEventListener('click', advanceMessage);

  const items: MenuItem[] = [
    {
      id: 'new',
      label: 'はじめから',
      enabled: () => true,
      run: () =>
        showMessage(
          '灰見市の夜は、まだ明けない。\nキャラクター選択と探索は、次の段階（P1）で遊べるようになる。',
        ),
    },
    {
      id: 'continue',
      label: 'つづきから',
      enabled: () => false, // セーブ機能はP2で実装
      run: () => undefined,
    },
    {
      id: 'sound',
      label: '',
      enabled: () => true,
      run: () => {
        setMuted(!isMuted());
        render();
        if (!isMuted()) sfx.decide();
      },
    },
  ];

  let cursor = 0;
  const buttons: HTMLButtonElement[] = [];

  const labelOf = (item: MenuItem): string =>
    item.id === 'sound' ? `おと：${isMuted() ? 'オフ' : 'オン'}` : item.label;

  const render = (): void => {
    menuEl.innerHTML = '';
    buttons.length = 0;
    items.forEach((item, index) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'none');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'menuitem');
      btn.className = 'menu-item';
      btn.textContent = labelOf(item);
      btn.disabled = !item.enabled();
      btn.setAttribute('aria-current', index === cursor ? 'true' : 'false');
      btn.addEventListener('mouseenter', () => {
        if (!btn.disabled && cursor !== index) {
          cursor = index;
          updateCursor();
          sfx.move();
        }
      });
      btn.addEventListener('focus', () => {
        cursor = index;
        updateCursor();
      });
      btn.addEventListener('click', () => select(index));
      li.appendChild(btn);
      menuEl.appendChild(li);
      buttons.push(btn);
    });
    updateCursor();
  };

  const updateCursor = (): void => {
    buttons.forEach((b, i) => b.setAttribute('aria-current', i === cursor ? 'true' : 'false'));
  };

  const focusItem = (index: number): void => {
    buttons[index]?.focus({ preventScroll: true });
  };

  const select = (index: number): void => {
    const item = items[index];
    if (!item || !item.enabled()) {
      sfx.cancel();
      return;
    }
    if (item.id !== 'sound') sfx.decide();
    item.run();
  };

  const move = (delta: number): void => {
    const n = items.length;
    let next = cursor;
    for (let step = 0; step < n; step++) {
      next = (next + delta + n) % n;
      if (items[next]?.enabled()) break;
    }
    if (next !== cursor) {
      cursor = next;
      updateCursor();
      focusItem(cursor);
      sfx.move();
    }
  };

  window.addEventListener('keydown', (e) => {
    if (!messageWin.hidden) {
      if (['Enter', ' ', 'z', 'Z', 'Escape', 'x', 'X'].includes(e.key)) {
        e.preventDefault();
        advanceMessage();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowUp':
      case 'w':
      case 'W':
        e.preventDefault();
        move(-1);
        break;
      case 'ArrowDown':
      case 's':
      case 'S':
        e.preventDefault();
        move(1);
        break;
      case 'z':
      case 'Z':
        e.preventDefault();
        select(cursor);
        break;
      case 'Enter':
      case ' ':
        // ボタンにフォーカスがあるときはボタン自身のクリックに任せる（二重決定を防ぐ）
        if (!(document.activeElement instanceof HTMLButtonElement)) {
          e.preventDefault();
          select(cursor);
        }
        break;
    }
  });

  render();
}

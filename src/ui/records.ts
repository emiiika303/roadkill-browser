/**
 * 記録の画面（タイトルから開く）。周回の記録を読むだけで、書き換えない（GDD 14.1・14.2）。
 * 図鑑（エコーズ・知人）、真相の断片、結末、解放の条件を見せる。
 */
import { titleOf } from '../core/narrate';
import { CONTENT } from '../core/content';
import { type MetaState, unlockProgress } from '../core/meta';
import { setRain } from './audio/ambience';
import { playMusic } from './audio/music';
import { sfx } from './audio/sound';
import { kanaHtml, profileHtml, quoteHtml } from './profile';

type Tab = 'codex' | 'truth' | 'endings' | 'unlock';
const TABS: { id: Tab; label: string }[] = [
  { id: 'codex', label: '図鑑' },
  { id: 'truth', label: '真相' },
  { id: 'endings', label: '結末' },
  { id: 'unlock', label: '解放' },
];

const esc = (t: string): string => t.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch] ?? ch);
const br = (t: string): string => esc(t).replaceAll('\n', '<br>');

export function mountRecords(root: HTMLElement, opts: { meta: MetaState; onBack: () => void }, signal: AbortSignal): void {
  const c = CONTENT;
  const m = opts.meta;
  playMusic('title');
  setRain('off');
  let tab: Tab = 'codex';
  root.innerHTML = `
    <main class="screen select-screen records-screen">
      <h2 class="select-title">記録</h2>
      <div class="window select-chars" role="tablist"></div>
      <section class="window select-detail records-body"></section>
      <div class="select-actions"></div>
    </main>`;
  const tabsEl = root.querySelector<HTMLDivElement>('.select-chars');
  const bodyEl = root.querySelector<HTMLElement>('.records-body');
  const actionsEl = root.querySelector<HTMLDivElement>('.select-actions');
  if (!tabsEl || !bodyEl || !actionsEl) throw new Error('記録画面の要素がありません');

  const codex = (): string => {
    const echoes = c.enemies.flatMap((e) => (e.echo && !c.companions.some((cp) => cp.callerEnemyId === e.id) ? [{ ...e, echo: e.echo }] : []));
    const rows = echoes.map((e) => {
      const decoded = m.decoded.includes(e.id);
      const seen = m.seen.includes(e.id) || decoded;
      if (!seen) return `<div class="info-card unknown"><div class="info-name">？？？</div><div class="dim">まだ出会っていない</div></div>`;
      return `<div class="info-card"><div class="info-name">${esc(titleOf(e))}${e.isBoss ? '（活路をふさぐ者）' : ''}</div>${e.epithet ? `<div class="dim small">${esc(e.name)}</div>` : ''}
        <div>「${esc(e.echo.speech.meet[0] ?? '')}」</div>
        ${decoded ? `<div>${esc(e.echo.revealText)}</div><div class="dim">暮らしの記録：${esc(e.echo.lifeRecord)}</div><div class="dim">応え方の最初の手：${esc(e.echo.answer.options[e.echo.answer.fixed[0] ?? 0] ?? '')}</div>` : '<div class="dim">正体はまだ分からない（解読すると、次のランから最初の手が分かる）</div>'}</div>`;
    });
    const friends = c.companions.map((cp) => {
      if (!m.friends.includes(cp.id)) return m.companions.includes(cp.id) ? `<div class="info-card"><div class="info-name">${esc(cp.fullName)}</div><div class="dim">（まだ記録はない）</div></div>` : '';
      const en = c.enemies.find((e) => e.id === cp.callerEnemyId);
      return `<div class="info-card"><div class="info-name">呼ぶ者（${esc(cp.name)}）</div><div class="dim">${esc(en?.echo?.lifeRecord ?? '')}</div></div>`;
    });
    const seenN = echoes.filter((e) => m.seen.includes(e.id) || m.decoded.includes(e.id)).length;
    const decN = echoes.filter((e) => m.decoded.includes(e.id)).length;
    return `<h3>エコーズ（出会った ${seenN}・解読 ${decN} / ${echoes.length}）</h3>${rows.join('')}
      <h3>知人（出会った仲間 ${m.companions.length} / ${c.companions.length}）</h3>${friends.join('') || '<p class="dim">まだだれにも会っていない</p>'}`;
  };

  const truth = (): string => {
    const rows = c.fragments.map((f, i) =>
      m.fragments.includes(f.id)
        ? `<div class="info-card"><div class="info-name">${i + 1}. ${esc(f.title)}</div><div>${br(f.text)}</div></div>`
        : `<div class="info-card unknown"><div class="info-name">${i + 1}. ？？？</div><div class="dim">手がかり：${esc(f.hint)}</div></div>`,
    );
    return `<h3>真相の断片（${m.fragments.length} / ${c.fragments.length}）</h3>
      <p class="dim small">見つけた断片は、ランが終わっても残る。すべて集めて脱出すると……</p>${rows.join('')}`;
  };

  const endings = (): string => {
    const rows = c.endings.map((e) =>
      m.endings.includes(e.id)
        ? `<div class="info-card"><div class="info-name">${esc(e.id)}　${esc(e.name)}</div><div class="dim">${e.kind === 'clear' ? '脱出' : '敗北'}</div></div>`
        : `<div class="info-card unknown"><div class="info-name">${esc(e.id)}　？？？</div></div>`,
    );
    const ROUTE: Record<string, string> = { special: 'A', normal: 'B', cost: 'C' };
    const quests = c.quests.map((q) => {
      const got = m.questEndings[q.id] ?? [];
      const marks = q.endings.map((e) => (got.includes(e.id) ? `${ROUTE[e.id] ?? ''}「${esc(e.title)}」` : `${ROUTE[e.id] ?? ''}「？？？」`)).join('　');
      return `<div class="info-card"><div class="info-name">${esc(q.title)}</div><div class="small">${marks}</div></div>`;
    });
    return `<h3>結末（${m.endings.length} / ${c.endings.length}）</h3><p class="dim small">これまで ${m.runs}回 遊び、${m.clears}回 脱出した。</p>${rows.join('')}
      <h3>活路の結末</h3>${quests.join('')}`;
  };

  const unlock = (): string => {
    const rows = c.characters
      .filter((ch) => ch.unlock)
      .map((ch) => {
        const prog = unlockProgress(m, ch);
        const done = m.unlocked.includes(ch.id);
        return `<div class="info-card"><div class="info-name">${done ? `${esc(ch.name)}（解放ずみ）` : '？？？'}</div>${done ? `${kanaHtml(ch)}<div>${ch.age}歳／${esc(ch.job)}</div>${quoteHtml(ch)}${profileHtml(ch)}` : ''}
          <div>条件：${esc(ch.unlock?.text ?? '')}</div><div class="dim">いま ${Math.min(prog?.have ?? 0, prog?.need ?? 0)} / ${prog?.need ?? 0}</div>
          </div>`;
      });
    return `<h3>解放</h3><p class="dim small">解放しなくても、だれでも脱出できる。</p>${rows.join('')}`;
  };

  const render = (): void => {
    tabsEl.innerHTML = '';
    for (const t of TABS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `cmd${t.id === tab ? ' selected' : ''}`;
      b.setAttribute('aria-pressed', t.id === tab ? 'true' : 'false');
      b.textContent = t.label;
      b.addEventListener('click', () => {
        sfx.move();
        tab = t.id;
        render();
      });
      tabsEl.appendChild(b);
    }
    bodyEl.innerHTML = { codex, truth, endings, unlock }[tab]();
    actionsEl.innerHTML = '';
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'cmd primary';
    back.textContent = 'もどる';
    back.addEventListener('click', () => {
      sfx.cancel();
      opts.onBack();
    });
    actionsEl.appendChild(back);
  };

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' || e.key === 'x' || e.key === 'X') opts.onBack();
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const i = TABS.findIndex((t) => t.id === tab);
        tab = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]?.id ?? 'codex';
        sfx.move();
        render();
      }
    },
    { signal },
  );
  render();
  actionsEl.querySelector('button')?.focus();
}

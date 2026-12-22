/** キャラクター選択（GDD 5.2・5.3）。キャラを選び、特性セットを1つ選ぶ。 */
import { CONTENT } from '../core/content';
import { isUnlocked, type MetaState, unlockProgress } from '../core/meta';
import { STATS, type Stat } from '../core/types';
import { artReady, bustReady, bustUrl, faceUrl } from './art/images';
import { setRain } from './audio/ambience';
import { playMusic } from './audio/music';
import { sfx } from './audio/sound';
import { kanaHtml, profileHtml, quoteHtml } from './profile';

const STAT_NAME: Record<Stat, string> = { STR: '筋力', AGI: '敏捷', INT: '知力', PER: '感覚', WIL: '意志', CHA: '魅力' };

export function mountSelect(
  root: HTMLElement,
  opts: { meta: MetaState; onStart: (characterId: string, traitSetId: string) => void; onBack: () => void },
  signal: AbortSignal,
): void {
  const chars = CONTENT.characters.filter((ch) => ch.available);
  playMusic('title');
  setRain('off');
  let ci = 0;
  let si = 0;

  root.innerHTML = `
    <main class="screen select-screen">
      <h2 class="select-title">だれで逃げる？</h2>
      <div class="window select-chars" role="tablist"></div>
      <section class="window select-detail"></section>
      <section class="window select-sets"></section>
      <div class="select-actions"></div>
    </main>`;
  const charsEl = root.querySelector<HTMLDivElement>('.select-chars');
  const detailEl = root.querySelector<HTMLElement>('.select-detail');
  const setsEl = root.querySelector<HTMLElement>('.select-sets');
  const actionsEl = root.querySelector<HTMLDivElement>('.select-actions');
  if (!charsEl || !detailEl || !setsEl || !actionsEl) throw new Error('選択画面の要素がありません');

  const button = (label: string, cls: string, run: () => void, pressed?: boolean): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = label;
    if (pressed !== undefined) b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    b.addEventListener('click', () => {
      sfx.decide();
      run();
    });
    return b;
  };

  const open = (i: number): boolean => {
    const ch = chars[i];
    return !!ch && isUnlocked(opts.meta, ch);
  };

  /** 胸から上の絵。まだ読めていなければ顔の絵 */
  const portrait = (id: string): { src: string; cls: string } => {
    const bust = bustUrl(id);
    return bust ? { src: bust, cls: 'bust-card' } : { src: faceUrl(id), cls: 'face-card' };
  };
  /** 絵が読めたら、絵だけ差し替える（ボタンとフォーカスはそのまま） */
  const swapPortrait = (): void => {
    const img = detailEl.querySelector<HTMLImageElement>('img');
    const ch = chars[ci];
    if (signal.aborted || !img || !ch) return;
    const p = portrait(ch.id);
    img.src = p.src;
    img.className = p.cls;
  };

  const render = (): void => {
    const ch = chars[ci];
    if (!ch) return;
    charsEl.innerHTML = '';
    chars.forEach((x, i) =>
      charsEl.appendChild(button(open(i) ? x.name : '？？？（未解放）', `cmd${i === ci ? ' selected' : ''}`, () => ((ci = i), (si = 0), render()), i === ci)),
    );
    if (!open(ci)) {
      // 解放されていないキャラ：条件と進み具合だけを見せる（GDD 14.1）
      const prog = unlockProgress(opts.meta, ch);
      detailEl.innerHTML = `<h3>？？？</h3><p>まだ選べない人物。</p><p>解放の条件：${ch.unlock?.text ?? ''}</p><p class="dim">いま ${prog?.have ?? 0} / ${prog?.need ?? 0}（「記録」で確かめられる）</p>`;
      setsEl.innerHTML = '';
      actionsEl.innerHTML = '';
      actionsEl.appendChild(button('もどる', 'cmd', opts.onBack));
      return;
    }

    const face = portrait(ch.id);
    detailEl.innerHTML = `
      ${face.src ? `<img class="${face.cls}" src="${face.src}" alt="">` : ''}<h3 class="sel-ch-name">${ch.name}</h3>
      ${kanaHtml(ch)}
      <div class="sel-ch-job">${ch.age}歳／${ch.job}</div>
      ${quoteHtml(ch)}
      ${profileHtml(ch)}
      <table class="stats"><tr>${STATS.map((s) => `<th>${STAT_NAME[s]}</th>`).join('')}</tr>
      <tr>${STATS.map((s) => `<td><b>${ch.stats[s]}</b></td>`).join('')}</tr></table>
      <p class="dim small">能力値は1〜10（ふつうの大人は5）。判定は10面サイコロ＋能力値。</p>`;

    setsEl.innerHTML = '<h3>特性セット（どちらか1つ）</h3>';
    ch.traitSets.forEach((set, i) => {
      const b = button('', `cmd set${i === si ? ' selected' : ''}`, () => ((si = i), render()), i === si);
      b.innerHTML = `<span class="cmd-label set-name">${i === si ? '▶ ' : ''}［${set.name}］</span><span class="cmd-sub"></span>`;
      (b.querySelector('.cmd-sub') as HTMLElement).textContent = set.description;
      setsEl.appendChild(b);
    });

    actionsEl.innerHTML = '';
    const set = ch.traitSets[si];
    actionsEl.appendChild(button('この内容ではじめる', 'cmd primary', () => set && opts.onStart(ch.id, set.id)));
    actionsEl.appendChild(button('もどる', 'cmd', opts.onBack));
  };

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' || e.key === 'x' || e.key === 'X') opts.onBack();
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        ci = (ci + (e.key === 'ArrowRight' ? 1 : chars.length - 1)) % chars.length;
        si = 0;
        sfx.move();
        render();
      }
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && open(ci)) {
        si = 1 - si;
        sfx.move();
        render();
      }
      if ((e.key === 'z' || e.key === 'Z') && open(ci)) {
        const ch = chars[ci];
        const set = ch?.traitSets[si];
        if (ch && set) opts.onStart(ch.id, set.id);
      }
    },
    { signal },
  );
  render();
  actionsEl.querySelector('button')?.focus();
  void artReady.then(swapPortrait);
  for (const ch of chars) if (isUnlocked(opts.meta, ch)) void bustReady(ch.id).then(swapPortrait);
}

/**
 * ゲーム本編の画面。状態（RunState）を読んで描き、入力をコマンドとしてエンジンに渡すだけ。
 * 体力などの数値をUIが直接書き換えることはない（GDD 15.3）。
 */
import { ACTION_DEFS, apMax, canReserve, DIST_LABEL, INTENT_LABEL } from '../core/combat';
import { byId, CONTENT } from '../core/content';
import {
  availableQuestScenes,
  BASE_ACTIONS,
  broadcastText,
  canBaseAction,
  canCraft,
  choiceAvailable,
  craftMinutes,
  currentMainStage,
  currentSubStage,
  REST_MINUTES,
  restDespair,
  step,
  STORAGE_SLOTS,
  visibleChoices,
} from '../core/engine';
import {
  checkMod,
  chanceLabel,
  clockText,
  conditionCheckMod,
  conditionMoveMinutes,
  hasTrait,
  LEVEL_RECOVER,
  maxHp,
  nextLevelXp,
  periodOf,
  STAT_CAP,
} from '../core/rules';
import { type BaseActionId, type CombatAction, type CombatActionId, type Command, type ResultView, type RunState, type Stat, STATS } from '../core/types';
import { drawScene, H as SCENE_H, W as SCENE_W } from './art/scenes';
import { drawSprite, SPRITE_H, SPRITE_W } from './art/sprites';
import { PAL } from './palette';
import { clearRun, saveRun, settings } from './settings';
import { sfx } from './sfx';

const c = CONTENT;

/** 変化の一覧の色分け：良い変化は緑、悪い変化は赤 */
function changeTone(text: string): string {
  if (/^(絶望値|気配) \+/.test(text)) return 'bad';
  if (/^絶望値 −/.test(text)) return 'good';
  if (/−|がない|渇|空腹|失|果たせなく|状態「|疲労|置いていった|入りきらなかった|これ以上/.test(text)) return 'bad';
  if (/\+|治った|達成|解読|手に入れた|見つけた|おさまった/.test(text)) return 'good';
  return '';
}
const STAT_NAME: Record<Stat, string> = { STR: '筋力', AGI: '敏捷', INT: '知力', PER: '感覚', WIL: '意志', CHA: '魅力' };

type Panel = null | 'status' | 'craft' | 'quest' | 'record' | 'storage';

interface Cmd {
  label: string;
  sub?: string;
  disabled?: boolean;
  primary?: boolean;
  run: () => void;
}

export function mountGame(root: HTMLElement, initial: RunState, onExit: () => void, signal: AbortSignal): void {
  let state = initial;
  let panel: Panel = null;
  let proPage = 0;
  let queue: CombatAction[] = [];
  let target: number | null = null;
  let toast = '';
  /** 残響に応える：入力中の応え方（null なら入力していない） */
  let answering: number[] | null = null;
  /** ステータス画面でタップしたアイテム */
  let picked: { kind: 'inv' | 'eq' | 'mat' | 'store'; key: string | number } | null = null;

  root.innerHTML = `
    <main class="screen game-screen">
      <header class="status" aria-live="polite"></header>
      <div class="scene-frame">
        <canvas class="scene" aria-hidden="true"></canvas>
        <div class="scene-label"></div>
      </div>
      <section class="window text-window" aria-live="polite">
        <p class="message"></p>
        <ul class="changes"></ul>
      </section>
      <section class="window cmd-window">
        <div class="cmd-info"></div>
        <div class="cmds" role="menu"></div>
      </section>
      <nav class="tabs"></nav>
    </main>
  `;
  const q = <T extends Element>(sel: string): T => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error(`要素がありません: ${sel}`);
    return el;
  };
  const statusEl = q<HTMLElement>('.status');
  const frameEl = q<HTMLDivElement>('.scene-frame');
  const canvas = q<HTMLCanvasElement>('canvas.scene');
  const labelEl = q<HTMLDivElement>('.scene-label');
  const textWin = q<HTMLElement>('.text-window');
  const msgEl = q<HTMLParagraphElement>('.message');
  const changesEl = q<HTMLUListElement>('.changes');
  const cmdWin = q<HTMLElement>('.cmd-window');
  const infoEl = q<HTMLDivElement>('.cmd-info');
  const cmdsEl = q<HTMLDivElement>('.cmds');
  const tabsEl = q<HTMLElement>('.tabs');

  canvas.width = SCENE_W;
  canvas.height = SCENE_H;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Canvas 2D が使えません');

  // ---------------------------------------------------------------- 文字送り
  let typingTimer: number | undefined;
  let shownText = '';
  let fullText = '';
  const typeText = (text: string, changes: string[]): void => {
    changesEl.innerHTML = '';
    for (const ch of changes) {
      const li = document.createElement('li');
      li.textContent = ch;
      li.className = changeTone(ch);
      changesEl.appendChild(li);
    }
    if (text === shownText) {
      markOverflow();
      return;
    }
    shownText = text;
    fullText = text;
    textWin.scrollTop = 0;
    window.clearInterval(typingTimer);
    if (settings.fastText || settings.fx === 'off') {
      msgEl.textContent = text;
      typingTimer = undefined;
      changesEl.hidden = false;
      markOverflow();
      return;
    }
    let i = 0;
    msgEl.textContent = '';
    changesEl.hidden = true;
    typingTimer = window.setInterval(() => {
      i += 2;
      msgEl.textContent = fullText.slice(0, i);
      if (i % 4 === 0) sfx.text();
      if (i >= fullText.length) {
        window.clearInterval(typingTimer);
        typingTimer = undefined;
        changesEl.hidden = false;
      }
      markOverflow();
    }, 28);
  };
  /** 本文が枠に収まらないときは「▼」を出す */
  const markOverflow = (): void => {
    textWin.classList.toggle('more', textWin.scrollHeight > textWin.clientHeight + 4 && textWin.scrollTop + textWin.clientHeight < textWin.scrollHeight - 4);
  };
  textWin.addEventListener('scroll', markOverflow);
  const skipTyping = (): boolean => {
    if (typingTimer === undefined) return false;
    window.clearInterval(typingTimer);
    typingTimer = undefined;
    msgEl.textContent = fullText;
    changesEl.hidden = false;
    markOverflow();
    return true;
  };
  textWin.addEventListener('click', skipTyping);

  // ---------------------------------------------------------------- 演出
  const playFx = (fx: string): void => {
    if (settings.fx === 'off') return;
    const cls = `fx-${fx}${settings.fx === 'weak' ? '-weak' : ''}`;
    frameEl.classList.remove(cls);
    void frameEl.offsetWidth;
    frameEl.classList.add(cls);
    window.setTimeout(() => frameEl.classList.remove(cls), 600);
  };

  // ---------------------------------------------------------------- エンジン呼び出し
  const act = (cmd: Command): void => {
    const before = state;
    try {
      state = step(state, cmd, c);
    } catch (e) {
      sfx.cancel();
      toast = (e as Error).message;
      render();
      return;
    }
    toast = '';
    if (!saveRun(state)) toast = '保存に失敗しました（ブラウザの容量や設定を確認してください）';
    // 演出
    if (state.player.hp < before.player.hp) {
      sfx.hit();
      playFx('shake');
    } else if (state.event?.result?.fx && state.event.result !== before.event?.result) {
      const fx = state.event.result.fx;
      playFx(fx === 'sfx' ? 'flash' : fx);
    }
    if (state.parts.length > before.parts.length) sfx.good();
    if (state.phase === 'result') clearRun();
    if (state.phase !== 'combat') {
      queue = [];
      target = null;
      answering = null;
    }
    picked = null;
    render();
    focusFirst();
  };

  // ---------------------------------------------------------------- 描画：ステータス
  const renderHeader = (): void => {
    const s = state;
    const cal = byId(c.calamities, s.calamityId);
    const noise = s.areaNoise[s.locationId] ?? 0;
    const showNum = !!hasTrait(s, c, 'showNoiseNumber');
    const meter = '■'.repeat(Math.min(5, Math.ceil(noise / 2))) + '□'.repeat(5 - Math.min(5, Math.ceil(noise / 2)));
    const conds = s.player.conditions.map((x) => byId(c.conditions, x.id).name);
    const hpMax = maxHp(s, c);
    const danger = (v: number, max: number): string => (v <= max * 0.25 ? 'danger' : v <= max * 0.5 ? 'warn' : '');
    statusEl.innerHTML = `
      <div class="st-row"><span>${clockText(s.clock)}</span><span class="dim">Lv${s.player.level}${s.player.pendingLevelUps ? '<span class="warn">↑</span>' : ''}　災厄：${cal.name}</span></div>
      <div class="st-row">
        <span class="${danger(s.player.hp, hpMax)}">体力 ${s.player.hp}/${hpMax}</span>
        <span class="${danger(s.player.mind, s.player.mindMax)}">精神 ${s.player.mind}/${s.player.mindMax}</span>
        <span class="${s.despair >= 75 ? 'danger' : s.despair >= 50 ? 'warn' : ''}">絶望 ${s.despair}%</span>
      </div>
      <div class="st-row small">
        <span>気配 ${showNum ? `${noise}/10` : meter}</span>
        <span>部品 ${s.parts.length}/5</span>
        ${s.player.fatigue > 0 ? `<span class="warn">疲労${s.player.fatigue}</span>` : ''}
        ${s.player.mind <= 5 ? '<span class="danger">動揺</span>' : ''}
      </div>
      ${conds.length ? `<div class="st-row small warn">状態：${conds.join('・')}</div>` : ''}
    `;
  };

  // ---------------------------------------------------------------- 描画：場面
  const sceneId = (): string => {
    const s = state;
    if (s.event) return byId(c.events, s.event.eventId).sceneId;
    return byId(c.locations, s.locationId).sceneId;
  };
  const sceneName = (): string => {
    const s = state;
    if (s.event) return byId(c.events, s.event.eventId).title;
    return byId(c.locations, s.locationId).name;
  };

  let frame = 0;
  const drawFrame = (): void => {
    const s = state;
    drawScene(g, s.phase === 'prologue' ? 'residential' : sceneId(), {
      period: periodOf(s.clock),
      blackout: s.worldChanges.some((id) => byId(c.worldChanges, id).effects.blackout),
      rain: true,
      frame,
    });
    const cs = s.combat;
    if (cs && s.phase === 'combat') {
      const living = cs.enemies.filter((e) => !e.dead);
      const scaleOf = { far: 2, mid: 3, contact: 4 } as const;
      // 遠い敵から描く
      const order = living.slice().sort((a, b) => scaleOf[a.distance] - scaleOf[b.distance]);
      order.forEach((e) => {
        const idx = living.indexOf(e);
        const sc = scaleOf[e.distance];
        const cx = Math.round(SCENE_W / 2 + (idx - (living.length - 1) / 2) * 70);
        const x = cx - Math.round((SPRITE_W * sc) / 2);
        const y = SCENE_H - SPRITE_H * sc + (e.distance === 'contact' ? 20 : e.distance === 'mid' ? -2 : -22);
        const attacking = e.intent === 'bite' || e.intent === 'grab' || e.intent === 'sprint';
        const f: 0 | 1 = attacking ? (Math.floor(frame / 3) % 2 === 0 ? 1 : 0) : Math.floor(frame / 8) % 4 === 0 ? 1 : 0;
        const def = byId(c.enemies, e.enemyId);
        drawSprite(g, def.spriteId, x, y, sc, settings.fx === 'off' ? 0 : f, { dim: e.intent === 'stunned' });
        if (e.uid === target && living.length > 1) {
          g.fillStyle = PAL.paper;
          g.fillRect(cx - 2, Math.max(2, y - 6), 5, 2);
          g.fillRect(cx - 1, Math.max(2, y - 4), 3, 1);
        }
      });
    }
  };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = 0;
  const loop = (now: number): void => {
    if (signal.aborted) return;
    if (now - last > 120) {
      last = now;
      if (!(reduce || settings.fx === 'off')) frame++;
      drawFrame();
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  // ---------------------------------------------------------------- 描画：コマンド
  const renderCmds = (cmds: Cmd[], layout: 'grid' | 'list' = 'grid'): void => {
    cmdsEl.innerHTML = '';
    cmdsEl.className = `cmds ${layout}`;
    for (const cmd of cmds) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `cmd${cmd.primary ? ' primary' : ''}`;
      b.setAttribute('role', 'menuitem');
      b.disabled = !!cmd.disabled;
      b.innerHTML = `<span class="cmd-label"></span>${cmd.sub ? '<span class="cmd-sub"></span>' : ''}`;
      (b.querySelector('.cmd-label') as HTMLElement).textContent = cmd.label;
      if (cmd.sub) (b.querySelector('.cmd-sub') as HTMLElement).textContent = cmd.sub;
      b.addEventListener('click', () => {
        if (b.disabled) return;
        sfx.decide();
        cmd.run();
      });
      b.addEventListener('mouseenter', () => {
        if (!b.disabled) b.focus({ preventScroll: true });
      });
      cmdsEl.appendChild(b);
    }
  };

  const showResultOr = (fallback: string, result: ResultView | null): void => {
    if (result) typeText(result.text || fallback, result.changes);
    else typeText(fallback, []);
  };

  // ---------------------------------------------------------------- 各場面
  const renderPrologue = (): void => {
    const pages = c.text.prologue;
    typeText(pages[proPage] ?? '', []);
    infoEl.textContent = `プロローグ ${proPage + 1}/${pages.length}`;
    const lastPage = proPage >= pages.length - 1;
    renderCmds([
      {
        label: lastPage ? 'はじめる' : '次へ',
        primary: true,
        run: () => {
          if (skipTyping()) return;
          if (lastPage) act({ type: 'begin' });
          else {
            proPage++;
            render();
          }
        },
      },
    ]);
  };

  const renderNotice = (): void => {
    const n = state.notices[0];
    if (!n) return;
    typeText(`【${n.title}】\n${n.text}`, n.changes);
    infoEl.textContent = '';
    renderCmds([{ label: '次へ', primary: true, run: () => (skipTyping() ? undefined : act({ type: 'ackNotice' })) }]);
  };

  const travelCmds = (): Cmd[] => {
    const loc = byId(c.locations, state.locationId);
    const move = 30 + conditionMoveMinutes(state, c);
    return loc.edges.map((to) => {
      const dest = byId(c.locations, to);
      return {
        label: dest.kind === 'base' ? '拠点に戻る' : `${dest.name.replace(/（.*）/, '')}へ行く`,
        sub: `${move}分・絶望+1`,
        run: () => act({ type: 'travel', to }),
      };
    });
  };

  const renderHub = (): void => {
    const loc = byId(c.locations, state.locationId);
    showResultOr(`${loc.description}\n\nラジオ：${broadcastText(state, c)}`, state.lastResult);
    const main = currentMainStage(state, c);
    const sub = currentSubStage(state, c);
    infoEl.innerHTML = '';
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = `${main ? `依頼：${main.label}（${byId(c.locations, main.area).name}）${sub ? ` ／ サブ：${sub.label}` : ''}` : ''}${state.base.barricade ? `　バリケード${state.base.barricade}段階` : ''}`;
    infoEl.appendChild(hint);
    const baseCmd = (id: BaseActionId, sub: string): Cmd => {
      const def = BASE_ACTIONS[id];
      const ok = canBaseAction(state, c, id);
      return {
        label: def.label,
        sub: ok.ok ? `${def.minutes}分・絶望+${def.despair}${def.oncePerQuest ? '・依頼ごとに1回' : ''}${sub ? `・${sub}` : ''}` : (ok.reason ?? ''),
        disabled: !ok.ok,
        run: () => act({ type: 'baseAction', action: id }),
      };
    };
    renderCmds([
      ...travelCmds(),
      { label: '休む', sub: `${REST_MINUTES / 60}時間・絶望+${restDespair(state)}・体力と精神が回復`, run: () => act({ type: 'rest' }) },
      baseCmd('cook', '食料1→体力・精神'),
      baseCmd('bath', '精神が回復'),
      baseCmd('news', '街の情報'),
      { label: '作業台', sub: '工作（クラフト）', run: () => openPanel('craft') },
      baseCmd('barricade', '木材2・釘1'),
      { label: '物置', sub: `預ける・出す（${state.base.storage.length}/${STORAGE_SLOTS}）`, run: () => openPanel('storage') },
    ]);
  };

  const renderArea = (): void => {
    const loc = byId(c.locations, state.locationId);
    showResultOr(loc.description, state.lastResult);
    infoEl.innerHTML = '';
    const scenes = availableQuestScenes(state, c);
    renderCmds([
      ...scenes.map((st) => ({
        label: `★ ${st.label}`,
        sub: st.id.startsWith('s') ? 'サブクエスト・20分' : '依頼・20分',
        primary: true,
        run: () => act({ type: 'questScene', stageId: st.id }),
      })),
      { label: '探索する', sub: '20分・絶望+1', run: () => act({ type: 'explore', careful: false }) },
      { label: '慎重に探索する', sub: '40分・絶望+1・先手を取りやすい', run: () => act({ type: 'explore', careful: true }) },
      ...travelCmds(),
    ]);
  };

  const renderLevelUp = (): void => {
    const p = state.player;
    typeText(`レベルアップ！（Lv${p.level}）\n能力値を1つ上げるか、体力か精神力を少し回復する。`, []);
    infoEl.textContent = p.pendingLevelUps > 1 ? `あと${p.pendingLevelUps}回選べる` : '';
    const stats: Stat[] = ['STR', 'AGI', 'INT', 'PER', 'WIL', 'CHA'];
    renderCmds([
      ...stats.map((st) => ({
        label: `${STAT_NAME[st]} +1`,
        sub: `${'●'.repeat(p.stats[st])}${'○'.repeat(Math.max(0, STAT_CAP - p.stats[st]))}${p.stats[st] >= STAT_CAP ? ' 上限' : ''}`,
        disabled: p.stats[st] >= STAT_CAP,
        run: () => act({ type: 'levelUp', choice: st }),
      })),
      { label: `体力を${LEVEL_RECOVER}回復`, sub: `いま ${p.hp}/${maxHp(state, c)}`, run: () => act({ type: 'levelUp', choice: 'hp' }) },
      { label: `精神力を${LEVEL_RECOVER}回復`, sub: `いま ${p.mind}/${p.mindMax}`, run: () => act({ type: 'levelUp', choice: 'mind' }) },
    ]);
  };

  const renderEvent = (): void => {
    const ae = state.event;
    if (!ae) return;
    const ev = byId(c.events, ae.eventId);
    infoEl.textContent = '';
    if (ae.result) {
      typeText(ae.result.text, ae.result.changes);
      renderCmds([{ label: '次へ', primary: true, run: () => (skipTyping() ? undefined : act({ type: 'continue' })) }]);
      return;
    }
    const node = ev.nodes[ae.nodeId];
    typeText(node?.text ?? '', []);
    const cmds: Cmd[] = visibleChoices(state, c).map((ch) => {
      const ok = choiceAvailable(state, c, ch);
      let sub = '';
      if (ch.kind === 'check' && ch.check) {
        const mod = checkMod(state, c, ch.check.stat);
        sub = `［${STAT_NAME[ch.check.stat]}の判定・成功率 ${chanceLabel(mod, ch.check.difficulty)}］`;
      } else if (ch.kind === 'locked') sub = ok ? `${ch.lock?.label.replace('要：', '✓ ') ?? ''}` : (ch.lock?.label ?? '');
      return { label: ch.label, sub, disabled: !ok, run: () => act({ type: 'choose', choiceId: ch.id }) };
    });
    renderCmds(cmds, 'list');
  };

  const renderCombat = (): void => {
    const cs = state.combat;
    if (!cs) return;
    const living = cs.enemies.filter((e) => !e.dead);
    if (cs.over) {
      typeText([...cs.roundLog, '', ...(cs.over === 'lose' ? ['……'] : [])].join('\n').trim(), cs.summary);
      infoEl.textContent = '';
      renderCmds([{ label: '次へ', primary: true, run: () => (skipTyping() ? undefined : act({ type: 'continue' })) }]);
      return;
    }
    if (target === null || !living.some((e) => e.uid === target)) target = living.find((e) => e.distance === 'contact')?.uid ?? living[0]?.uid ?? null;
    typeText(cs.roundLog.join('\n'), []);

    // 敵の一覧（タップで狙う相手を選ぶ）
    infoEl.innerHTML = '';
    const list = document.createElement('div');
    list.className = 'enemies';
    for (const e of living) {
      const def = byId(c.enemies, e.enemyId);
      const intent = INTENT_LABEL[e.intent];
      const hpPct = e.hp / def.hp;
      const bar = '■'.repeat(Math.max(1, Math.ceil(hpPct * 5))) + '□'.repeat(5 - Math.max(1, Math.ceil(hpPct * 5)));
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `enemy${e.uid === target ? ' selected' : ''}`;
      b.setAttribute('aria-pressed', e.uid === target ? 'true' : 'false');
      b.innerHTML = `
        <span class="en-name">${e.uid === target ? '▶' : '　'}${def.name}<span class="en-dist">［${DIST_LABEL[e.distance]}］</span><span class="en-hp">${bar}</span></span>
        <span class="en-intent">予兆：${intent.sign}（→${intent.action}）</span>
        <span class="en-echo">残響：${echoStatus(e.enemyId)}${e.rage ? `　<span class="danger">激昂 攻撃+${e.rage}</span>` : ''}</span>`;
      b.addEventListener('click', () => {
        target = e.uid;
        sfx.move();
        render();
      });
      list.appendChild(b);
    }
    infoEl.appendChild(list);
    const used = queue.reduce((n, a) => n + ACTION_DEFS[a.action].ap, 0);
    const max = apMax(state, c);
    const meter = document.createElement('div');
    meter.className = 'combat-meter';
    meter.innerHTML = `
      <span>AP <b>${max - used}</b>/${max}</span>
      <span class="${cs.noise >= 8 ? 'danger' : cs.noise >= 5 ? 'warn' : ''}">騒音 ${'■'.repeat(cs.noise)}${'□'.repeat(10 - cs.noise)}</span>
      ${cs.restrained ? '<span class="danger">掴まれている</span>' : ''}
      ${cs.aim > 0 ? `<span>命中+${cs.aim}</span>` : ''}
      <span>ラウンド${cs.round}</span>`;
    infoEl.appendChild(meter);
    const qEl = document.createElement('div');
    qEl.className = 'queue';
    qEl.textContent = queue.length ? `予約：${queue.map((a) => (a.action === 'answer' ? '応える' : ACTION_DEFS[a.action].label)).join(' → ')}` : '行動を選んで予約し、「実行」で確定する';
    infoEl.appendChild(qEl);

    const order: CombatActionId[] = ['attack', 'strong', 'push', 'guard', 'aim', 'observe', 'answer', 'decoy', 'heal', 'shake', 'flee'];
    if (answering !== null) {
      renderAnswer();
      return;
    }
    const cmds: Cmd[] = [];
    for (const id of order) {
      const def = ACTION_DEFS[id];
      const a: CombatAction = def.needsTarget && target !== null ? { action: id, target } : { action: id };
      const check = canReserve(state, c, queue, a);
      // その場で意味のない行動は隠す（振りほどくは掴まれたときだけ、など）
      if (id === 'shake' && !cs.restrained) continue;
      if (id === 'flee' && cs.bossFight) continue;
      cmds.push({
        label: `${def.label} ${def.ap}`,
        sub: check.ok ? def.help : (check.reason ?? ''),
        disabled: !check.ok,
        run: () => {
          if (id === 'answer' && target !== null) {
            // 応え方の入力へ。分かっている手は最初から埋めておく
            const en = state.combat?.enemies.find((x) => x.uid === target);
            const ans = en ? byId(c.enemies, en.enemyId).echo.answer : null;
            answering = ans && en ? ans.sequence.slice(0, state.echoKnown[en.enemyId] ?? 0) : [];
            render();
            return;
          }
          queue.push(a);
          render();
        },
      });
    }
    cmds.push({
      label: '1つ戻す',
      disabled: queue.length === 0,
      run: () => {
        queue.pop();
        render();
      },
    });
    cmds.push({
      label: '実行',
      primary: true,
      disabled: queue.length === 0,
      run: () => {
        const actions = queue;
        queue = [];
        sfx.strike();
        act({ type: 'combatExecute', actions });
      },
    });
    renderCmds(cmds);
  };

  const echoStatus = (enemyId: string): string => {
    const ans = byId(c.enemies, enemyId).echo.answer;
    const known = state.echoKnown[enemyId] ?? 0;
    if (known >= ans.sequence.length) return `解読済み（${ans.sequence.map((i) => ans.options[i]).join('→')}）`;
    return known > 0 ? `${known}/${ans.sequence.length}手判明（${ans.sequence.slice(0, known).map((i) => ans.options[i]).join('→')}→？）` : `未解読（${ans.sequence.length}手）`;
  };

  /** 残響に応える：応え方を順番に選ぶ（お祓い型） */
  const renderAnswer = (): void => {
    const cs = state.combat;
    const en = cs?.enemies.find((x) => x.uid === target && !x.dead);
    if (!cs || !en || answering === null) {
      answering = null;
      return;
    }
    const def = byId(c.enemies, en.enemyId);
    const ans = def.echo.answer;
    const known = state.echoKnown[en.enemyId] ?? 0;
    const seq = answering;
    const steps = ans.sequence.map((_, i) => {
      const v = seq[i];
      const mark = i < known ? '✓' : '';
      return `${i + 1}手目：${v === undefined ? '？' : `${ans.options[v] ?? ''}${mark}`}`;
    });
    const box = document.createElement('div');
    box.className = 'answer-box';
    box.innerHTML = `<div>${def.name}に応える（正解：${def.echo.weakness.stunRounds}ラウンド停止／失敗：激昂）</div><div class="answer-steps"></div>`;
    (box.querySelector('.answer-steps') as HTMLElement).textContent = steps.join('　');
    infoEl.appendChild(box);
    const full = seq.length >= ans.sequence.length;
    const cmds: Cmd[] = [];
    if (!full) {
      ans.options.forEach((opt, i) => {
        cmds.push({
          label: opt,
          sub: `${seq.length + 1}手目`,
          run: () => {
            answering = [...seq, i];
            render();
          },
        });
      });
    }
    cmds.push({
      label: '1手戻す',
      disabled: seq.length <= known,
      run: () => {
        answering = seq.slice(0, -1);
        render();
      },
    });
    cmds.push({
      label: 'この順で応える（AP2）',
      primary: true,
      disabled: !full || !canReserve(state, c, queue, { action: 'answer', target: en.uid, sequence: seq }).ok,
      run: () => {
        queue.push({ action: 'answer', target: en.uid, sequence: seq });
        answering = null;
        render();
      },
    });
    cmds.push({
      label: 'やめる',
      run: () => {
        answering = null;
        render();
      },
    });
    renderCmds(cmds);
  };

  const renderResult = (): void => {
    const o = state.outcome;
    const ending = o ? byId(c.endings, o.endingId) : null;
    const st = state.stats;
    typeText(`【${ending?.name ?? ''}】\n${ending?.text ?? ''}`, [
      `${clockText(state.clock)}（絶望値 ${state.despair}%）`,
      `探索 ${st.explores}回・戦闘 ${st.battles}回・撃破 ${st.kills}・逃走 ${st.fled}・制作 ${st.crafted}`,
      `解読したエコーズ ${state.decoded.length}種`,
      ...(state.quest.endingId ? [`「${byId(c.quests, state.quest.questId).title}」の結末：${byId(c.quests, state.quest.questId).endings.find((e) => e.id === state.quest.endingId)?.title ?? ''}`] : []),
    ]);
    infoEl.textContent = o?.kind === 'clear' ? '試作版クリア' : '敗北';
    renderCmds([{ label: 'タイトルへ', primary: true, run: onExit }]);
  };

  // ---------------------------------------------------------------- パネル（持ち物・作る・依頼・記録）
  const openPanel = (p: Panel): void => {
    panel = panel === p ? null : p;
    picked = null;
    render();
    focusFirst();
  };
  const canManage = (): boolean => state.phase === 'hub' || state.phase === 'area';

  const renderStatus = (): void => {
    const s = state;
    const ch = byId(c.characters, s.player.characterId);
    const set = ch.traitSets.find((t) => t.id === s.player.traitSetId);
    const p = s.player;
    const next = nextLevelXp(p.level);
    infoEl.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'panel';
    const statRows = STATS.map((st) => {
      const mod = conditionCheckMod(s, c, st);
      return `<tr><th>${STAT_NAME[st]}</th><td>${'●'.repeat(p.stats[st])}${'○'.repeat(Math.max(0, STAT_CAP - p.stats[st]))}</td><td>${p.stats[st]}${mod ? `<span class="danger">（${mod}）</span>` : ''}</td></tr>`;
    }).join('');
    const eq = (['weapon', 'armor', 'accessory'] as const).map((slot) => {
      const e = s.equipment[slot];
      return `<li>${{ weapon: '武器', armor: '防具', accessory: '装身具' }[slot]}：${e ? byId(c.items, e.itemId).name + (e.durability !== undefined ? `（耐久${e.durability}）` : '') : 'なし'}</li>`;
    });
    box.innerHTML = `
      <h3>${ch.name}　Lv${p.level}　経験値 ${p.xp}${next !== null ? `／次 ${next}` : '（最大）'}</h3>
      <p>体力 ${p.hp}/${maxHp(s, c)}　精神力 ${p.mind}/${p.mindMax}　疲労 ${p.fatigue}</p>
      <p class="dim">特性：［${set?.name ?? ''}］</p>
      <table class="stats-v">${statRows}</table>
      <h3>状態</h3><p>${p.conditions.map((x) => `${byId(c.conditions, x.id).name}：${byId(c.conditions, x.id).description}`).join('<br>') || 'なし'}</p>
      <h3>装備</h3><ul>${eq.join('')}</ul>
      <h3>所持品（${s.inventory.length}/8）・素材 — タップで使う／捨てる</h3>`;
    infoEl.appendChild(box);

    if (picked) {
      renderPicked();
      return;
    }
    const cmds: Cmd[] = [];
    (['weapon', 'armor', 'accessory'] as const).forEach((slot) => {
      const e = s.equipment[slot];
      if (e) cmds.push({ label: `［装備中］${byId(c.items, e.itemId).name}`, sub: byId(c.items, e.itemId).description, run: () => pick('eq', slot) });
    });
    s.inventory.forEach((e, i) => {
      const def = byId(c.items, e.itemId);
      cmds.push({ label: `${def.name}${e.qty > 1 ? ` ×${e.qty}` : ''}${e.durability !== undefined ? `（耐久${e.durability}）` : ''}`, sub: def.description, run: () => pick('inv', i) });
    });
    for (const m of c.materials) {
      const n = s.materials[m.id] ?? 0;
      if (n > 0) cmds.push({ label: `［素材］${m.name} ×${n}`, sub: `素材袋（最大${m.stackLimit}）`, run: () => pick('mat', m.id) });
    }
    cmds.push({ label: '閉じる', primary: true, run: () => openPanel(null) });
    renderCmds(cmds, 'list');
  };

  const pick = (kind: 'inv' | 'eq' | 'mat' | 'store', key: string | number): void => {
    picked = { kind, key };
    render();
    focusFirst();
  };

  /** タップしたアイテムで何をするか選ぶ */
  const renderPicked = (): void => {
    const s = state;
    if (!picked) return;
    const back: Cmd = { label: 'やめる', primary: true, run: () => ((picked = null), render()) };
    const manage = canManage();
    const note = manage ? '' : '（探索中・拠点でだけ使える）';
    const cmds: Cmd[] = [];
    let title = '';
    if (picked.kind === 'inv' || picked.kind === 'store') {
      const list = picked.kind === 'inv' ? s.inventory : s.base.storage;
      const idx = picked.key as number;
      const e = list[idx];
      if (!e) return back.run();
      const def = byId(c.items, e.itemId);
      title = `${def.name}${e.qty > 1 ? ` ×${e.qty}` : ''}：${def.description}`;
      if (picked.kind === 'store') {
        cmds.push({ label: '持ち物に出す', disabled: s.inventory.length >= 8, run: () => act({ type: 'withdraw', index: idx }) });
      } else {
        if (['weapon', 'armor', 'accessory'].includes(def.category)) cmds.push({ label: '装備する', sub: note, disabled: !manage, run: () => act({ type: 'equip', index: idx }) });
        if (def.use) cmds.push({ label: '使う', sub: note, disabled: !manage, run: () => act({ type: 'useItem', index: idx }) });
        if (s.phase === 'hub' && def.category !== 'key') cmds.push({ label: '物置に預ける', disabled: s.base.storage.length >= STORAGE_SLOTS, run: () => act({ type: 'deposit', index: idx }) });
        if (def.category !== 'key') cmds.push({ label: '捨てる', sub: note, disabled: !manage, run: () => act({ type: 'dropItem', index: idx }) });
        else title += '（大事な物）';
      }
    } else if (picked.kind === 'eq') {
      const slot = picked.key as 'weapon' | 'armor' | 'accessory';
      const e = s.equipment[slot];
      if (!e) return back.run();
      title = `${byId(c.items, e.itemId).name}：${byId(c.items, e.itemId).description}`;
      cmds.push({ label: '外す', sub: note, disabled: !manage || s.inventory.length >= 8, run: () => act({ type: 'unequip', slot }) });
    } else {
      const id = picked.key as string;
      title = `${byId(c.materials, id).name} ×${s.materials[id] ?? 0}`;
      cmds.push({ label: '1つ捨てる', sub: note, disabled: !manage, run: () => act({ type: 'dropMaterial', materialId: id }) });
    }
    const t = document.createElement('div');
    t.className = 'picked';
    t.textContent = title;
    infoEl.appendChild(t);
    renderCmds([...cmds, back], 'list');
  };

  const renderStorage = (): void => {
    const s = state;
    typeText('物置。持ちきれない物を預けておける。', []);
    infoEl.innerHTML = '';
    if (picked) {
      renderPicked();
      return;
    }
    const cmds: Cmd[] = [];
    s.base.storage.forEach((e, i) => {
      const def = byId(c.items, e.itemId);
      cmds.push({ label: `［物置］${def.name}${e.qty > 1 ? ` ×${e.qty}` : ''}`, sub: def.description, run: () => pick('store', i) });
    });
    s.inventory.forEach((e, i) => {
      const def = byId(c.items, e.itemId);
      cmds.push({ label: `［持ち物］${def.name}${e.qty > 1 ? ` ×${e.qty}` : ''}`, sub: def.description, run: () => pick('inv', i) });
    });
    const head = document.createElement('div');
    head.className = 'hint';
    head.textContent = `物置 ${s.base.storage.length}/${STORAGE_SLOTS}　持ち物 ${s.inventory.length}/8 — タップして選ぶ`;
    infoEl.appendChild(head);
    cmds.push({ label: '閉じる', primary: true, run: () => openPanel(null) });
    renderCmds(cmds, 'list');
  };

  const renderCraft = (): void => {
    const s = state;
    typeText('ワゴン車の荷台を作業台にする。\n作るには時間がかかり、30分ごとに絶望値が1上がる。', []);
    infoEl.innerHTML = '';
    const mats = c.materials.map((m) => `${m.name}${s.materials[m.id] ?? 0}`).join('　');
    const box = document.createElement('div');
    box.className = 'panel';
    box.innerHTML = `<h3>素材袋</h3><p>${mats}</p>`;
    infoEl.appendChild(box);
    const cmds: Cmd[] = s.knownRecipes.map((rid) => {
      const r = byId(c.recipes, rid);
      const ok = canCraft(s, c, rid);
      const need = r.materials.map((m) => `${byId(c.materials, m.materialId).name}${m.qty}（${s.materials[m.materialId] ?? 0}）`).join('・');
      return {
        label: `${r.name}［${r.category}］ ${craftMinutes(s, c, rid)}分`,
        sub: `${need} — ${ok.ok ? r.description : (ok.reason ?? '')}`,
        disabled: !ok.ok || s.phase !== 'hub',
        run: () => act({ type: 'craft', recipeId: rid }),
      };
    });
    cmds.push({ label: '閉じる', primary: true, run: () => openPanel(null) });
    renderCmds(cmds, 'list');
  };

  const renderQuest = (): void => {
    const s = state;
    const qd = byId(c.quests, s.quest.questId);
    const main = currentMainStage(s, c);
    const subText = { hidden: '（まだ見つけていない）', active: `進行中：${qd.sub.summary}\n報酬：${qd.sub.rewardText}`, done: '達成', expired: '果たせなかった' }[s.quest.sub];
    typeText(
      `【${qd.title}】（部品：${byId(c.parts, qd.partId).name}）\n${qd.summary}\n\n今やること：${s.quest.done ? '完了' : main ? `${main.label}（${byId(c.locations, main.area).name}）` : '—'}\n\nサブクエスト「${s.quest.sub === 'hidden' ? '？？？' : qd.sub.title}」\n${subText}`,
      [],
    );
    infoEl.innerHTML = `<div class="panel"><p>部品：${c.parts.map((p) => (s.parts.includes(p.id) ? `■${p.name}` : `□${p.name}`)).join('　')}</p></div>`;
    renderCmds([{ label: '閉じる', primary: true, run: () => openPanel(null) }]);
  };

  const renderRecord = (): void => {
    const s = state;
    const decoded = s.decoded.map((id) => byId(c.enemies, id));
    typeText(s.log.slice(-12).join('\n') || '記録はまだない。', []);
    infoEl.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'panel';
    box.innerHTML = `<h3>エコーズ（解読済み ${decoded.length}種）</h3>${
      decoded.length
        ? decoded.map((e) => `<p><b>${e.name}</b>「${e.echo.lines[0] ?? ''}」<br>${e.echo.revealText}<br><span class="dim">${e.echo.lifeRecord}</span></p>`).join('')
        : '<p class="dim">戦闘中の「観察する」や探索で、残響を解読できる。</p>'
    }
      <h3>街の崩壊</h3><p>${s.worldChanges.map((id) => byId(c.worldChanges, id).name).join('・') || 'まだ起きていない'}</p>`;
    infoEl.appendChild(box);
    renderCmds([{ label: '閉じる', primary: true, run: () => openPanel(null) }]);
  };

  const renderTabs = (): void => {
    tabsEl.innerHTML = '';
    const ingame = !['prologue', 'result'].includes(state.phase);
    const tabs: { id: Panel; label: string; show: boolean }[] = [
      { id: 'status', label: 'ステータス', show: ingame },

      { id: 'quest', label: '依頼', show: ingame },
      { id: 'record', label: '記録', show: ingame },
    ];
    for (const t of tabs) {
      if (!t.show) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `tab${panel === t.id ? ' active' : ''}`;
      b.textContent = t.label;
      b.addEventListener('click', () => {
        sfx.move();
        openPanel(t.id);
      });
      tabsEl.appendChild(b);
    }
    const menu = document.createElement('button');
    menu.type = 'button';
    menu.className = 'tab';
    menu.textContent = 'タイトル';
    menu.addEventListener('click', () => {
      if (state.phase === 'result' || window.confirm('タイトルに戻りますか？（進行は自動で保存されています）')) onExit();
    });
    tabsEl.appendChild(menu);
  };

  // ---------------------------------------------------------------- 全体
  const render = (): void => {
    if ((panel === 'craft' || panel === 'storage') && state.phase !== 'hub') panel = null;
    renderHeader();
    labelEl.textContent = state.phase === 'prologue' ? '' : state.phase === 'combat' ? `戦闘：${sceneName()}` : sceneName();
    cmdWin.classList.toggle('shaken', state.player.mind <= 5 && settings.fx !== 'off');
    if (panel === 'status') {
      typeText(byId(c.characters, state.player.characterId).profile, []);
      renderStatus();
    } else if (panel === 'storage') renderStorage();
    else if (panel === 'craft') renderCraft();
    else if (panel === 'quest') renderQuest();
    else if (panel === 'record') renderRecord();
    else {
      switch (state.phase) {
        case 'prologue':
          renderPrologue();
          break;
        case 'notice':
          renderNotice();
          break;
        case 'hub':
          if (state.player.pendingLevelUps > 0) renderLevelUp();
          else renderHub();
          break;
        case 'area':
          if (state.player.pendingLevelUps > 0) renderLevelUp();
          else renderArea();
          break;
        case 'event':
          renderEvent();
          break;
        case 'combat':
          renderCombat();
          break;
        case 'result':
          renderResult();
          break;
      }
    }
    if (toast) {
      const t = document.createElement('div');
      t.className = 'toast';
      t.textContent = toast;
      infoEl.prepend(t);
    }
    renderTabs();
    drawFrame();
  };

  const focusFirst = (): void => {
    const first = cmdsEl.querySelector<HTMLButtonElement>('button.cmd:not(:disabled)');
    first?.focus({ preventScroll: true });
  };

  // ---------------------------------------------------------------- キーボード
  const onKey = (e: KeyboardEvent): void => {
    const buttons = Array.from(cmdsEl.querySelectorAll<HTMLButtonElement>('button.cmd:not(:disabled)'));
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const move = (d: number): void => {
      e.preventDefault();
      const next = buttons[(idx + d + buttons.length) % buttons.length] ?? buttons[0];
      next?.focus();
      sfx.move();
    };
    switch (e.key) {
      case 'ArrowDown':
      case 's':
      case 'S':
        move(1);
        break;
      case 'ArrowUp':
      case 'w':
      case 'W':
        move(-1);
        break;
      case 'ArrowRight':
        if (cmdsEl.classList.contains('grid')) move(1);
        break;
      case 'ArrowLeft':
        if (cmdsEl.classList.contains('grid')) move(-1);
        break;
      case 'z':
      case 'Z':
        e.preventDefault();
        if (skipTyping()) break;
        (idx >= 0 ? buttons[idx] : buttons[0])?.click();
        break;
      case 'x':
      case 'X':
      case 'Escape':
        if (skipTyping()) break;
        if (answering !== null) {
          answering = null;
          render();
        } else if (picked) {
          picked = null;
          render();
        } else if (panel) openPanel(null);
        else if (state.phase === 'combat' && queue.length) {
          queue.pop();
          render();
        }
        break;
      case 'Enter':
      case ' ':
        if (!(document.activeElement instanceof HTMLButtonElement)) {
          e.preventDefault();
          if (!skipTyping()) buttons[0]?.click();
        }
        break;
    }
  };
  window.addEventListener('keydown', onKey, { signal });

  render();
  focusFirst();
}

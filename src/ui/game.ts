/**
 * ゲーム本編の画面。状態（RunState）を読んで描き、入力をコマンドとしてエンジンに渡すだけ。
 * 体力などの数値をUIが直接書き換えることはない（GDD 15.3）。
 * 見た目は「紙とインクのカード」＋差し色1色（GDD 4.1）。
 */
import { ACTION_DEFS, actionAp, apMax, canReserve, combatTurns, eatable, EDGE_LABEL, enemyLine, intentLabel, OPENING_LABEL, talkReady, UNARMED, weaponRange, weaponWeightText, biteCount, bossGuarded } from '../core/combat';
import { buyCheck, goodsName, isWanted, shopPrice, shopStock, shopWanted, takeInValue, tradeable } from '../core/shop';
import { ASK_REFUSE_FEAR, askPercent, companionDef, presentCompanions } from '../core/companions';
import { letterOf, meOf, type Side, splitLog, titleOf, whoOf } from '../core/narrate';
import { byId, CONTENT } from '../core/content';
import {
  availableQuestStages,
  blockedEdges,
  broadcastText,
  canCraft,
  craftCost,
  craftMinutes,
  currentMainStage,
  currentSideStages,
  currentSubStage,
  escapeRoutes,
  knownFragments,
  QUEST_SCENE_MINUTES,
  REST_MINUTES,
  step,
  STORAGE_SLOTS,
  traitOffer,
  travelCost,
  upgradeSlots,
  vehicleDef,
  visibleChoices,
  type QuestStageRef,
} from '../core/engine';
import { openLeads } from '../core/leads';
import { mealEffectText, mealText, swapText } from './meal';
import {
  activeMeal,
  areaRisk,
  checkMod,
  clockText,
  cureText,
  dayOf,
  despairStage,
  echoText,
  effectiveStat,
  infectionCheckMod,
  infectionStage,
  nightPenalty,
  hasTrait,
  hourOf,
  individualKnown,
  maxHp,
  nextLevelXp,
  periodOf,
  neededForQuest,
  shaken,
  SHAKEN_AT,
} from '../core/rules';
import {
  type CombatAction,
  type CombatActionId,
  type CombatState,
  type Command,
  type EnemyState,
  type InvEntry,
  type ItemDef,
  type LocationDef,
  type QuestState,
  type ResultView,
  type RunState,
  type Stat,
  STATS,
  type PageDef,
  type PrologueScene,
} from '../core/types';
import { type ClueNote, clueNotes } from '../core/mystery';
import { areaText, arrivalIllust, arrivalOf, epilogueOf, type EndingPage, type PageView, endingPages, levelCard, nodeIllust, nodeText, pageView, prologueScenes, shownPages } from '../core/story';
import { kanaHtml, profileHtml, quoteHtml } from './profile';
import { endingTitleOf, lastPlace, type RecordRow, recordMain, recordMore, routeOf } from './result';
import { isNote, logParts, resultExtra, resultMain, type ResultRow, resultText, voiceParts, voiceShakes } from './combatLog';
import { INK, inkify } from './art/ink';
import { artReady, bustReady, bustUrl, closeFaceUrl, enemySprite, faceUrl, fallenSprite, hasScene, itemIconUrl, materialIconUrl, sceneImage } from './art/images';
import { type ArtOpts, ART_W, drawArtRain, sceneArt } from './art/sceneArt';
import { drawShade } from './art/shade';
import { drawScene, H as SCENE_H, W as SCENE_W } from './art/scenes';
import { BLOOD_H, BLOOD_W, drawBlood } from './art/blood';
import { drawSpriteBig, SPRITE_H, SPRITE_W } from './art/sprites';
import { setRain } from './audio/ambience';
import { chooseMusic, chooseRain, isRainy } from './audio/choose';
import { type Cue, soundCues } from './audio/cues';
import { easyFinds, whereToFind } from '../core/finds';
import { applyMusic } from './audio/music';
import { type ActScreen, actScreen, type Room, ROOM_ART, ROOMS, roomText } from './rooms';
import { areaTiles, choiceTiles, homeButton, isModRecipe, levelTiles, ROOM_TABS, roomMark, roomTiles, shopTiles, STAT_NAME, type Tile } from './tiles';
import { hudHintDone, markHudHint } from './hints';
import { type CmdIcon, iconSvg } from './art/cmdIcons';
import { openDice } from './dice';
import { fxClasses, jumpLevel, jumpSeen, markJump } from './pages';
import { markPrologue, prologueRead } from './prologue';
import { areaMarks, foundTitle, noteLine, pathCommand, PLAN_NAME, planCount, planRows, type PlanRow } from './plan';
import { holdOthers, releaseAll } from './overlay';
import { settings } from './settings';
import { clearRun, exportRun, saveRun } from './store';
import { playCues, playSound, sfx, stopCues } from './audio/sound';

const c = CONTENT;

/** 変化の一覧の色分け：悪い変化は差し色 */
function changeTone(text: string): string {
  if (/^(絶望値|気配) \+/.test(text)) return 'bad';
  if (/感染した|噛まれた|恐怖 \+|信頼 −/.test(text)) return 'bad';
  if (/^仲間：|真相の断片|信頼 \+|恐怖 −|感染を防いだ|進行が止まった/.test(text)) return 'good';
  if (/^絶望値 −/.test(text)) return 'good';
  if (/−|がない|失|果たせなく|状態「|疲労|置いていった|入りきらなかった|これ以上/.test(text)) return 'bad';
  if (/\+|治った|達成|果たした|解読|手に入れた|見つけた|おさまった/.test(text)) return 'good';
  return '';
}

/** 上の欄の「タイトルに戻る」：開いたドアから外へ出る矢印（16×14のドット絵、本作オリジナル） */
const EXIT_ICON =
  '<svg class="exit-icon" viewBox="0 1 16 14" shape-rendering="crispEdges" aria-hidden="true"><path fill-rule="evenodd" d="M1 1h5v14H1zM4 7v2h1V7zM6 1h4v4H9V2H6zM9 11h1v3H6v-1h3zM7 7h4V5h1v1h1v1h1v2h-1v1h-1v1h-1V9H7z"/></svg>';
const esc = (t: string): string => t.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch] ?? ch);

/** アイテムの説明。武器には重さとAPを添える（P4） */
function itemDesc(def: ItemDef): string {
  return def.weapon ? `${def.description}［${weaponWeightText(def.weapon)}］` : def.description;
}

/** 装備・物置の画面で選んだもの：持ち物・装備中・素材・物置・空いた装備の欄 */
type PickKind = 'inv' | 'eq' | 'mat' | 'store' | 'slot';
type EquipSlot = 'weapon' | 'armor' | 'accessory';
const SLOT_NAME: Record<EquipSlot, string> = { weapon: '武器', armor: '防具', accessory: '装身具' };
const SLOTS: EquipSlot[] = ['weapon', 'armor', 'accessory'];
/** 持ち物の枠の数 */
const INV_SLOTS = 8;

type Panel = null | 'map' | 'equip' | 'person' | 'record' | 'craft' | 'kitchen' | 'modify' | 'storage' | 'mates' | 'quest' | 'escape' | 'clues' | 'trade';

interface Cmd {
  label: string;
  sub?: string;
  disabled?: boolean;
  primary?: boolean;
  /** 戦闘：消費APをボタンの右上に出す */
  ap?: number;
  /** グリッドで1行ぜんぶを使う */
  wide?: boolean;
  /** 開く・閉じるボタン（開いているか） */
  toggle?: boolean;
  /** 一覧の行（作業台・料理・物置）：左の絵、右はしの短い文字、下の行（素材・足りない物。HTML） */
  img?: string;
  tag?: string;
  lines?: string[];
  /** この行の前に出す見出し */
  head?: string;
  /** 描き直したあとも同じボタンを選ぶための目印。なければボタンの文字を使う */
  key?: string;
  run: () => void;
}

const ACTION_KIND: Record<CombatActionId, string> = {
  attack: '近接攻撃',
  strong: '高威力',
  push: '崩す',
  guard: '防御',
  decoy: '囮',
  aim: '狙いをつける',
  heal: '治療',
  eat: '食事',
  shake: '拘束を解く',
  observe: '解読',
  answer: '残響',
  flee: '逃走',
  ask: '仲間',
  talk: '説得',
  throw: '全体',
};

export function mountGame(
  root: HTMLElement,
  initial: RunState,
  onExit: () => void,
  signal: AbortSignal,
  /** 周回の記録にまとめる。新しく解放されたキャラのidを返す */
  onProgress: (run: RunState) => string[] = () => [],
): void {
  let state = initial;
  /** このランのあいだに解放されたキャラ（結果画面で知らせる） */
  const unlockedNow: string[] = onProgress(initial);
  let panel: Panel = null;
  /** 導入：読んでいる場面と、選んだ続き。scenes が null なら、読み方をまだ選んでいない（前に読んだキャラ） */
  const pro: { scenes: PrologueScene[] | null; at: number; pick: number | null } = { scenes: null, at: 0, pick: null };
  if (initial.phase === 'prologue' && !prologueRead(initial.player.characterId)) pro.scenes = prologueScenes(initial, c);
  /** 場面のページ（画面だけの状態。開き直すと、その場面の1枚目から） */
  let pageKey: string | null = null;
  let pageAt = 0;
  /** 絵・音楽・血しぶき（ページのない場面では null） */
  let page: PageView | null = null;
  /** 効果音と演出を出し終えたページ（描き直してもくり返さない） */
  let pagePlayed = -1;
  /** 驚かせるページの前に、画面を暗くして待っているあいだのタイマー */
  let jumpWait: number | undefined;
  /** レベルアップの演出：「次へ」を押して選ぶ画面に進んだレベルと、もう光らせたレベル */
  let levelRead = 0;
  let levelFlashed = 0;
  /** 後日談のあとの知らせで鳴らす音 */
  const END_CUES: ReadonlySet<Cue> = new Set<Cue>(['questDone', 'itemGet', 'found']);
  let heldCues: Cue[] = [];
  signal.addEventListener('abort', stopCues);
  let queue: CombatAction[] = [];
  let target: number | null = null;
  /** 戦闘：残響の詳しい欄を開いているか */
  let echoOpen = false;
  let toast = '';
  /** 残響に応える：入力中の応え方（null なら入力していない） */
  let answering: number[] | null = null;
  /** 装備画面でタップしたアイテム */
  let picked: { kind: PickKind; key: string | number } | null = null;
  /** 装備画面で、直前の操作（使う・装備するなど）の結果。画面の下の欄に出す */
  let equipNote: ResultView | null = null;
  /** 都市マップで選んでいる地点 */
  let mapSel: string | null = null;
  /** 戦闘の「ほかの行動」を開いているか（画面だけの状態。戦闘が終わると閉じる） */
  let combatMore = false;
  /** 都市マップの「脱出計画」を開いているか */
  let planOpen = false;
  /** 人物画面：本人と仲間のどちらを見ているか、開いている折りたたみ */
  let personTab: 'self' | 'mates' = 'self';
  /** 質店の取引：もらう・渡すのどちらを見ているか */
  let tradeTab: 'buy' | 'sell' = 'sell';
  const personOpen = new Set<string>();
  /** 上の欄を、顔・能力値まで開いているか（ふだんは2行に縮める） */
  let hudOpen = false;
  /** 拠点で見ている部屋（画面だけの状態。拠点を出ると居間に戻る） */
  let room: Room = 'living';
  /** 拠点のコマンドの結果を出している専用の画面（休む・料理・ニュース・仲間と話すなど） */
  let actView: ActScreen | null = null;
  /** 専用の画面を開いたボタンの名前（戻ったときに、同じボタンを選んでおく） */
  let actFrom: string | null = null;
  /** 作業台・車の改造・物置の画面で、直前の操作の結果 */
  let panelNote: ResultView | null = null;
  /** 専用の画面でもう見せた結果。部屋に戻ったとき、同じ文をくり返さない */
  let seenResult = '';
  const resultKey = (r: ResultView | null): string => (r ? JSON.stringify([r.text, r.changes]) : '');

  // 画面の種類（data-view）：explore＝探索・拠点・各パネル、combat＝戦闘専用、map＝都市マップ専用。
  // 並び順は戦闘の表示順（ターン→自分→敵→騒音・状態→結果→予約→コマンド→実行）に合わせ、
  // 画面の種類ごとに要らない欄をCSSで隠す。
  root.innerHTML = `
    <main class="screen game-screen" data-view="explore">
      <section class="card hud" aria-label="主人公の状態">
        <div class="hud-top"><span class="brand">ROADKILL</span><span class="hud-clock"></span><span class="hud-noise"></span><button type="button" class="menu-btn" aria-label="タイトルに戻る" title="タイトルに戻る">${EXIT_ICON}</button></div>
        <div class="hud-body">
          <img class="portrait" alt="" width="96" height="96">
          <div class="hud-bars"></div>
          <dl class="hud-stats" aria-label="能力値"></dl>
        </div>
        <div class="hud-foot"><span class="hud-alerts"></span><span class="hud-meta"></span></div>
        <button type="button" class="hud-more" hidden></button>
      </section>
      <section class="card cb-head" aria-label="戦闘の状況"></section>
      <section class="card map-head" aria-label="都市マップ"></section>
      <section class="eq-head" aria-label="装備"></section>
      <section class="card scene-card">
        <div class="scene-head"><span class="scene-label"></span><button type="button" class="quest-mark" hidden></button><span class="scene-right"></span></div>
        <div class="scene-frame"><canvas class="scene" aria-hidden="true"></canvas><canvas class="blood" aria-hidden="true" hidden></canvas><img class="act-mate" alt="" hidden></div>
      </section>
      <div class="room-tabs" role="group" aria-label="部屋を移る"></div>
      <section class="cb-enemies" aria-label="敵"></section>
      <section class="cb-status" aria-label="騒音と状態"></section>
      <section class="cb-mid" aria-label="行動予約と戦闘ログ">
        <div class="cb-queue"></div>
        <div class="card cb-log">
          <div class="cbl-head"><span class="cbl-title">戦闘ログ</span><button type="button" class="cbl-zoom" aria-label="戦闘ログを大きく開く">拡大</button></div>
          <div class="cbl-body" role="log" aria-live="polite" aria-label="戦闘ログ" tabindex="0"></div>
        </div>
      </section>
      <section class="card text-window" aria-live="polite">
        <div class="text-body">
          <h2 class="msg-head"></h2>
          <div class="thinker" hidden><img alt="" width="36" height="36"><span></span></div>
          <p class="message"></p>
          <ul class="changes"></ul>
          <div class="text-pad" aria-hidden="true"></div>
        </div>
        <button type="button" class="text-next" hidden></button>
      </section>
      <section class="cmd-window">
        <div class="cmd-info"></div>
        <div class="cmds" role="menu"></div>
        <div class="cmd-foot"></div>
      </section>
      <nav class="tabbar"></nav>
      <section class="cb-logfull" role="dialog" aria-modal="true" aria-label="戦闘ログ" hidden>
        <div class="clf-head"><span>戦闘ログ</span><button type="button" class="clf-close">閉じる ×</button></div>
        <div class="clf-body" tabindex="0"></div>
      </section>
      <section class="cb-tell card" role="dialog" aria-modal="true" aria-label="このターンの出来事" hidden>
        <div class="cbt-body" tabindex="-1"></div>
        <button type="button" class="cbt-next">次へ ▶</button>
      </section>
    </main>
  `;
  const q = <T extends Element>(sel: string): T => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error(`要素がありません: ${sel}`);
    return el;
  };
  const screenEl = q<HTMLElement>('.game-screen');
  const clockEl = q<HTMLElement>('.hud-clock');
  const barsEl = q<HTMLElement>('.hud-bars');
  const statsEl = q<HTMLElement>('.hud-stats');
  const metaEl = q<HTMLElement>('.hud-meta');
  const alertsEl = q<HTMLElement>('.hud-alerts');
  const cbHeadEl = q<HTMLElement>('.cb-head');
  const mapHeadEl = q<HTMLElement>('.map-head');
  const eqHeadEl = q<HTMLElement>('.eq-head');
  const cbEnemiesEl = q<HTMLElement>('.cb-enemies');
  const cbStatusEl = q<HTMLElement>('.cb-status');
  const cbQueueEl = q<HTMLElement>('.cb-queue');
  const logEl = q<HTMLElement>('.cbl-body');
  const logFullEl = q<HTMLElement>('.cb-logfull');
  const logFullBody = q<HTMLElement>('.clf-body');
  const portrait = q<HTMLImageElement>('img.portrait');
  const hudEl = q<HTMLElement>('.hud');
  const moreBtn = q<HTMLButtonElement>('.hud-more');
  const hudNoiseEl = q<HTMLElement>('.hud-noise');
  const roomTabsEl = q<HTMLElement>('.room-tabs');
  const textBody = q<HTMLElement>('.text-body');
  const textPad = q<HTMLElement>('.text-pad');
  const textNext = q<HTMLButtonElement>('.text-next');
  const frameEl = q<HTMLDivElement>('.scene-frame');
  const canvas = q<HTMLCanvasElement>('canvas.scene');
  const bloodEl = q<HTMLCanvasElement>('canvas.blood');
  bloodEl.width = BLOOD_W;
  bloodEl.height = BLOOD_H;
  const mateEl = q<HTMLImageElement>('img.act-mate');
  const labelEl = q<HTMLElement>('.scene-label');
  const rightEl = q<HTMLElement>('.scene-right');
  const questMarkEl = q<HTMLButtonElement>('button.quest-mark');
  const textWin = q<HTMLElement>('.text-window');
  const headEl = q<HTMLElement>('.msg-head');
  const thinkerEl = q<HTMLElement>('.thinker');
  const msgEl = q<HTMLParagraphElement>('.message');
  const changesEl = q<HTMLUListElement>('.changes');
  const cmdWin = q<HTMLElement>('.cmd-window');
  const infoEl = q<HTMLDivElement>('.cmd-info');
  const cmdsEl = q<HTMLDivElement>('.cmds');
  const footEl = q<HTMLDivElement>('.cmd-foot');
  const tabsEl = q<HTMLElement>('.tabbar');

  q<HTMLButtonElement>('.menu-btn').addEventListener('click', () => {
    if (state.phase === 'result' || window.confirm('タイトルに戻りますか？（進行は自動で保存されています）')) onExit();
  });

  /** 上の欄のくわしい中身（顔・能力値・レベル・部品・同行）を、開く・たたむ */
  const toggleHud = (): void => {
    hudOpen = !hudOpen;
    markHudHint();
    sfx.move();
    render();
  };
  // 欄のどこを押しても開く（中のほかのボタンは、そのボタンの働きのまま）
  hudEl.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest('button') : null;
    if (moreBtn.hidden || (b && b !== moreBtn)) return;
    toggleHud();
  });

  // 用意された場面の絵（512×288）は2倍、コードで描いた場面（256×144）は網点にして4倍で、ぼかさずに写す
  const SCALE = 4;
  const small = document.createElement('canvas');
  small.width = SCENE_W;
  small.height = SCENE_H;
  const g = small.getContext('2d', { willReadFrequently: true });
  canvas.width = SCENE_W * SCALE;
  canvas.height = SCENE_H * SCALE;
  const big = canvas.getContext('2d');
  if (!g || !big) throw new Error('Canvas 2D が使えません');
  big.imageSmoothingEnabled = false;
  // 用意された絵（顔・敵）が読めたら描き直す
  void artReady.then(() => {
    if (!signal.aborted) render();
  });

  // ---------------------------------------------------------------- 文字送り
  let typingTimer: number | undefined;
  let shownText = '';
  let fullText = '';
  /** 拠点とエリアのタイルの画面か。本文は、欄の中だけをページ送りする */
  const tiled = (): boolean => screenEl.classList.contains('tiled');
  /** 本文の1ページの高さ（行の途中で切れないように、行の高さの倍数にする） */
  const pageStep = (): number => {
    const lh = parseFloat(getComputedStyle(msgEl).lineHeight) || 28;
    return Math.max(1, Math.floor((textBody.clientHeight + 1) / lh)) * lh;
  };
  const markOverflow = (): void => {
    textWin.classList.toggle('more', !tiled() && textWin.scrollHeight > textWin.clientHeight + 4 && textWin.scrollTop + textWin.clientHeight < textWin.scrollHeight - 4);
    if (!tiled()) {
      textNext.hidden = true;
      textBody.style.maxHeight = '';
      textPad.style.height = '';
      return;
    }
    // 「続き」の行を出すと本文の欄が1行ぶん低くなるので、要るかどうかを先に測ってから、もう一度数える
    const top = textBody.scrollTop;
    const count = (): number => Math.max(1, Math.ceil((textPad.offsetTop - textBody.offsetTop - 2) / pageStep()));
    textNext.hidden = true;
    textPad.style.height = '0';
    textBody.style.maxHeight = '';
    if (count() < 2) return;
    textNext.hidden = false;
    const step = pageStep();
    const pages = count();
    // 行の途中で切れた字が見えないように、欄の高さを行の倍数にそろえる
    textBody.style.maxHeight = `${step}px`;
    // 最後のページも、行の頭から始められるだけの余白を足す
    textPad.style.height = `${Math.max(0, (pages - 1) * step + textBody.clientHeight - (textPad.offsetTop - textBody.offsetTop))}px`;
    textBody.scrollTop = top;
    const at = Math.min(pages, Math.round(textBody.scrollTop / step) + 1);
    textNext.textContent = at < pages ? `続き ▼ ${at}/${pages}` : `はじめへ ▲ ${at}/${pages}`;
  };
  /** 本文の次のページへ。最後まで来たら、loop の時だけ、はじめのページへもどる */
  const pageText = (loop = true): boolean => {
    if (textNext.hidden) return false;
    const step = pageStep();
    const last = textBody.scrollTop + textBody.clientHeight >= textBody.scrollHeight - 4;
    if (last && !loop) return false;
    textBody.scrollTop = last ? 0 : (Math.round(textBody.scrollTop / step) + 1) * step;
    sfx.move();
    markOverflow();
    return true;
  };
  /** 「次へ」を押した時：出しかけの文や、まだ見せていない続きがあれば、先にそれを見せる（読まないまま進まない） */
  const readOn = (): boolean => skipTyping() || pageText(false);
  textWin.addEventListener('scroll', markOverflow);
  window.addEventListener('resize', markOverflow, { signal });
  void document.fonts?.ready.then(markOverflow);
  /** thought＝主人公が心の中で思ったこと。文の上に、小さな顔と名前の札を出す */
  const typeText = (head: string, text: string, changes: string[], thought = false): void => {
    headEl.textContent = head;
    headEl.hidden = !head;
    if (thought) {
      const who = state.player.characterId;
      (thinkerEl.firstElementChild as HTMLImageElement).src = closeFaceUrl(who);
      (thinkerEl.lastElementChild as HTMLElement).textContent = byId(c.characters, who).name;
    }
    thinkerEl.hidden = !thought;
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
    textBody.scrollTop = 0;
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
      if (i >= fullText.length) {
        window.clearInterval(typingTimer);
        typingTimer = undefined;
        changesEl.hidden = false;
      }
      markOverflow();
    }, 28);
  };
  const skipTyping = (): boolean => {
    if (typingTimer === undefined) return false;
    window.clearInterval(typingTimer);
    typingTimer = undefined;
    msgEl.textContent = fullText;
    changesEl.hidden = false;
    markOverflow();
    return true;
  };
  // 押すと、文字送りを終わらせる。出し終わっていれば、次のページへ（「続き」のボタンも同じ）
  textWin.addEventListener('click', () => {
    if (!skipTyping()) pageText();
  });

  // ---------------------------------------------------------------- 敵の欄の台詞（一文字ずつ・激昂の差し色・叫びの短い揺れ）
  // 出しているあいだも操作は止めない。欄を作り直しても、続きから出す
  let voiceKey = '';
  let voiceAt = 0;
  let voiceTimer: number | undefined;
  let voiceShakeEnd = 0;
  let voicePaint = (): void => undefined;
  const voiceSeen = new Set<string>();
  const stopVoice = (): void => {
    window.clearInterval(voiceTimer);
    voiceTimer = undefined;
  };
  const skipVoice = (): void => {
    if (voiceTimer === undefined) return;
    stopVoice();
    voiceAt = Infinity;
    voicePaint();
  };
  const showVoice = (el: HTMLElement, key: string, text: string, enraged: boolean): void => {
    const line = `「${text}」`;
    const parts = voiceParts(line.slice(0, -1), enraged);
    const last = parts[parts.length - 1];
    if (last) last.text += '」';
    // まだ出していない文字も場所だけ取っておく（枠の高さと行の分かれ方が動かないように）
    voicePaint = () => {
      let left = voiceAt;
      const html = parts.map((p) => {
        const on = p.text.slice(0, Math.max(0, left));
        const off = p.text.slice(on.length);
        left -= p.text.length;
        // 「……」のあとで行を変える。ただし、閉じかっこだけが次の行に落ちないようにする
        const wrap = (t: string, rest = ''): string => esc(t).replace(/……/g, (m, at: number, all: string) => ((all.slice(at + 2) + rest).startsWith('」') ? m : `${m}<wbr>`));
        return `<span class="${p.hot ? 'hot' : ''}">${wrap(on, off)}${off ? `<span class="yet">${wrap(off)}</span>` : ''}</span>`;
      });
      el.innerHTML = `<span class="visually-hidden">${esc(line)}</span><span aria-hidden="true">${html.join('')}</span>`;
    };
    if (key !== voiceKey) {
      stopVoice();
      voiceKey = key;
      const fresh = !voiceSeen.has(key);
      voiceSeen.add(key);
      const type = fresh && !settings.fastText && settings.fx !== 'off';
      voiceAt = type ? 1 : Infinity;
      voiceShakeEnd = fresh && settings.fx !== 'off' && settings.shake && voiceShakes(text, enraged) ? performance.now() + 250 : 0;
      if (type) {
        voiceTimer = window.setInterval(
          () => {
            voiceAt++;
            voicePaint();
            if (voiceAt >= line.length) stopVoice();
          },
          enraged ? 22 : 45,
        );
      }
    }
    // 揺れているあいだに欄を作り直しても、揺れを付けなおす
    if (performance.now() < voiceShakeEnd) el.classList.add(settings.fx === 'weak' ? 'voice-shake-weak' : 'voice-shake');
    voicePaint();
  };
  cbEnemiesEl.addEventListener('click', skipVoice);
  signal.addEventListener('abort', stopVoice);

  // ---------------------------------------------------------------- 演出
  const playFx = (fx: string): void => {
    const cls = fxClasses(fx, settings);
    if (!cls.length) return;
    frameEl.classList.remove(...cls);
    void frameEl.offsetWidth;
    frameEl.classList.add(...cls);
    window.setTimeout(() => frameEl.classList.remove(...cls), 600);
  };

  // ---------------------------------------------------------------- 保存（GDD 16.3）
  /** 保存に失敗したら、次の操作を止めて、再試行か書き出しを出す */
  let saveFailed = false;
  const persist = (snapshot: RunState = state): void => {
    if (snapshot.phase === 'result') {
      void clearRun();
      return;
    }
    void saveRun(snapshot).then((ok) => {
      if (signal.aborted || (snapshot !== state && snapshot !== rolled)) return;
      if (ok === saveFailed) {
        saveFailed = !ok;
        // サイコロを振っているあいだは、振り終わってから知らせる
        if (snapshot === state) render();
      }
    });
  };
  const renderSaveFailed = (): void => {
    typeText('保存に失敗しました', 'ブラウザの容量や設定のため、進行を保存できませんでした。\nもう一度保存するか、ファイルに書き出してから続けてください。', []);
    renderCmds([
      { label: 'もう一度保存する', primary: true, run: () => persist() },
      { label: 'ファイルに書き出す', run: () => exportRun(state) },
      { label: '保存せずに続ける', sub: 'ページを閉じると、ここまでの進行が消えることがあります', run: () => ((saveFailed = false), render()) },
    ]);
  };

  // ---------------------------------------------------------------- エンジン呼び出し
  /** サイコロを振っているあいだの、振ったあとの状態。止まって「次へ」を押すまで、画面は振る前のまま */
  let rolled: RunState | null = null;
  const act = (cmd: Command): void => {
    if (saveFailed || rolled) return;
    const from = buttonKey(document.activeElement instanceof HTMLButtonElement ? document.activeElement : undefined);
    let next: RunState;
    try {
      next = step(state, cmd, c);
    } catch (e) {
      sfx.cancel();
      toast = (e as Error).message;
      render();
      return;
    }
    toast = '';
    if (!next.lastRoll || !settings.dice) {
      persist(next);
      commit(cmd, next, from);
      return;
    }
    // 出目はもう決まっているので、先に保存する（閉じて開き直しても、振り直しにはならない）
    rolled = next;
    const over = next.phase === 'result';
    if (!over) persist(next);
    const ae = state.event;
    const title = cmd.type === 'choose' && ae ? (visibleChoices(state, c).find((x) => x.id === cmd.choiceId)?.label ?? '') : `${vehicleDef(state, c).name}を直す`;
    openDice(screenEl, { roll: next.lastRoll, title, statName: STAT_NAME[next.lastRoll.stat] }, signal, () => {
      rolled = null;
      if (over) persist(next);
      commit(cmd, next, from);
    });
  };
  /** 操作のあとの状態に進めて、音と画面を出す */
  const commit = (cmd: Command, next: RunState, from: string | null): void => {
    const before = state;
    state = next;
    for (const id of onProgress(state)) if (!unlockedNow.includes(id)) unlockedNow.push(id);
    if (state.player.hp < before.player.hp) {
      playFx('shake');
    } else if (state.event?.result?.fx && state.event.result !== before.event?.result) {
      const fx = state.event.result.fx;
      playFx(fx === 'sfx' ? 'flash' : fx);
    }
    const cues = soundCues(before, state, cmd, c);
    // クエストの後日談は静かに読ませて、達成の音は、そのあとの知らせで鳴らす
    const hold = epilogueOf(state, c) !== null;
    if (hold) heldCues.push(...cues.filter((x) => END_CUES.has(x)));
    playCues(hold ? cues.filter((x) => !END_CUES.has(x)) : cues);
    if (state.phase !== 'combat') {
      queue = [];
      target = null;
      answering = null;
    }
    picked = null;
    // 装備画面での操作の結果（「包帯を使った・体力 +4」など）は、画面の下の欄に出す
    equipNote = panel === 'equip' && state.lastResult && state.lastResult !== before.lastResult ? state.lastResult : null;
    actView = actScreen(cmd, state, c);
    if (actView) {
      actFrom = from;
      panel = null;
      seenResult = resultKey(state.lastResult);
    }
    panelNote = null;
    if (panel === 'craft' || panel === 'kitchen' || panel === 'modify' || panel === 'storage' || panel === 'trade') {
      panelNote = state.lastResult;
      seenResult = resultKey(state.lastResult);
    }
    if (state.locationId !== before.locationId || (state.phase !== 'hub' && state.phase !== 'notice' && !actView)) room = 'living';
    // 移動したら地図を閉じる
    if (panel === 'map' && state.locationId !== before.locationId) panel = null;
    if (panel === 'escape' && state.phase !== 'hub') panel = null;
    if (panel === 'quest' && (!canManage() || state.locationId !== before.locationId)) panel = null;
    render();
    if (!cmdWin.contains(document.activeElement)) focusFirst();
    // 1ターン進んだとき・戦闘が始まったときは、出来事を大きな欄で語る
    if (state.phase === 'combat' && state.combat && (cmd.type === 'combatExecute' || before.phase !== 'combat')) openTell(state.combat.roundLog, before.phase !== 'combat');
  };

  // ---------------------------------------------------------------- 上の欄（顔・体力・絶望・能力値）
  // accent＝市松模様（絶望値）、hot＝赤（絶望値が最後の段階まで上がったとき）
  const bar = (label: string, value: string, pct: number, accent = false, hot = false): string =>
    `<div class="bar-row"><span>${label}</span><span>${value}</span></div><div class="bar${accent ? ' accent' : ''}${hot ? ' hot' : ''}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>`;

  /** 「DAY 03 / 17:13 夕」 */
  const clockLabel = (clock: number): string =>
    `DAY ${String(dayOf(clock)).padStart(2, '0')} / ${String(hourOf(clock)).padStart(2, '0')}:${String(clock % 60).padStart(2, '0')} ${periodOf(clock)}`;

  /** 体力・精神・絶望（現在値／最大値）。通常のHUDと戦闘の上の欄で使う */
  /** 気配（騒音の残り）の出し方：目盛り。［数字で分かる］特性があれば数字 */
  const noiseText = (noise: number): string => {
    if (hasTrait(state, c, 'showNoiseNumber')) return `${noise}/10`;
    const n = Math.min(5, Math.ceil(noise / 2));
    return '■'.repeat(n) + '□'.repeat(5 - n);
  };
  const vitalBars = (): string => {
    const s = state;
    const p = s.player;
    const hpMax = maxHp(s, c);
    return (
      `<div class="vital">${bar('体力', `${p.hp}/${hpMax}`, (p.hp / hpMax) * 100)}</div>` +
      `<div class="vital">${bar('精神', `${p.mind}/${p.mindMax}`, (p.mind / p.mindMax) * 100)}</div>` +
      `<div class="vital${despairStage(s.despair) >= 3 ? ' hot' : ''}">${bar('絶望', `${s.despair}/100`, s.despair, true, despairStage(s.despair) >= 3)}</div>`
    );
  };

  /** 重要な状態（感染・疲労・動揺・負傷などの状態異常）。差し色と文字で強調し、タップで「人物」を開く */
  const alertChips = (): string => {
    const s = state;
    const p = s.player;
    const chips: string[] = [];
    if (p.infection !== null) {
      const stopped = p.suppressedUntil > s.clock;
      const stage = { none: '', latent: '潜伏', fever: '発熱', late: '末期' }[infectionStage(s)];
      chips.push(`<button type="button" class="chip alert cond" data-cond="infection">感染${p.infection}%・${stage}${stopped ? '（抑制中）' : ''}</button>`);
    }
    if (p.fatigue > 0) chips.push(`<button type="button" class="chip alert cond">疲労${p.fatigue}</button>`);
    if (shaken(s)) chips.push('<button type="button" class="chip alert cond">動揺</button>');
    for (const x of p.conditions) chips.push(`<button type="button" class="chip alert cond" data-cond="${x.id}">${esc(byId(c.conditions, x.id).name)}</button>`);
    // 効いている料理（良いことなので、反転させない）
    const meal = activeMeal(s, c);
    if (meal) chips.push(`<button type="button" class="chip cond meal">${mealText(meal)}</button>`);
    return chips.join('');
  };
  const bindAlerts = (el: HTMLElement): void => {
    el.querySelectorAll<HTMLButtonElement>('button.cond').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.move();
        panel = 'person';
        personTab = 'self';
        render();
        focusFirst();
      }),
    );
  };

  /** 上の欄を縮められる画面か（話を読む・選ぶ画面は全部。導入と結末は、もともと数字を隠している） */
  const canShrink = (): boolean => screenEl.dataset.view === 'explore' && state.phase !== 'prologue' && state.phase !== 'result' && !saveFailed;
  const renderHud = (): void => {
    const s = state;
    const p = s.player;
    clockEl.textContent = clockLabel(s.clock);
    const face = closeFaceUrl(p.characterId);
    if (portrait.getAttribute('src') !== face) portrait.src = face;
    barsEl.innerHTML = vitalBars();
    statsEl.innerHTML = STATS.map((st) => `<div><dt>${STAT_NAME[st]}</dt><dd>${effectiveStat(s, c, st)}</dd></div>`).join('');
    const noise = s.areaNoise[s.locationId] ?? 0;
    const meta: string[] = [
      `<span>Lv${p.level}${p.pendingLevelUps ? '↑' : ''}</span>`,
      `<span>XP ${p.xp}/${nextLevelXp(p.level)}</span>`,
      `<span class="meta-noise">気配 ${noiseText(noise)}</span>`,
      `<span>${planCount(s, c)}</span>`,
      `<span>${esc(byId(c.calamities, s.calamityId).name)}</span>`,
    ];
    const comps = presentCompanions(s);
    if (comps.length) meta.push(`<span>同行 ${comps.map((x) => esc(companionDef(c, x.id).name) + (x.status === 'bitten' ? '（傷）' : '')).join('・')}</span>`);
    metaEl.innerHTML = meta.join('');
    hudNoiseEl.textContent = `気配 ${noiseText(noise)}`;
    // 上の欄は2行に縮めておく。押すと、能力値まで開く
    const small = canShrink();
    screenEl.classList.toggle('compact', small && !hudOpen);
    moreBtn.hidden = !small;
    moreBtn.textContent = hudOpen ? '▲ とじる' : '▼ 詳細';
    moreBtn.setAttribute('aria-expanded', hudOpen ? 'true' : 'false');
    moreBtn.setAttribute('aria-label', `${byId(c.characters, p.characterId).name}のくわしい状態を${hudOpen ? 'とじる' : '開く'}`);
    // 一度も開いたことがない間は、少し目立たせる
    moreBtn.classList.toggle('fresh', !hudHintDone());
    alertsEl.innerHTML = alertChips();
    bindAlerts(alertsEl);
  };

  // ---------------------------------------------------------------- 場面の絵
  const sceneId = (): string => {
    const s = state;
    // 結末の絵がまだない間：脱出の道に出ていたら、拠点ではなくその道の絵
    const road = s.phase === 'result' ? routeOf(s, c) : null;
    if (road) return byId(c.events, road.eventId).sceneId;
    const here = byId(c.locations, s.locationId).sceneId;
    if (s.event) {
      const id = byId(c.events, s.event.eventId).sceneId;
      // 「*」はどこでも起きるイベント：今いる場所の絵を使う
      return id === '*' ? here : id;
    }
    if (s.shop.inside && s.phase === 'area') return 'pawnshop';
    return here;
  };
  /** 絵の上の黒い帯に出す名前。地名と、依頼・出来事・店の名前はここだけに出し、本文の欄ではくり返さない */
  const sceneName = (): string => {
    const s = state;
    // 倒れた結末の絵（病んだあとの景色など）は、最後の場所とは限らない。地名は記録の表だけに出す
    if (s.phase === 'result') return s.outcome?.kind === 'defeat' && endingIllust() ? '' : lastPlace(s, c);
    const loc = byId(c.locations, s.locationId).name.replace(/（.*）/, '');
    if (s.event) return `${loc} / ${byId(c.events, s.event.eventId).title}`;
    if (s.shop.inside && s.phase === 'area') return `${loc} / ${c.shop.shopName}`;
    // 後日談のあいだも、どの依頼の話かを帯に出す
    const ep = s.phase === 'notice' ? epilogueOf(s, c) : null;
    if (ep) return `${loc} / ${ep.title}`;
    if (s.phase === 'hub') return c.text.safehouse.rooms[artRoom()].name;
    return byId(c.locations, s.locationId).name;
  };
  /** 絵に使う時間帯。導入は、その場面の時間帯 */
  const shownPeriod = (): ReturnType<typeof periodOf> => {
    // 休んだ時の襲撃は、眠っている途中の出来事（時計は、もう6時間進んでいる）
    if (state.event && byId(c.events, state.event.eventId).raid?.when === 'rest') return periodOf((state.base.lastRaid ?? state.clock) - REST_MINUTES / 2);
    return (state.phase === 'prologue' ? pro.scenes?.[pro.at]?.period : undefined) ?? periodOf(state.clock);
  };
  /** 雨が降っているか。導入では、雨の前の話だけ降らせない */
  const rainNow = (): boolean => isRainy(state) && !(state.phase === 'prologue' && pro.scenes?.[pro.at]?.dry);
  /** 絵に出す部屋（専用の画面では、そのコマンドの部屋） */
  const artRoom = (): Room => actView?.room ?? room;
  /** いま描く絵。拠点では部屋か専用の画面の絵、プロローグと記録では灰見市の全景 */
  const artId = (): string => {
    if (screenEl.dataset.view === 'record') return 'city_panorama';
    if (state.phase === 'prologue') return page?.art && !page.art.startsWith('enemy:') ? page.art : 'city_panorama';
    const special = actView?.art ?? (panel === 'craft' ? 'act_workbench' : panel === 'kitchen' ? 'act_cook' : panel === 'modify' ? 'act_repair' : panel === 'storage' ? 'act_storage' : null);
    if (special && hasScene(special)) return special;
    if (page?.art && !page.art.startsWith('enemy:')) return page.art;
    const id = sceneId();
    return id === 'safehouse' && !state.event ? ROOM_ART[artRoom()] : id;
  };

  /** 戦闘の結果の絵：倒れた敵の絵。まだ用意されていなければ、いまの場所の絵を暗くして代わりにする */
  let afterKey = '';
  const drawAfterArt = (): boolean => {
    const s = state;
    const r = s.combat?.result;
    if (r?.end !== 'felled') return false;
    const spriteId = c.enemies.find((e) => e.id === r.enemyId)?.spriteId ?? '';
    const down = fallenSprite(spriteId);
    const id = sceneId();
    const blackout = s.worldChanges.some((x) => byId(c.worldChanges, x).effects.blackout);
    const art = down ? null : sceneArt(id, { period: periodOf(s.clock), blackout, fire: false, rainy: isRainy(s), blockade: false });
    const key = `${spriteId}|${down ? 'down' : art ? 'art' : 'code'}|${id}`;
    if (key === afterKey) return true;
    afterKey = key;
    if (down) {
      big.drawImage(down, 0, 0, canvas.width, canvas.height);
      return true;
    }
    if (art) big.drawImage(art.cv, 0, 0, canvas.width, canvas.height);
    else {
      drawScene(g, id, { period: periodOf(s.clock), blackout, rain: false, frame: 0 });
      inkify(g, SCENE_W, SCENE_H);
      big.drawImage(small, 0, 0, canvas.width, canvas.height);
    }
    // 4マスに1つだけ絵を残して、インクで塗りつぶす
    const px = canvas.width / ART_W;
    big.fillStyle = INK.ink;
    for (let y = 0; y < canvas.height / px; y++)
      for (let x = 0; x < ART_W; x++) if (y % 2 === 1 || x % 2 === 1) big.fillRect(x * px, y * px, px, px);
    return true;
  };

  /** 物語の挿絵のファイル名の頭（scene_ev_○○.png）。どの回でも同じ見せ方にする（雨の絵の月と太陽だけは隠す） */
  const ILLUST = 'ev_';
  const ILLUST_OPTS: ArtOpts = { period: '昼', blackout: false, fire: false, blockade: false, rainy: true };
  /** 顔の大写し：用意された敵の絵（256×384）の、上のほうだけを画面いっぱいに */
  const CLOSE_TOP = 6;
  const drawCloseUp = (spriteId: string): boolean => {
    const img = enemySprite(spriteId, true);
    if (!img) return false;
    big.fillStyle = INK.ink;
    big.fillRect(0, 0, canvas.width, canvas.height);
    big.drawImage(img, 0, CLOSE_TOP, SCENE_W, SCENE_H, 0, 0, canvas.width, canvas.height);
    return true;
  };

  /** レベルアップの挿絵（届くまでは、その場所の絵のまま） */
  const levelIllust = (): string | null => (levelShown() && hasScene(ILLUST + 'levelup') ? 'levelup' : null);

  let frame = 0;
  const drawFrame = (): void => {
    const s = state;
    // 戦闘の画面では場面の絵を隠し、敵の欄の絵だけを描く
    if (screenEl.dataset.view === 'combat') {
      drawEnemyArt();
      return;
    }
    if (screenEl.dataset.view === 'after' && drawAfterArt()) return;
    afterKey = '';
    if (jumpWait !== undefined) {
      big.fillStyle = INK.ink;
      big.fillRect(0, 0, canvas.width, canvas.height);
      return;
    }
    // 挿絵：時間帯の暗さ・雨・火災は重ねない。用意されていなければ、場面の絵を出す
    // 影のイベントと発生の場面は、終わるまで同じ絵を出しておく
    const steady = screenEl.dataset.view === 'explore' && s.phase !== 'result' && s.event ? byId(c.events, s.event.eventId).illust : undefined;
    const shade = steady?.startsWith('shade_') ? steady : undefined;
    const illustId = levelIllust() ?? endingIllust() ?? (screenEl.dataset.view === 'explore' ? (page?.illust ?? steady ?? (currentPages()?.pages[pageAt] ? null : nodeIllust(s, c)) ?? arrivalIllust(s, c)) : undefined);
    const illust = illustId ? sceneArt(ILLUST + illustId, ILLUST_OPTS) : null;
    if (illust) {
      big.drawImage(illust.cv, 0, 0, canvas.width, canvas.height);
      return;
    }
    if (screenEl.dataset.view === 'explore' && page?.art?.startsWith('enemy:') && drawCloseUp(page.art.slice(6))) return;
    const id = artId();
    const period = shownPeriod();
    const blackout = s.worldChanges.some((x) => byId(c.worldChanges, x).effects.blackout);
    const art = sceneArt(id, {
      period,
      blackout,
      fire: s.worldChanges.includes('WC07'),
      rainy: rainNow(),
      // ふさがれた道のある場所（イベント中は別の場所にいるので出さない）
      blockade: id !== 'city_panorama' && !s.event && !page?.art && blockedEdges(s, c).some((x) => x.includes(s.locationId)),
    });
    if (art) {
      big.drawImage(art.cv, 0, 0, canvas.width, canvas.height);
      // 影の絵がまだ用意されていなければ、場所の絵に仮の黒い影を重ねる
      if (shade && !hasScene(ILLUST + shade)) drawShade(big, shade, canvas.width, canvas.height);
      if (rainNow()) drawArtRain(big, id, frame, canvas.width / ART_W);
      return;
    }
    // 用意された絵がまだ読めていないあいだは、コードで描いた場面を出す
    drawScene(g, s.phase === 'prologue' ? 'residential' : (page?.art?.startsWith('enemy:') ? null : page?.art) ?? sceneId(), { period, blackout, rain: isRainy(s), frame });
    inkify(g, SCENE_W, SCENE_H, { lo: 0.06, hi: 0.42 });
    big.drawImage(small, 0, 0, canvas.width, canvas.height);
    if (shade && !hasScene(ILLUST + shade)) drawShade(big, shade, canvas.width, canvas.height);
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

  // ---------------------------------------------------------------- コマンド
  const cmdButton = (cmd: Cmd): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `cmd${cmd.primary ? ' primary' : ''}${cmd.wide ? ' wide' : ''}${cmd.toggle !== undefined ? ' toggle' : ''}`;
    b.setAttribute('role', 'menuitem');
    if (cmd.toggle !== undefined) b.setAttribute('aria-expanded', cmd.toggle ? 'true' : 'false');
    b.disabled = !!cmd.disabled;
    const hasSub = !!cmd.sub || cmd.ap !== undefined;
    b.innerHTML = `<span class="cmd-body"><span class="cmd-label"></span>${hasSub ? `<span class="cmd-sub">${cmd.ap !== undefined ? `<b class="cmd-ap">${cmd.ap}AP</b>` : ''}</span>` : ''}</span>`;
    (b.querySelector('.cmd-label') as HTMLElement).textContent = cmd.label;
    if (cmd.sub) (b.querySelector('.cmd-sub') as HTMLElement).append(cmd.sub);
    if (cmd.key) b.dataset.key = cmd.key;
    if (cmd.img) {
      b.classList.add('row');
      b.insertAdjacentHTML('afterbegin', `<img class="row-img" src="${cmd.img}" alt="">`);
      if (cmd.tag) b.querySelector('.cmd-label')?.insertAdjacentHTML('afterend', `<span class="row-tag">${esc(cmd.tag)}</span>`);
      b.querySelector('.cmd-body')?.insertAdjacentHTML('beforeend', (cmd.lines ?? []).map((x) => `<span class="row-line">${x}</span>`).join(''));
    }
    b.addEventListener('click', () => {
      if (b.disabled) return;
      sfx.decide();
      cmd.run();
    });
    b.addEventListener('mouseenter', () => {
      if (!b.disabled) b.focus({ preventScroll: true });
    });
    return b;
  };

  const renderCmds = (cmds: Cmd[], layout: 'grid' | 'grid3' | 'list' = 'grid'): void => {
    cmdsEl.innerHTML = '';
    cmdsEl.className = `cmds ${layout}`;
    for (const cmd of cmds) {
      if (cmd.head) cmdsEl.insertAdjacentHTML('beforeend', `<h3 class="list-head">${esc(cmd.head)}</h3>`);
      cmdsEl.appendChild(cmdButton(cmd));
    }
  };

  /** 選ぶものを、アイコン付きのタイルで並べる。cols を決めなければ、数に合わせて2列か3列 */
  const renderTiles = (tiles: Tile[], cols?: 2 | 3): void => {
    cmdsEl.innerHTML = '';
    const small = tiles.filter((t) => !t.wide);
    const n = cols ?? (small.length === 4 ? 2 : Math.min(3, small.length));
    // 2列で1つ余ったら、最後の1つを横いっぱいにする
    const odd = n === 2 && small.length % 2 ? small.at(-1) : undefined;
    cmdsEl.className = `cmds tiles tiles-${n}`;
    tiles.forEach((t, i) => {
      const b = cmdButton({
        label: t.label,
        ...(t.disabled ? { disabled: true } : {}),
        ...(t.primary ? { primary: true } : {}),
        ...(t.wide || t === odd ? { wide: true } : {}),
        run: () => ('cmd' in t.run ? act(t.run.cmd) : 'panel' in t.run ? openPanel(t.run.panel) : t.run.do()),
      });
      b.classList.add('tile');
      if (t.half) b.classList.add('half');
      b.dataset.key = t.key ?? t.icon ?? t.label;
      if (i < 9) b.dataset.num = String(i + 1);
      b.insertAdjacentHTML('afterbegin', t.img ? `<img class="tile-img" src="${t.img}" alt="">` : t.icon ? iconSvg(t.icon) : '');
      if (t.sub.length) b.querySelector('.cmd-body')?.insertAdjacentHTML('beforeend', `<span class="cmd-sub">${t.sub.map((x) => `<span>${esc(x)}</span>`).join('')}</span>`);
      cmdsEl.appendChild(b);
    });
  };

  /** コマンド欄の下の操作領域（戦闘の「ターン実行」など）。キー操作ではコマンドの続きとして選べる */
  const renderFoot = (cmds: Cmd[], note = ''): void => {
    footEl.innerHTML = note;
    if (!cmds.length) return;
    const row = document.createElement('div');
    row.className = 'foot-cmds';
    for (const cmd of cmds) row.appendChild(cmdButton(cmd));
    footEl.appendChild(row);
  };
  /** キー操作とフォーカスの対象：コマンドと下の操作領域のボタン */
  const cmdButtons = (): HTMLButtonElement[] => [
    ...cmdWin.querySelectorAll<HTMLButtonElement>('.cmd-info button.slot, .cmd-info button.pv-btn, .cmds button.cmd, .cmd-foot button.cmd'),
    ...mapHeadEl.querySelectorAll<HTMLButtonElement>('button.cmd'),
    // いまの部屋を先に（押せるタイルがない部屋では、ここに合わせる）
    ...roomTabsEl.querySelectorAll<HTMLButtonElement>('button.active'),
    ...roomTabsEl.querySelectorAll<HTMLButtonElement>('button:not(.active)'),
  ];
  /** フォーカスを描き直しのあとも保つための目印（マスは data-key、コマンドは文字） */
  const buttonKey = (b: HTMLButtonElement | undefined): string | null => (b ? (b.dataset.key ?? b.querySelector('.cmd-label')?.textContent ?? null) : null);

  const showResultOr = (head: string, fallback: string, result: ResultView | null): void => {
    if (result) typeText(head, result.text || fallback, result.changes);
    else typeText(head, fallback, []);
  };
  /** 名前（data-key か文字）が同じボタンを選ぶ。なければ最初のボタン */
  const focusKey = (key: string | null): void => {
    const b = key ? cmdButtons().find((x) => !x.disabled && buttonKey(x) === key) : undefined;
    if (b) b.focus({ preventScroll: true });
    else focusFirst();
  };
  /** 拠点の部屋から開くパネル（閉じたら、開いたボタンを選んでおく） */
  const ROOM_PANELS: Panel[] = ['craft', 'kitchen', 'modify', 'storage', 'mates', 'quest', 'escape', 'trade'];
  const openPanel = (p: Panel): void => {
    const was = panel;
    if (p && ROOM_PANELS.includes(p)) actFrom = buttonKey(document.activeElement instanceof HTMLButtonElement ? document.activeElement : undefined);
    panel = panel === p ? null : p;
    if (panel) sfx.menuOpen();
    // 貸しがあれば品物から、なければ渡す物から見せる
    if (panel === 'trade') tradeTab = state.shop.credit > 0 ? 'buy' : 'sell';
    picked = null;
    panelNote = null;
    render();
    focusKey(panel === 'trade' ? `trade:${tradeTab}` : !panel && was && ROOM_PANELS.includes(was) ? actFrom : null);
  };
  /** 専用の画面を閉じて、部屋（知らせ・戦闘があればそちら）へ */
  const closeAct = (): void => {
    if (skipTyping()) return;
    actView = null;
    render();
    focusKey(actFrom);
  };
  const enterRoom = (r: Room): void => {
    room = r;
    seenResult = resultKey(state.lastResult);
    render();
    window.scrollTo(0, 0);
    focusFirst();
  };
  const canManage = (): boolean => state.phase === 'hub' || state.phase === 'area';

  // ---------------------------------------------------------------- 各場面
  const renderPrologue = (): void => {
    const who = state.player.characterId;
    const go = (short: boolean): void => {
      pro.scenes = prologueScenes(state, c, short);
      render();
      focusFirst();
    };
    const done = (): void => {
      markPrologue(who);
      act({ type: 'begin' });
    };
    if (!pro.scenes) {
      typeText('', '街を出るまでの話は、前に読んでいる。', []);
      renderCmds([
        { label: '短く読む', primary: true, run: () => go(true) },
        { label: 'はじめから読む', run: () => go(false) },
        { label: '飛ばして始める', run: done },
      ]);
      return;
    }
    const scenes = pro.scenes;
    /** 次の場面へ。最後まで読んだら、ゲームを始める */
    const next = (): void => {
      if (pro.at >= scenes.length - 1) return done();
      pro.at++;
      pro.pick = null;
      render();
      focusFirst();
    };
    const scene = scenes[pro.at];
    const cur = currentPages();
    const p = cur?.pages[pageAt];
    if (scene && cur && p) {
      const last = pageAt >= cur.pages.length - 1 && (!scene.ask || pro.pick !== null);
      typeText('', p.text, [], p.thought);
      renderCmds([
        {
          label: `${p.next ?? '次へ'} ▶`,
          primary: true,
          run: () => {
            if (readOn()) return;
            if (last) return next();
            pageAt++;
            render();
            focusFirst();
          },
        },
        // 押しまちがえて全部を飛ばさないように、1つの場面ずつ飛ばす
        ...(pro.at < scenes.length - 1 ? [{ label: 'この場面を飛ばす', run: next }] : []),
      ]);
      return;
    }
    if (!scene?.ask) return next();
    typeText('', scene.ask.text, []);
    renderTiles(
      scene.ask.choices.map((x, i): Tile => ({
        icon: x.label.startsWith('「') ? 'talk' : 'step',
        key: `ask:${i}`,
        label: x.label,
        sub: [],
        run: {
          do: () => {
            pro.pick = i;
            render();
            focusFirst();
          },
        },
      })),
      2,
    );
  };

  // ---------------------------------------------------------------- 場面のページ（めくるだけで、ゲームの状態は変えない）
  /** いまの場面のページ。なければ null */
  const currentPages = (): { key: string; pages: PageDef[] } | null => {
    if (state.phase === 'prologue') {
      const x = pro.scenes?.[pro.at];
      const pages = x && pro.pick !== null ? x.ask?.choices[pro.pick]?.pages : x?.pages;
      return pages ? { key: `prologue/${pro.at}/${pro.pick ?? ''}`, pages: shownPages(state, c, pages) } : null;
    }
    const ae = state.phase === 'event' ? state.event : null;
    if (ae && !ae.result) {
      const ev = byId(c.events, ae.eventId);
      const pages = shownPages(state, c, ev.nodes[ae.nodeId]?.pages ?? []);
      return pages.length ? { key: `${ev.id}/${ae.nodeId}`, pages } : null;
    }
    // 着いた時の場面（レベルアップがあれば、選んだあとに出す）
    const ar = state.phase === 'area' && state.player.pendingLevelUps === 0 ? arrivalOf(state, c) : null;
    if (ar) return { key: `${state.locationId}/arrive/${ar.id}`, pages: shownPages(state, c, ar.pages) };
    const ep = state.phase === 'notice' ? epilogueOf(state, c) : null;
    return ep ? { key: `${ep.questId}/epilogue`, pages: ep.pages } : null;
  };
  /** 描く前に、いまのページの絵・音楽・血しぶきを決め、はじめて開いたページなら効果音と演出を出す */
  const updatePage = (): void => {
    const cur = currentPages();
    if ((cur?.key ?? null) !== pageKey) {
      pageKey = cur?.key ?? null;
      pageAt = 0;
      pagePlayed = -1;
      // めくった瞬間に出せるように、挿絵は先に読んでおく
      for (const x of cur?.pages ?? []) if (x.illust) sceneImage(ILLUST + x.illust);
      const end = arrivalOf(state, c)?.illust;
      if (end) sceneImage(ILLUST + end);
      const ask = nodeIllust(state, c);
      if (ask) sceneImage(ILLUST + ask);
      // 選んだ結果と、その先の場面の挿絵も
      const node = state.phase === 'event' && state.event ? byId(c.events, state.event.eventId).nodes[state.event.nodeId] : undefined;
      for (const ch of node?.choices ?? []) for (const o of [ch.success, ch.failure]) {
        if (o?.illust) sceneImage(ILLUST + o.illust);
        // 進んだ先の場面が、1枚目から挿絵のことがある
        const next = typeof o?.next === 'string' && state.event ? byId(c.events, state.event.eventId).nodes[o.next] : undefined;
        for (const x of next?.pages ?? []) if (x.illust) sceneImage(ILLUST + x.illust);
      }
      // 導入は、選んだ先と次の場面の分も読んでおく（1枚目から挿絵の場面があるため）
      if (state.phase === 'prologue')
        for (const sc of pro.scenes?.slice(pro.at, pro.at + 2) ?? [])
          for (const x of [...sc.pages, ...(sc.ask?.choices.flatMap((ch) => ch.pages) ?? [])]) if (x.illust) sceneImage(ILLUST + x.illust);
    }
    const p = cur?.pages[pageAt];
    const jumpKey = `${pageKey ?? ''}/${pageAt}`;
    const fresh = !!p && pagePlayed !== pageAt;
    // 見せたことのある「驚かせる演出」は、文章だけにする（いま開いているページは、描き直しても消さない）
    if (fresh || !p) jumpNow = p?.fx === 'jump' ? jumpLevel(settings, jumpSeen(state.runId, jumpKey)) : 'full';
    page = cur ? pageView(cur.pages, pageAt, jumpNow !== 'off') : null;
    // 導入で選ぶあいだも、挿絵を出しておく
    const ask = state.phase === 'prologue' && pro.pick === null ? pro.scenes?.[pro.at]?.ask : undefined;
    if (page && !p && ask?.illust) page.illust = ask.illust;
    if (page?.blood && settings.fx !== 'off') {
      if (bloodKey !== pageKey) drawBlood(bloodCtx, seedOf(pageKey ?? ''), settings.fx === 'weak', INK.accent);
      bloodKey = pageKey;
    } else bloodKey = null;
    bloodEl.hidden = bloodKey === null || screenEl.dataset.view !== 'explore';
    if (heldCues.length && (cur ? pageAt >= cur.pages.length : !epilogueOf(state, c))) {
      playCues(heldCues);
      heldCues = [];
    }
    if (!p || !fresh) return;
    pagePlayed = pageAt;
    if (p.fx !== 'jump') {
      if (p.sfx) playSound(p.sfx);
      if (p.fx) playFx(p.fx);
      return;
    }
    if (jumpNow === 'off') return;
    markJump(state.runId, jumpKey);
    if (jumpNow === 'weak') {
      playSound('heartbeat');
      return;
    }
    // 一拍、画面を暗くしてから、大写しと音を同時に出す
    jumpWait = window.setTimeout(() => {
      jumpWait = undefined;
      if (signal.aborted) return;
      render();
      focusFirst();
      if (p.sfx) playSound(p.sfx);
      playFx('jump');
    }, JUMP_WAIT_MS);
  };
  const JUMP_WAIT_MS = 420;
  let jumpNow: 'full' | 'weak' | 'off' = 'full';
  let bloodKey: string | null = null;
  const bloodCtx = bloodEl.getContext('2d') as CanvasRenderingContext2D;
  /** 文字から決まる数（同じ場面では同じ形の血しぶきになる） */
  const seedOf = (text: string): number => [...text].reduce((n, ch) => (Math.imul(n, 31) + ch.charCodeAt(0)) >>> 0, 7);
  /** ページを出す。最後まで読み終わっていたら false（選択肢や知らせを出す） */
  const renderPage = (): boolean => {
    const cur = currentPages();
    const p = cur?.pages[pageAt];
    if (!cur || !p) return false;
    typeText('', jumpWait === undefined ? p.text : '', [], p.thought);
    renderCmds([
      {
        label: `${p.next ?? '次へ'} ▶`,
        primary: true,
        run: () => {
          if (jumpWait !== undefined || readOn()) return;
          // 着いた時の場面を読み終わったら、もう出さないように記録して、行動を選ぶ画面へ
          if (state.phase === 'area' && pageAt >= cur.pages.length - 1) {
            act({ type: 'arrive' });
            return;
          }
          pageAt++;
          render();
          focusFirst();
        },
      },
    ]);
    return true;
  };

  const renderNotice = (): void => {
    const n = state.notices[0];
    if (!n || renderPage()) return;
    typeText(n.title, n.text, n.changes);
    // 手帳：書き出しの文の下に、まだ見つけていない活路を1画面で並べる
    if (n.view === 'notebook') {
      const box = document.createElement('div');
      box.className = 'plan card notebook';
      box.innerHTML = planRows(state, c).filter((r) => r.area !== null).map((r) => planRowHtml(r)).join('');
      infoEl.appendChild(box);
    }
    renderCmds([{ label: '次へ ▶', primary: true, run: () => (readOn() ? undefined : act({ type: 'ackNotice' })) }]);
  };

  /** 仲間と話すコマンド（部屋のボタンと、2人いるときの相手選びで共通） */
  const talkCmd = (x: { id: string; talked: boolean }, label: string): Cmd => ({
    label,
    sub: x.talked ? 'もう話した（短い一言）' : '信頼が上がる',
    run: () => act({ type: 'talk', companionId: x.id }),
  });

  const renderHub = (): void => {
    const s = state;
    const text = roomText(s, c, room) + (room === 'living' ? `\nラジオ：${broadcastText(s, c)}` : '');
    // 部屋の名前は絵の上の帯に出ている
    showResultOr('', text, resultKey(s.lastResult) === seenResult ? null : s.lastResult);
    if (room === 'garage') renderGarageInfo();
    renderTiles(roomTiles(s, c, room));
    // 出かけるボタンはないので、はじめて外へ出るまでは、地図の場所を教える
    if (room === 'living' && s.stats.explores === 0) footEl.innerHTML = '<p class="go-out">外へ出るときは、下の「地図」から。</p>';
    for (const r of ROOMS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `room-tab${r === room ? ' active' : ''}`;
      b.dataset.key = `room-${r}`;
      b.setAttribute('aria-pressed', r === room ? 'true' : 'false');
      b.innerHTML = `<span>${ROOM_TABS[r]}</span>${r !== room && roomMark(s, c, r) ? '<b class="room-mark">！</b>' : ''}`;
      b.addEventListener('click', () => {
        if (r === room) return;
        sfx.move();
        enterRoom(r);
      });
      roomTabsEl.appendChild(b);
    }
  };

  const modsHtml = (): string => {
    const ups = state.vehicle.upgrades.map((id) => byId(c.items, id).name);
    return `改造（${ups.length}/${upgradeSlots(state, c)}）：${ups.length ? esc(ups.join('・')) : '<span class="dim">まだない（脱出のとき役に立つ）</span>'}`;
  };
  /** ガレージ：集めた部品と、車の改造のようす */
  const renderGarageInfo = (): void => {
    const s = state;
    const box = document.createElement('div');
    box.className = 'panel card garage';
    box.innerHTML = `<ul class="part-list" aria-label="集めた部品">${c.parts
      .map((p) => {
        const has = s.parts.includes(p.id);
        return `<li class="${has ? 'has' : 'dim'}"><span aria-hidden="true">${has ? '■' : '□'}</span>${esc(p.name)}<span class="sr-only">${has ? '（ある）' : '（まだない）'}</span></li>`;
      })
      .join('')}</ul><p>${modsHtml()}</p>`;
    infoEl.appendChild(box);
  };

  /** 専用の画面：大きな絵、文章、変わったこと、下に「もどる」 */
  const renderAct = (v: ActScreen): void => {
    typeText('', v.result.text, v.result.changes);
    cmdsEl.innerHTML = '';
    cmdsEl.className = 'cmds list';
    renderFoot([{ label: v.next === 'raid' ? '耳をすます ▶' : v.next === 'notice' ? '次へ ▶' : 'もどる', primary: true, run: closeAct }]);
  };

  /** 仲間が2人いるとき：話す相手を選ぶ */
  const renderMateSelect = (): void => {
    typeText('', '誰と話す？', []);
    skipTyping();
    renderCmds(presentCompanions(state).map((x) => talkCmd(x, `${companionDef(c, x.id).name}と話す`)), 'list');
    renderFoot([{ label: 'もどる', primary: true, run: () => openPanel(null) }]);
  };

  /** 活路の場面へ向かうコマンド（拠点・エリア・地図で共通）。まだ見つけていなければ、題名は出さない */
  const questCmd = (st: QuestStageRef, label?: string): Cmd => {
    const s = state;
    const here = st.stage.area === s.locationId;
    const cost = here ? null : travelCost(s, c, st.stage.area);
    const title = foundTitle(s, c, st.questId);
    const lowHp = s.player.hp <= Math.floor(maxHp(s, c) * 0.3);
    const where = here ? `ここで始める・${QUEST_SCENE_MINUTES}分` : `${byId(c.locations, st.stage.area).name}・${(cost?.minutes ?? 0) + QUEST_SCENE_MINUTES}分・絶望+${cost?.despair ?? 0}`;
    return {
      label: label ?? `${st.sub ? '［寄り道］' : ''}${title ? `${title}：` : ''}${st.stage.label}`,
      sub: `${label && title ? `${title}・` : ''}${where}${st.stage.boss ? '・活路をふさぐ者' : ''}${lowHp ? '・体力が少ない' : ''}`,
      primary: !st.sub,
      disabled: !canManage() || (!here && !cost),
      run: () => act({ type: 'questDepart', questId: st.questId, stageId: st.stage.id }),
    };
  };

  /** 場面の帯の「◆活路を追う」：進めている活路があるときに出す。タップで脱出計画 */
  const renderQuestMark = (): void => {
    const s = state;
    const qid = s.currentQuestId;
    if (!qid || s.phase === 'prologue' || s.phase === 'combat' || s.phase === 'result') {
      questMarkEl.hidden = true;
      return;
    }
    const title = foundTitle(s, c, qid);
    const here = canManage() && availableQuestStages(s, c).some((x) => x.stage.area === s.locationId);
    questMarkEl.hidden = false;
    questMarkEl.textContent = here ? '◆ここに活路' : '◆活路を追う';
    questMarkEl.classList.toggle('here', here);
    questMarkEl.disabled = !canManage();
    const chasing = `活路を追っている${title ? `：${title}` : ''}`;
    questMarkEl.title = chasing;
    questMarkEl.setAttribute('aria-label', `${chasing}${here ? '（ここで先へ進める）' : ''}。${PLAN_NAME}を開く`);
  };
  questMarkEl.addEventListener('click', () => {
    if (!canManage()) return;
    sfx.move();
    openPanel('quest');
  });

  // 話している相手（仲間・八木質店の店主）を場面の絵に重ねる。胸から上の絵がまだなければ、顔の絵を額に入れて出す
  const mateNow = (): string | null => {
    const view = screenEl.dataset.view;
    if (view === 'act') return actView?.companionId ?? null;
    return view === 'explore' && !panel && state.phase === 'area' && state.shop.inside ? c.shop.id : null;
  };
  const renderMate = (): void => {
    const id = mateNow();
    mateEl.hidden = id === null;
    if (id === null) return;
    const full = bustUrl(id);
    mateEl.src = full || faceUrl(id);
    mateEl.classList.toggle('framed', !full);
    if (!full)
      void bustReady(id).then(() => {
        if (!signal.aborted && mateNow() === id && bustUrl(id)) renderMate();
      });
  };

  // 物々交換の店（P4）：渡した物の価値が帳面の「貸し」になり、その分だけ品物をもらえる
  const renderShop = (): void => {
    showResultOr('', c.shop.texts.again, resultKey(state.lastResult) === seenResult ? null : state.lastResult);
    renderTiles(shopTiles(state), 2);
  };
  const setTradeTab = (t: 'buy' | 'sell'): void => {
    if (tradeTab === t) return;
    sfx.move();
    tradeTab = t;
    panelNote = null;
    render();
    focusKey(`trade:${t}`);
  };
  /** 取引の専用の画面：もらう・渡すを切り替えて、品物を並べる */
  const renderTrade = (): void => {
    const s = state;
    const shop = c.shop;
    typeText('', panelNote?.text || shop.texts.trade, panelNote?.changes ?? []);
    skipTyping();
    const wanted = shopWanted(s, c);
    const row = document.createElement('div');
    row.className = 'pv-tabs';
    row.setAttribute('role', 'tablist');
    for (const [id, label] of [
      ['buy', 'もらう'],
      ['sell', '渡す'],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `pv-btn pv-tab${tradeTab === id ? ' on' : ''}`;
      b.dataset.key = `trade:${id}`;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', tradeTab === id ? 'true' : 'false');
      b.textContent = label;
      b.addEventListener('click', () => setTradeTab(id));
      row.appendChild(b);
    }
    infoEl.appendChild(row);
    const notes =
      tradeTab === 'buy'
        ? ['貸しを使って、品物をもらう。品物は、部品を1つ手に入れるたびに入れ替わる。']
        : [`渡した物の価値の${Math.round(shop.buyRate * 100)}%が、貸しになる。${wanted ? `いまは「${wanted.label}」なら満額。` : ''}`, '装備している物は、先に「装備」で外す。'];
    for (const pm of shop.priceMods) if (pm.note && s.worldChanges.includes(pm.worldChange)) notes.push(pm.note);
    infoEl.insertAdjacentHTML('beforeend', `<div class="trade-note">${notes.map((x) => `<p>${esc(x)}</p>`).join('')}</div>`);
    const buy = shopStock(s, c).map((g): Tile => {
      const ck = buyCheck(s, c, g.slot);
      const item = g.ref.kind === 'item' ? byId(c.items, g.ref.id) : null;
      return {
        img: item ? itemIconUrl(item.id, item.category) : materialIconUrl(g.ref.id),
        key: `buy:${g.slot}`,
        label: goodsName(c, g.ref),
        sub: [`貸し −${shopPrice(s, c, g.ref)}${ck.ok ? '' : `（${(ck.reason ?? '').replace('貸しが', '')}）`}`, item ? itemDesc(item) : '素材'],
        disabled: !ck.ok,
        wide: true, // 選ぶ前に、説明を全部読めるように
        run: { cmd: { type: 'shopBuy', slot: g.slot } },
      };
    });
    const sell: Tile[] = [];
    s.inventory.forEach((e, i) => {
      const ref = { kind: 'item' as const, id: e.itemId };
      if (!tradeable(c, ref)) return;
      const def = byId(c.items, e.itemId);
      sell.push({
        img: itemIconUrl(def.id, def.category),
        key: `sell:${i}`,
        label: `${def.name}${e.qty > 1 ? ` ×${e.qty}` : ''}`,
        sub: [`貸し +${takeInValue(s, c, ref, e)}${isWanted(c, wanted, ref) ? '（満額）' : ''}${e.durability !== undefined ? `・耐久${e.durability}` : ''}`],
        run: { cmd: { type: 'shopSell', kind: 'item', index: i } },
      });
    });
    for (const m of c.materials) {
      const n = s.materials[m.id] ?? 0;
      if (n <= 0) continue;
      const ref = { kind: 'material' as const, id: m.id };
      sell.push({
        img: materialIconUrl(m.id),
        key: `sell:${m.id}`,
        label: `${m.name} ×${n}`,
        sub: [`貸し +${takeInValue(s, c, ref)}${isWanted(c, wanted, ref) ? '（満額）' : ''}`],
        run: { cmd: { type: 'shopSell', kind: 'material', id: m.id } },
      });
    }
    const tiles = tradeTab === 'buy' ? buy : sell;
    renderTiles(tiles, 2);
    if (!tiles.length) infoEl.insertAdjacentHTML('beforeend', `<p class="trade-none">${tradeTab === 'buy' ? '品物は、もうない。' : '渡せる物は、持っていない。'}</p>`);
    renderFoot([{ label: 'もどる', primary: true, run: () => openPanel(null) }]);
  };

  const renderArea = (): void => {
    if (renderPage()) return;
    if (state.shop.inside) {
      renderShop();
      return;
    }
    const loc = byId(c.locations, state.locationId);
    showResultOr('', areaText(state, c, loc), state.lastResult);
    renderTiles(areaTiles(state, c));
  };

  /** 選ぶ画面の前の1枚を出しているあいだだけ、その中身 */
  const levelShown = (): ReturnType<typeof levelCard> => {
    const x = panel || actView ? null : levelCard(state, c);
    return x && x.to !== levelRead ? x : null;
  };

  const renderLevelUp = (): void => {
    const card = levelShown();
    if (card) {
      typeText(`LEVEL UP　${card.from} → ${card.to}`, card.text, []);
      renderCmds([{ label: '次へ ▶', primary: true, run: () => (readOn() ? undefined : ((levelRead = card.to), render(), focusFirst())) }]);
      if (levelFlashed === card.to) return;
      levelFlashed = card.to;
      // 一度だけ白く光る。演出を弱める・止める設定では光らせない
      if (settings.fx === 'full' && settings.blink) {
        screenEl.classList.add('level-flash');
        window.setTimeout(() => screenEl.classList.remove('level-flash'), 700);
      }
      return;
    }
    const p = state.player;
    const offer = traitOffer(state, c);
    typeText(
      `LEVEL UP — Lv${p.level - p.pendingLevelUps + 1}`,
      offer.length ? '特性を1つ身につけるか、能力値を1つ上げるか、体力か精神力を少し回復する。' : '能力値を1つ上げるか、体力か精神力を少し回復する。',
      p.pendingLevelUps > 1 ? [`あと${p.pendingLevelUps}回選べる`] : [],
    );
    renderTiles(levelTiles(state, c), 3);
  };

  const renderEvent = (): void => {
    const ae = state.event;
    if (!ae) return;
    if (ae.result) {
      typeText('', ae.result.text, ae.result.changes);
      renderCmds([{ label: '次へ ▶', primary: true, run: () => (readOn() ? undefined : act({ type: 'continue' })) }]);
      return;
    }
    if (renderPage()) return;
    typeText('', nodeText(state, c), []);
    const notes = eventClues();
    renderTiles(
      [...choiceTiles(state, c), ...(notes.length ? [{ icon: 'book', label: `手がかりを見る（${notes.length}）`, sub: [], wide: true, run: { panel: 'clues' } } satisfies Tile] : [])],
      2,
    );
  };

  /** 謎を解く依頼の場面で読み返せる手がかり（選択肢の出ているときだけ） */
  const eventClues = (): ClueNote[] =>
    state.phase === 'event' && state.event && !state.event.result && state.currentQuestId ? clueNotes(state, c, state.currentQuestId) : [];
  const cluesHtml = (notes: ClueNote[]): string =>
    `<dl class="clues">${notes.map((n) => `<dt>${esc(n.place)}${n.key ? '<span class="chip">決め手</span>' : ''}</dt><dd>${esc(n.text)}</dd>`).join('')}</dl>`;
  const renderClues = (): void => {
    typeText('手がかり', '見つけたものを、読み返す。', []);
    skipTyping();
    const box = document.createElement('div');
    box.className = 'panel card';
    box.innerHTML = cluesHtml(eventClues());
    infoEl.appendChild(box);
    renderCmds([], 'list');
    renderFoot([{ label: '閉じる', primary: true, run: () => openPanel(null) }]);
  };

  // ---------------------------------------------------------------- 戦闘（ENCOUNTER）
  const echoStatus = (e: EnemyState): string => {
    const def = byId(c.enemies, e.enemyId);
    if (def.human) return talkReady(c, e) ? `人間（話しかける：魅力 ${def.human.talkDifficulty}以上）` : '人間（まだ聞く耳を持たない）';
    const ans = def.echo?.answer;
    if (!ans) return '';
    const known = individualKnown(state, c, e);
    const shown = e.answer.slice(0, known).map((i) => ans.options[i]).join('→');
    if (known >= e.answer.length) return `応え方が分かっている（${shown}）`;
    return known > 0 ? `${known}/${e.answer.length}手判明（${shown}→？）` : `未解読（${e.answer.length}手）`;
  };

  /** 戦闘の上の欄：ターン数と、自分の体力・精神・絶望（APは行動予約の欄に出す） */
  const renderCombatHead = (): void => {
    const cs = state.combat;
    if (!cs) return;
    const kind = cs.bossFight ? 'ENCOUNTER・主' : 'ENCOUNTER';
    cbHeadEl.innerHTML = `<div class="cb-top"><span>${kind}</span><span class="cb-turn">TURN ${String(cs.round).padStart(2, '0')}</span></div>
      <div class="cb-vitals">${vitalBars()}</div>`;
  };

  /** 重要な状態（掴まれている・命中の補正・感染や負傷など）。騒音は敵の欄に、戦闘全体の値として出す */
  const renderCombatStatus = (): void => {
    const cs = state.combat;
    if (!cs) return;
    const extra = [
      cs.restrained ? '<span class="chip alert">掴まれている</span>' : '',
      cs.aim > 0 ? `<span class="chip">命中+${cs.aim}</span>` : '',
      // 影の場面で付いた効果のうち、ほかの欄で分からないもの（声を聞いた・響いた音は、敵の欄と騒音に出る）
      cs.edge === 'sprained' || (cs.edge === 'braced' && cs.round === 1) ? `<span class="chip">${EDGE_LABEL[cs.edge].name}</span>` : '',
    ].join('');
    cbStatusEl.innerHTML = extra + alertChips();
    bindAlerts(cbStatusEl);
  };

  /** 騒音（戦闘全体）：10マス。8以上で差し色と「増援が来やすい」 */
  const noiseHtml = (noise: number): string => {
    const loud = noise >= 8;
    return `<div class="cbp-noise${loud ? ' loud' : ''}" aria-label="騒音 ${noise}/10"><span class="cbp-noise-label">騒音</span><span class="noise-boxes" aria-hidden="true">${Array.from(
      { length: 10 },
      (_, i) => `<i class="${i < noise ? 'on' : ''}"></i>`,
    ).join('')}</span>${loud ? '<span class="cbp-noise-note">増援が来やすい</span>' : ''}</div>`;
  };

  /** 残響のひとこと（たたんだ見出しに出す） */
  const echoShort = (e: EnemyState): string => {
    const ans = byId(c.enemies, e.enemyId).echo?.answer;
    if (!ans) return '';
    const known = individualKnown(state, c, e);
    if (known >= e.answer.length) return '応え方が分かっている';
    return known > 0 ? `${known}/${e.answer.length}手まで分かっている` : `未解読（${e.answer.length}手）`;
  };

  /** 残響の手順の表。分かっている手だけ中身を出す（仕組みの説明はヘルプにまとめる予定） */
  const echoDetail = (e: EnemyState): string => {
    const ans = byId(c.enemies, e.enemyId).echo?.answer;
    if (!ans) return '';
    const known = individualKnown(state, c, e);
    return `<ol class="cbp-steps">${e.answer
      .map((v, i) => `<li class="${i < known ? '' : 'unknown'}"><span>${i + 1}手目</span><span>${i < known ? esc(ans.options[v] ?? '') : '？？？'}</span></li>`)
      .join('')}</ol>`;
  };

  /** 敵の絵（選んでいる敵を1体、2:3の欄に）。用意された絵は256×384をそのまま、なければドット絵を4倍に */
  const enemyCanvas = document.createElement('canvas');
  enemyCanvas.width = SPRITE_W * 16;
  enemyCanvas.height = SPRITE_H * 16;
  enemyCanvas.className = 'cbp-canvas';
  enemyCanvas.setAttribute('aria-hidden', 'true');
  const enemyCtx = enemyCanvas.getContext('2d', { willReadFrequently: true });
  const artSmall = document.createElement('canvas');
  artSmall.width = SPRITE_W * 4;
  artSmall.height = SPRITE_H * 4;
  const artSmallCtx = artSmall.getContext('2d', { willReadFrequently: true });
  const drawEnemyArt = (): void => {
    const cs = state.combat;
    if (!enemyCtx || !artSmallCtx || !cs || !enemyCanvas.isConnected) return;
    const e = cs.enemies.find((x) => x.uid === target && !x.dead);
    const W = enemyCanvas.width;
    const H = enemyCanvas.height;
    enemyCtx.imageSmoothingEnabled = false;
    enemyCtx.fillStyle = INK.paper;
    enemyCtx.fillRect(0, 0, W, H);
    if (!e) return;
    const spriteId = byId(c.enemies, e.enemyId).spriteId;
    const attacking = e.intent === 'bite' || e.intent === 'grab';
    // 激昂した敵だけ、赤の混ざった絵にする
    const art = enemySprite(spriteId, e.rage > 0);
    if (!art && enemyCanvas.parentElement) enemyCanvas.parentElement.style.background = '';
    if (art) {
      // 用意された絵は1枚（動かさない）。欄の余白は、絵の上の端の色にそろえる（黒い背景の絵が浮かないように）
      enemyCtx.drawImage(art, 0, 0, W, H);
      const [r, gg, b] = enemyCtx.getImageData(1, 1, 1, 1).data;
      const box = enemyCanvas.parentElement;
      if (box) box.style.background = `rgb(${r ?? 0}, ${gg ?? 0}, ${b ?? 0})`;
      return;
    }
    const f: 0 | 1 = settings.fx === 'off' ? 0 : attacking ? (Math.floor(frame / 3) % 2 === 0 ? 1 : 0) : Math.floor(frame / 8) % 4 === 0 ? 1 : 0;
    artSmallCtx.fillStyle = '#ffffff';
    artSmallCtx.fillRect(0, 0, artSmall.width, artSmall.height);
    drawSpriteBig(artSmallCtx, spriteId, 0, 0, artSmall.width, artSmall.height, f);
    inkify(artSmallCtx, artSmall.width, artSmall.height, { lo: 0.06, hi: 0.42 });
    enemyCtx.drawImage(artSmall, 0, 0, W, H);
  };

  /** 敵の欄：複数いるときは上に狙う相手の切り替え。下に、選んでいる敵の絵と情報を1枚のパネルで */
  const renderEnemyPanel = (living: EnemyState[]): void => {
    const cs = state.combat;
    cbEnemiesEl.innerHTML = '';
    const sel = living.find((e) => e.uid === target);
    if (!cs || !sel) return;
    if (living.length > 1) {
      const row = document.createElement('div');
      row.className = 'cb-targets';
      row.setAttribute('role', 'tablist');
      row.setAttribute('aria-label', '狙う相手');
      for (const e of living) {
        const def = byId(c.enemies, e.enemyId);
        const intent = intentLabel(c, e);
        const on = e.uid === target;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `cb-target${on ? ' selected' : ''}`;
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', on ? 'true' : 'false');
        b.setAttribute('aria-label', `${titleOf(def)}（${whoOf(c, cs, e)}）を狙う（HP ${Math.max(0, e.hp)}/${def.hp}・${intent.action}）`);
        // 名前だけ（HPと予兆は、選ぶと下のパネルに出る。読み上げには残す）
        b.innerHTML = `<span class="ct-name">${on ? '▶' : ''}${esc(whoOf(c, cs, e))}</span>`;
        b.addEventListener('click', () => {
          if (target === e.uid) return;
          target = e.uid;
          sfx.move();
          render();
        });
        row.appendChild(b);
      }
      cbEnemiesEl.appendChild(row);
    }
    const def = byId(c.enemies, sel.enemyId);
    const intent = intentLabel(c, sel);
    const danger = sel.intent === 'bite' || sel.intent === 'grab';
    const voice = enemyLine(state, c, sel);
    const short = def.human ? '' : echoShort(sel);
    const panel = document.createElement('div');
    panel.className = `cb-panel card${sel.rage > 0 ? ' enraged' : ''}`;
    panel.innerHTML = `<div class="cbp-art"></div><div class="cbp-info">
        <div class="cbp-name">${esc(def.epithet ?? def.name + letterOf(c, cs, sel))}</div>${def.epithet ? `<div class="cbp-who">${esc(whoOf(c, cs, sel))}</div>` : ''}
        <div class="cbp-hp">HP <b>${Math.max(0, sel.hp)}</b>/${def.hp}</div>
        <span class="bar cbp-bar"><i style="width:${Math.max(0, (sel.hp / def.hp) * 100)}%"></i></span>
        <div class="cbp-intent"><b>予兆：${esc(intent.sign)}</b><span class="${danger ? 'danger' : ''}">→ ${esc(intent.action)}${sel.intent === 'bite' && biteCount(c, cs, sel) > 1 ? `×${biteCount(c, cs, sel)}` : ''}</span></div>
        ${bossGuarded(c, sel) ? '<div class="cbp-row"><span>動いているあいだは、深く入らない</span></div>' : ''}
        ${sel.rage || def.screamNoise ? `<div class="cbp-row">${sel.rage ? `<span class="bad hot">激昂 攻撃+${sel.rage}</span>` : ''}${def.screamNoise ? (sel.silenced ? '<span>叫べない</span>' : `<span class="bad">叫ぶ 騒音+${def.screamNoise}（狙って当てると止まる）</span>`) : ''}</div>` : ''}
        <div class="cbp-line${def.human ? '' : ' voice'}"></div>
        ${
          def.human
            ? `<div class="cbp-echo-static">${esc(echoStatus(sel))}</div>`
            : short
              ? `<button type="button" class="cbp-echo" aria-expanded="${echoOpen}"><span>残響：${esc(short)}</span><span aria-hidden="true">${echoOpen ? '▲' : '▼'}</span></button>`
              : ''
        }
        ${noiseHtml(cs.noise)}
      </div>${short && echoOpen ? `<div class="cbp-echo-body">${echoDetail(sel)}</div>` : ''}`;
    (panel.querySelector('.cbp-art') as HTMLElement).appendChild(enemyCanvas);
    const lineEl = panel.querySelector<HTMLElement>('.cbp-line');
    if (lineEl && def.human) lineEl.textContent = `「${voice.text}」`;
    else if (lineEl) showVoice(lineEl, `${sel.uid}:${cs.round}:${voice.kind}`, voice.text, voice.kind === 'rage' && sel.rage > 0);
    panel.querySelector('.cbp-echo')?.addEventListener('click', () => {
      echoOpen = !echoOpen;
      sfx.move();
      render();
    });
    cbEnemiesEl.appendChild(panel);
    drawEnemyArt();
  };

  // ---------------------------------------------------------------- 戦闘ログ
  // 高さを決めた枠の中で送って読む。新しいターンが来たら、そのターンの頭が見えるところに合わせる。
  // 予約・取り消しでは作り直さないので、読んでいた位置はそのまま。
  let shownQueue = 0;
  let logKey = '';
  let logScroll = 0;
  logEl.addEventListener('scroll', () => {
    if (logEl.clientHeight > 0) logScroll = logEl.scrollTop;
  });
  const turnLabel = (cs: CombatState, round: number): string => (round > 0 ? `TURN ${String(round).padStart(2, '0')}` : cs.opening !== 'normal' ? OPENING_LABEL[cs.opening] : 'ENCOUNTER');
  const lineHtml = ({ side, text }: { side: Side; text: string }, i: number): string =>
    `<p class="${side}${isNote(text) ? ' note' : ''}" style="--i:${i}">${logParts(text).map((p) => (p.tone ? `<b class="${p.tone}">${esc(p.text)}</b>` : esc(p.text))).join('')}</p>`;
  const turnsHtml = (cs: CombatState): string =>
    combatTurns(cs)
      .map(
        (t) =>
          `<section class="cbl-turn"><h3>${esc(turnLabel(cs, t.round))}</h3>${t.lines
            .flatMap(splitLog)
            .map(lineHtml)
            .join('')}</section>`,
      )
      .join('');
  const lastTurnTop = (box: HTMLElement): number => box.querySelector<HTMLElement>('.cbl-turn:last-child')?.offsetTop ?? 0;
  const renderLog = (cs: CombatState): void => {
    const turns = combatTurns(cs);
    const key = JSON.stringify([turns.length, turns[turns.length - 1]]);
    if (key === logKey) {
      if (logEl.scrollTop !== logScroll) logEl.scrollTop = logScroll; // ほかの画面から戻ったとき
      return;
    }
    logKey = key;
    logEl.innerHTML = turnsHtml(cs);
    logEl.classList.toggle('fresh', !settings.fastText && settings.fx !== 'off');
    logEl.scrollTop = lastTurnTop(logEl);
    logScroll = logEl.scrollTop;
  };
  /** 大きく開いた戦闘ログ（結果の画面からも開く） */
  let logOpener: string | null = null;
  const openLog = (): void => {
    const cs = state.combat;
    if (!cs) return;
    const act = document.activeElement;
    logOpener = act instanceof HTMLButtonElement && cmdWin.contains(act) ? buttonKey(act) : null;
    logFullBody.innerHTML = turnsHtml(cs);
    logFullEl.hidden = false;
    holdOthers(screenEl, logFullEl);
    logFullBody.scrollTop = lastTurnTop(logFullBody);
    logFullBody.focus({ preventScroll: true });
    sfx.menuOpen();
  };
  const closeLog = (): void => {
    if (logFullEl.hidden) return;
    logFullEl.hidden = true;
    releaseAll(screenEl);
    sfx.cancel();
    if (logOpener !== null) focusKey(logOpener);
    else if (screenEl.dataset.view === 'combat') zoomBtn.focus({ preventScroll: true });
    else focusFirst();
  };
  /**
   * 語りの欄：ターンの出来事を、敵の絵の下に大きく1行ずつ出す。
   * 途中で押すと全部出し、もう一度押すと閉じて行動を選ぶ画面に戻る
   */
  const tellEl = q<HTMLElement>('.cb-tell');
  const tellBody = q<HTMLElement>('.cbt-body');
  const tellNext = q<HTMLButtonElement>('.cbt-next');
  let tellTimer = 0;
  const closeTell = (): void => {
    window.clearTimeout(tellTimer);
    tellEl.hidden = true;
    releaseAll(screenEl);
    focusFirst();
  };
  /** 遭遇したときの名乗り：二つ名と、戦闘の文で使う短い名前（同じ敵は1つにまとめて数を出す） */
  const meetHtml = (cs: CombatState): string =>
    [...new Set(cs.enemies.map((e) => e.enemyId))]
      .map((id) => {
        const def = byId(c.enemies, id);
        const n = cs.enemies.filter((e) => e.enemyId === id).length;
        return `<div class="cbt-meet"><b>${esc(titleOf(def))}</b>${def.epithet || n > 1 ? `<span>${esc(def.epithet ? def.narration.who : '')}${n > 1 ? ` ×${n}` : ''}</span>` : ''}</div>`;
      })
      .join('');
  const openTell = (roundLog: string[], meet = false): void => {
    const lines = roundLog.flatMap(splitLog);
    tellBody.innerHTML = (meet && state.combat ? meetHtml(state.combat) : '') + lines.map(lineHtml).join('');
    const rows = Array.from(tellBody.children) as HTMLElement[];
    let shown = 0;
    const show = (n: number): void => {
      shown = Math.min(n, rows.length);
      rows.forEach((x, i) => (x.style.visibility = i < shown ? 'visible' : 'hidden'));
      const last = rows[shown - 1];
      if (last) tellBody.scrollTop = Math.max(0, last.offsetTop + last.offsetHeight - tellBody.clientHeight + 8);
      tellNext.textContent = shown < rows.length ? '全部出す' : '次へ ▶';
    };
    const tick = (): void => {
      show(shown + 1);
      // 数字の知らせは、その前の語りといっしょに出す
      while (rows[shown]?.classList.contains('note')) show(shown + 1);
      if (shown < rows.length) tellTimer = window.setTimeout(tick, 650);
    };
    window.scrollTo(0, 0); // 敵の絵と名前が見えるところに合わせる
    tellEl.style.top = `${Math.max(0, cbEnemiesEl.getBoundingClientRect().bottom + 4)}px`;
    tellEl.hidden = false;
    holdOthers(screenEl, tellEl);
    if (settings.fastText || settings.fx === 'off') show(rows.length);
    else tick();
    tellEl.onclick = () => {
      window.clearTimeout(tellTimer);
      if (shown < rows.length) show(rows.length);
      else closeTell();
      sfx.move();
    };
    tellNext.focus({ preventScroll: true });
  };
  const zoomBtn = q<HTMLButtonElement>('.cbl-zoom');
  zoomBtn.addEventListener('click', openLog);
  q<HTMLButtonElement>('.clf-close').addEventListener('click', closeLog);

  /** 戦闘の結果：絵・描写・変わったこと */
  const renderAfter = (): void => {
    const cs = state.combat;
    if (!cs) return;
    const next: Cmd = { label: '次へ ▶', primary: true, run: () => (readOn() ? undefined : act({ type: 'continue' })) };
    const r = cs.result;
    if (!r) {
      // 結果の記録がない（前の版で戦闘が終わったところのセーブ）
      typeText(cs.over === 'win' ? '切り抜けた' : cs.over === 'fled' ? '逃げ切った' : '……', cs.roundLog.flatMap(splitLog).map((x) => x.text).join('\n'), cs.summary);
      renderCmds([], 'list');
      renderFoot([next]);
      return;
    }
    const t = resultText(r, c, meOf(state, c));
    typeText(t.title, t.text, []);
    const row = (x: ResultRow): string =>
      `<div class="af-row"><dt>${esc(x.label)}</dt><dd class="${x.bad ? 'bad' : ''}">${esc(x.value)}${x.diff ? `<small>${esc(x.diff)}</small>` : ''}</dd></div>`;
    const box = document.createElement('div');
    box.className = 'card after-box';
    const extra = resultExtra(r, c);
    box.innerHTML = `<h3>戦闘結果</h3><dl class="af-main">${resultMain(r).map(row).join('')}</dl>${extra.length ? `<dl class="af-extra">${extra.map(row).join('')}</dl>` : ''}`;
    infoEl.appendChild(box);
    renderCmds([], 'list');
    renderFoot([next, { label: '戦闘ログ', run: openLog }]); // 見た目は「次へ」が右（style.css）。キー操作では「次へ」が先
  };

  const renderCombat = (): void => {
    const cs = state.combat;
    if (!cs) return;
    const living = cs.enemies.filter((e) => !e.dead);
    rightEl.textContent = `TURN ${String(cs.round).padStart(2, '0')}`;
    if (target === null || !living.some((e) => e.uid === target)) target = living.find((e) => e.intent !== 'stunned')?.uid ?? living[0]?.uid ?? null;
    renderCombatHead();
    renderCombatStatus();
    renderLog(cs);

    // 敵の欄（狙う相手の切り替えと、選んでいる敵のパネル）
    renderEnemyPanel(living);

    // 行動予約（1つずつ×で消せる）
    const used = queue.reduce((n, a) => n + actionAp(state, c, a.action), 0);
    const max = apMax(state, c);
    const qBox = document.createElement('div');
    qBox.className = 'queue card';
    const left = max - used;
    qBox.innerHTML = `<div class="q-head"><span class="q-title">行動予約</span><span class="q-left">残り <b>${left}</b>/${max} AP</span></div>
      <span class="ap-bar" aria-hidden="true">${Array.from({ length: max }, (_, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('')}</span>${
        queue.length ? '' : '<div class="q-empty">行動を選んで予約する</div>'
      }`;
    const qList = document.createElement('div');
    qList.className = 'q-list';
    queue.forEach((a, i) => {
      const row = document.createElement('div');
      row.className = 'q-row';
      const en = a.target !== undefined ? cs.enemies.find((x) => x.uid === a.target) : undefined;
      const name =
        a.action === 'answer'
          ? `応える（${a.sequence?.length ?? 0}手）`
          : a.action === 'ask' && a.companionId
            ? `${companionDef(c, a.companionId).name}に頼む`
            : ACTION_DEFS[a.action].label;
      row.innerHTML = `<span>${i + 1}. ${esc(name)}${en && living.length > 1 ? `→${esc(whoOf(c, cs, en))}` : ''}<small>${actionAp(state, c, a.action)}AP</small></span>`;
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'q-del';
      x.textContent = '×';
      x.setAttribute('aria-label', `${name}を取り消す`);
      x.addEventListener('click', () => {
        queue.splice(i, 1);
        sfx.cancel();
        render();
      });
      row.appendChild(x);
      qList.appendChild(row);
    });
    if (queue.length) qBox.appendChild(qList);
    const grew = queue.length > shownQueue;
    shownQueue = queue.length;
    const listTop = cbQueueEl.querySelector('.q-list')?.scrollTop ?? 0;
    cbQueueEl.replaceChildren(qBox);
    // 予約を足したら、足した行が見えるところまで送る
    if (queue.length) qList.scrollTop = grew ? qList.scrollHeight : listTop;

    if (answering !== null) {
      renderAnswer();
      return;
    }
    const order: CombatActionId[] = ['attack', 'strong', 'push', 'guard', 'aim', 'flee', 'shake', 'talk', 'observe', 'answer', 'heal', 'eat', 'throw', 'ask', 'decoy'];
    /** いつも出す基本の行動 */
    const BASIC: CombatActionId[] = ['attack', 'strong', 'push', 'guard', 'aim', 'flee'];
    const alive = living.map((x) => byId(c.enemies, x.enemyId));
    const anyHuman = alive.some((d) => !!d.human);
    const anyEcho = alive.some((d) => !!d.echo);
    const lowHp = state.player.hp <= Math.floor(maxHp(state, c) / 2);
    const main: Cmd[] = [];
    const more: Cmd[] = [];
    for (const id of order) {
      const def = ACTION_DEFS[id];
      const a: CombatAction = def.needsTarget && target !== null ? { action: id, target } : { action: id };
      const check = canReserve(state, c, queue, a);
      if (id === 'shake' && !cs.restrained) continue;
      // 人間には「話しかける」、エコーズには「観察・応える」だけを出す
      if (id === 'talk' && !anyHuman) continue;
      if ((id === 'observe' || id === 'answer') && !anyEcho) continue;
      // 火炎瓶は持っているときだけ出す（屋内では理由つきで押せない）
      if (id === 'throw' && !state.inventory.some((x) => byId(c.items, x.itemId).category === 'throw')) continue;
      if (id === 'eat') {
        // 料理は、持っている種類ごとにボタンを出す
        for (const iid of new Set(state.inventory.map((x) => x.itemId).filter((x) => eatable(c, x)))) {
          const eat: CombatAction = { action: 'eat', itemId: iid };
          const ck = canReserve(state, c, queue, eat);
          const dish = byId(c.items, iid);
          (ck.ok && lowHp && dish.use?.hp ? main : more).push({
            label: `${dish.name}を食べる`,
            sub: ck.ok ? byId(c.recipes, `r_${iid.slice(2)}`).description.replace(/。$/, '') : (ck.reason ?? ''),
            ap: actionAp(state, c, 'eat'),
            disabled: !ck.ok,
            run: () => {
              queue.push(eat);
              render();
            },
          });
        }
        continue;
      }
      if (id === 'ask') {
        // 仲間に頼む（P4）：同行している仲間ごとにボタンを出す。成功率と噛まれる確率は前もって見せる
        for (const st of state.companions.filter((x) => x.status === 'with')) {
          const cdef = companionDef(c, st.id);
          const req = cdef.request;
          if (!req) continue;
          // 威嚇は人間がいるときだけ、聞き取るはエコーズがいるときだけ出す
          if (req.effect.type === 'intimidate' && !anyHuman) continue;
          if (req.effect.type === 'listen' && !anyEcho) continue;
          const needsEnemy = req.effect.type !== 'heal';
          const ask: CombatAction = needsEnemy && target !== null ? { action: 'ask', target, companionId: st.id } : { action: 'ask', companionId: st.id };
          const ck = canReserve(state, c, queue, ask);
          const odds = req.biteChance > 0 ? `成功${askPercent(st)}%・噛まれる${Math.round(req.biteChance * 100)}%` : `成功${askPercent(st)}%`;
          more.push({
            label: `${cdef.name}に頼む（${req.short}）`,
            sub: ck.ok ? odds : (ck.reason ?? ''),
            ap: actionAp(state, c, 'ask'),
            disabled: !ck.ok,
            run: () => {
              queue.push(ask);
              render();
            },
          });
        }
        continue;
      }
      if (id === 'flee' && cs.bossFight) continue;
      const cmd: Cmd = {
        label: def.label,
        sub: check.ok ? (id === 'attack' || id === 'strong' ? weaponRange(state, c, id === 'strong').join('〜') : ACTION_KIND[id]) : (check.reason ?? ''),
        ap: actionAp(state, c, id),
        disabled: !check.ok,
        run: () => {
          if (id === 'answer' && target !== null) {
            const en = state.combat?.enemies.find((x) => x.uid === target);
            answering = en ? en.answer.slice(0, individualKnown(state, c, en)) : [];
            render();
            return;
          }
          queue.push(a);
          render();
        },
      };
      // 敵や状態に応じて大事な行動は、たたまずに出す（掴まれたら振りほどく、人間には話しかける、
      // 残響を読める・応えられるとき、体力が半分以下の応急処置、群れへの火炎瓶）
      const important =
        id === 'shake' ||
        (check.ok && (id === 'talk' || id === 'observe' || id === 'answer' || (id === 'heal' && lowHp) || (id === 'throw' && living.length > 1)));
      (BASIC.includes(id) || important ? main : more).push(cmd);
    }
    const cmds = [...main];
    if (more.length) {
      const names = [...new Set(more.map((m) => m.label.replace(/（.*$/, '')))].join('・');
      cmds.push({
        label: combatMore ? 'ほかの行動を閉じる ▲' : `ほかの行動 ▼（${more.length}）`,
        sub: combatMore ? '' : names,
        wide: true,
        toggle: combatMore,
        run: () => {
          combatMore = !combatMore;
          render();
        },
      });
      if (combatMore) cmds.push(...more);
    }
    renderCmds(cmds, 'grid3');
    renderFoot([
      {
        label: '全取消',
        disabled: queue.length === 0,
        run: () => {
          queue = [];
          render();
        },
      },
      {
        label: 'ターン実行 ▶',
        sub: queue.length ? `予約${queue.length}件・${used}AP` : '行動を予約する',
        primary: true,
        disabled: queue.length === 0,
        run: () => {
          const actions = queue;
          queue = [];
          act({ type: 'combatExecute', actions });
        },
      },
    ]);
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
    if (!def.echo) {
      answering = null;
      return;
    }
    const echo = def.echo;
    const ans = echo.answer;
    const known = individualKnown(state, c, en);
    const seq = answering;
    const steps = en.answer.map((_, i) => {
      const v = seq[i];
      return `${i + 1}手目：${v === undefined ? '？' : `${ans.options[v] ?? ''}${i < known ? '✓' : ''}`}`;
    });
    const box = document.createElement('div');
    box.className = 'answer-box card';
    box.innerHTML = `<div>${esc(def.narration.who)}に応える（必要 ${actionAp(state, c, 'answer')}AP）</div><div class="answer-note">間違えると激昂する</div><div class="answer-steps"></div>`;
    (box.querySelector('.answer-steps') as HTMLElement).textContent = steps.join('　');
    infoEl.appendChild(box);
    const full = seq.length >= en.answer.length;
    const cmds: Cmd[] = [];
    if (!full) ans.options.forEach((opt, i) => cmds.push({ label: opt, sub: `${seq.length + 1}手目`, run: () => ((answering = [...seq, i]), render()) }));
    cmds.push({ label: '1手戻す', disabled: seq.length <= known, run: () => ((answering = seq.slice(0, -1)), render()) });
    cmds.push({
      label: `この順で応える（${actionAp(state, c, 'answer')}AP）`,
      primary: true,
      disabled: !full || !canReserve(state, c, queue, { action: 'answer', target: en.uid, sequence: seq }).ok,
      run: () => {
        queue.push({ action: 'answer', target: en.uid, sequence: seq });
        answering = null;
        render();
      },
    });
    cmds.push({ label: 'やめる', run: () => ((answering = null), render()) });
    renderCmds(cmds);
  };

  /** 結末の文の、読んでいるところ。全部読むと、文が記録の表に入れかわる（文と数字は同時に出さない。GDD C71） */
  let endAt = 0;
  let endPages: EndingPage[] | null = null;
  /** 記録の「くわしく」を開いているか */
  let recordOpen = false;
  const endingRead = (): EndingPage[] => {
    if (!endPages) {
      endPages = endingPages(state, c, (id) => hasScene(ILLUST + id));
      // めくった瞬間に出せるように、絵は先に読んでおく
      for (const x of endPages) if (x.illust) sceneImage(ILLUST + x.illust);
    }
    return endPages;
  };
  /** 結末の絵。表に入れかわったあとも、最後の絵を残す */
  const endingIllust = (): string | undefined => {
    if (state.phase !== 'result') return undefined;
    const pages = endingRead();
    return (pages[endAt] ?? pages.at(-1))?.illust ?? undefined;
  };
  const renderResult = (): void => {
    const p = endingRead()[endAt];
    if (p) {
      typeText(endingTitleOf(state, c), p.text, []);
      renderCmds([
        {
          label: '次へ ▶',
          primary: true,
          run: () => {
            if (skipTyping()) return;
            endAt++;
            render();
            focusFirst();
          },
        },
      ]);
      return;
    }
    const row = (x: RecordRow): string => `<div class="rs-row${x.long ? ' long' : ''}"><dt>${esc(x.label)}</dt><dd>${esc(x.value).replace(/（[^）]*）/g, '<span class="rs-note">$&</span>')}</dd></div>`;
    const box = (cls: string, html: string): HTMLElement => {
      const el = document.createElement('section');
      el.className = `card rs-box ${cls}`;
      el.innerHTML = html;
      infoEl.appendChild(el);
      return el;
    };
    box('rs-main', `<h3>記録</h3><dl>${recordMain(state, c, unlockedNow).map(row).join('')}</dl>`);
    if (recordOpen) {
      const more = recordMore(state, c);
      box('rs-more', `<h3>くわしい記録</h3><dl>${more.rows.map(row).join('')}</dl><h3>活路の結末</h3><dl>${more.quests.map(row).join('')}</dl>`);
    }
    renderCmds([], 'list');
    // 「次へ」を続けて押しても終わらないように、先に選ばれるのは「くわしく」
    renderFoot([
      {
        label: recordOpen ? 'とじる' : 'くわしく',
        toggle: recordOpen,
        run: () => {
          recordOpen = !recordOpen;
          render();
          if (recordOpen) infoEl.querySelector('.rs-more')?.scrollIntoView({ block: 'start' });
          else window.scrollTo(0, 0);
        },
      },
      { label: 'タイトルへ', primary: true, run: onExit },
    ]);
  };

  // ---------------------------------------------------------------- 脱出（ルートを選ぶ）
  const renderEscape = (): void => {
    const s = state;
    const list = escapeRoutes(s, c);
    typeText(
      '脱出ルート',
      `${vehicleDef(s, c).name}は動く。灰見を出る道を選ぶ。\n出発すると、もう戻れない。\n\n${list
        .map((r) => `${r.route.name}：${r.open ? (r.danger ? '危険（最後の危機で敵が増える）' : '通れる') : '通れない'}\n${r.route.description}`)
        .join('\n\n')}`,
      [],
    );
    renderTiles(
      [
        ...list.map(
          (r): Tile => ({
            icon: 'road',
            key: `route:${r.route.id}`,
            label: `${r.route.name}で出る`,
            sub: [r.open ? (r.danger ? '30分・危険' : '30分') : '崩壊で通れない'],
            primary: r.open && !r.danger,
            disabled: !r.open || s.phase !== 'hub',
            run: {
              do: () => {
                if (window.confirm(`${r.route.name}で脱出しますか？（もう拠点には戻れません）`)) act({ type: 'escape', routeId: r.route.id });
              },
            },
          }),
        ),
        { label: '閉じる', sub: [], wide: true, run: { do: () => openPanel(null) } },
      ],
      2,
    );
  };

  // ---------------------------------------------------------------- 都市マップ（CITY MAP）
  // 探索の画面から切り離した専用の画面。上に日付・時刻・現在地、まん中に地図、
  // 地図のすぐ下に選んだ地点の詳しい情報と行き先のボタン、いちばん下に脱出計画（たたむ）。
  const renderMap = (): void => {
    const s = state;
    const locs = c.locations;
    const cols = Math.max(...locs.map((l) => l.map.x)) + 1;
    const rows = Math.max(...locs.map((l) => l.map.y)) + 1;
    const stages = availableQuestStages(s, c);
    const marks = areaMarks(s, c);
    const blocked = blockedEdges(s, c).map(([a, b]) => [a, b].sort().join('-'));
    if (!mapSel || mapSel === s.locationId)
      mapSel = stages.find((st) => st.stage.area !== s.locationId)?.stage.area ?? [...marks.keys()].find((id) => id !== s.locationId) ?? locs.find((l) => l.id !== s.locationId && l.kind !== 'locked')?.id ?? null;
    const sel = mapSel ? byId(c.locations, mapSel) : null;
    const cost = sel && sel.id !== s.locationId ? travelCost(s, c, sel.id) : null;
    const here = byId(c.locations, s.locationId);
    mapHeadEl.innerHTML = `<div class="mh-top"><span class="mh-title">CITY MAP</span><span>${clockLabel(s.clock)}</span></div>
      <div class="mh-here">現在地：<b>${esc(here.name)}</b></div>`;
    // 拠点へは、どこを選んでいても、ここから1回で帰れる
    const back = homeButton(s, c);
    if (back) {
      const b = cmdButton({ label: '拠点へ帰る', sub: back.sub, disabled: !back.ok, run: () => act({ type: 'travel', to: 'base' }) });
      b.classList.add('mh-home');
      b.dataset.key = 'home';
      b.insertAdjacentHTML('afterbegin', iconSvg('home'));
      mapHeadEl.appendChild(b);
    }

    const box = document.createElement('div');
    box.className = 'citymap card';
    const grid = document.createElement('div');
    grid.className = 'cm-grid';
    grid.style.setProperty('--cols', String(cols));
    grid.style.setProperty('--rows', String(rows));
    // つながり（点線）。選んだ地点までの道すじは太い実線で強調する
    const route = new Set<string>();
    const path = cost?.path ?? [];
    for (let i = 0; i + 1 < path.length; i++) route.add([path[i], path[i + 1]].sort().join('-'));
    const pos = (l: LocationDef): [number, number] => [((l.map.x + 0.5) / cols) * 100, ((l.map.y + 0.5) / rows) * 100];
    const drawn = new Set<string>();
    let lines = '';
    for (const l of locs) {
      for (const to of l.edges) {
        const key = [l.id, to].sort().join('-');
        if (drawn.has(key)) continue;
        drawn.add(key);
        const m = byId(c.locations, to);
        const [x1, y1] = pos(l);
        const [x2, y2] = pos(m);
        const open = l.kind !== 'locked' && m.kind !== 'locked' && !blocked.includes(key);
        lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${open ? 'open' : 'closed'}${route.has(key) ? ' route' : ''}" />`;
      }
    }
    grid.innerHTML = `<svg class="cm-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>`;
    for (const l of locs) {
      const [x, y] = pos(l);
      const b = document.createElement('button');
      b.type = 'button';
      const isHere = l.id === s.locationId;
      b.className = `cm-node${l.kind === 'locked' ? ' locked' : l.kind === 'base' ? ' base' : ''}${isHere ? ' here' : ''}${l.id === mapSel ? ' sel' : ''}${path.includes(l.id) && !isHere && l.id !== mapSel ? ' via' : ''}`;
      b.style.left = `${x}%`;
      b.style.top = `${y}%`;
      b.setAttribute('aria-pressed', l.id === mapSel ? 'true' : 'false');
      b.innerHTML = `<span class="cm-icon">${l.kind === 'base' ? iconSvg('home') : esc(l.map.icon)}${marks.has(l.id) ? `<b class="cm-mark">${marks.get(l.id)}</b>` : ''}</span><span class="cm-name">${esc(l.name.replace(/（.*）/, ''))}${isHere ? '（現在地）' : ''}</span>`;
      b.addEventListener('click', () => {
        mapSel = l.id;
        sfx.move();
        render();
      });
      grid.appendChild(b);
    }
    box.appendChild(grid);
    infoEl.appendChild(box);

    // 選んだ地点の詳しい情報（地図のすぐ下）
    const cmds: Cmd[] = [];
    if (sel) {
      const info = document.createElement('div');
      info.className = 'sel card';
      const r = areaRisk(s, c, sel.id);
      const risk = sel.kind === 'base' ? '—' : `${'★'.repeat(Math.min(5, r))}${'☆'.repeat(Math.max(0, 5 - r))}${r > sel.risk ? '<span class="bad">（崩壊で上昇）</span>' : ''}`;
      const selStages = stages.filter((st) => st.stage.area === sel.id);
      const status =
        sel.kind === 'locked' ? '封鎖中（P4以降で行けるようになる）' : sel.id === s.locationId ? 'ここにいる' : cost ? '' : '道がふさがれている';
      const rows: [string, string][] = [['危険度', risk]];
      if (sel.kind === 'area') rows.push(['気配', noiseText(s.areaNoise[sel.id] ?? 0)]);
      if (sel.kind === 'area') rows.push(['見つかる物', `${esc(easyFinds(s, c, sel.id).join('・'))}など`]);
      if (cost) {
        const via = cost.path.slice(1, -1).map((id) => byId(c.locations, id).name.replace(/（.*）/, ''));
        rows.push(['移動時間', `${cost.minutes}分${via.length ? `<span class="dim">（${esc(via.join('→'))} 経由）</span>` : ''}`]);
        rows.push(['絶望値', `<span class="bad">+${cost.despair}</span>`]);
        rows.push(['到着予定', clockLabel(s.clock + cost.minutes)]);
      }
      const paths = [
        ...selStages.map((st) => `<span class="bad">！</span>${st.sub ? '［寄り道］' : ''}${esc([foundTitle(s, c, st.questId), st.stage.label].filter(Boolean).join('：'))}`),
        ...openLeads(s).map((q) => byId(c.quests, q.questId)).filter((q) => q.area === sel.id).map((q) => `<span class="bad">？</span>${esc(noteLine(q.note))}`),
      ];
      rows.push(['活路', paths.join('<br>') || '<span class="dim">なし</span>']);
      info.innerHTML = `<div class="sel-name">${esc(sel.name)}${status ? `<span class="dim small">　${status}</span>` : ''}</div>
        <dl class="sel-rows">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
      infoEl.appendChild(info);
      const first = selStages.length > 0;
      for (const st of selStages) cmds.push(questCmd(st, pathCommand(st, sel.id === s.locationId)));
      if (sel.id !== s.locationId)
        cmds.push({
          label: first ? '移動だけする' : `${sel.name.replace(/（.*）/, '')}へ移動する ▶`,
          wide: !first,
          sub: cost ? `${cost.minutes}分・絶望+${cost.despair}` : undefined,
          primary: !first,
          disabled: !cost || !canManage(),
          run: () => act({ type: 'travel', to: sel.id }),
        });
    }
    // 行けるボタンは、下のメニューのすぐ上に貼りつく。閉じるのは、いちばん左のメニュー（またはEsc）
    renderCmds(cmds, 'grid');

    // 脱出計画。たたんでおき、見たいときに開く
    const plan = document.createElement('details');
    plan.className = 'plan card';
    plan.open = planOpen;
    plan.innerHTML = `<summary class="cm-head">${planHead()}</summary>${planRows(s, c).map((r) => planRowHtml(r)).join('')}`;
    plan.addEventListener('toggle', () => {
      planOpen = plan.open;
    });
    footEl.appendChild(plan);
  };

  // ---------------------------------------------------------------- 脱出計画（どこからでも向かえる）
  const planHead = (): string => `<span>${PLAN_NAME}</span><span>${planCount(state, c)}</span>`;
  /** 脱出計画の1行（地図の下の欄と共通）。detail は、見つけた活路にだけ付ける */
  const planRowHtml = (r: PlanRow, detail = ''): string => {
    if (r.area !== null) return `<div class="plan-row"><span class="box">？</span><span><b>${esc(r.area)}</b><div class="small">${esc(r.text)}</div></span></div>`;
    const name = !r.quest ? esc(r.text) : `<b>${esc(r.text)}</b><span class="dim">（${esc(r.part ?? '')}）</span>`;
    return `<div class="plan-row${r.done ? ' done' : ''}"><span class="box">${r.done ? '☑' : '☐'}</span><span>${name}${detail}</span></div>`;
  };
  /** 見つけた活路の、今やること・寄り道・手がかり */
  const planDetail = (qs: QuestState): string => {
    const s = state;
    const qd = byId(c.quests, qs.questId);
    const main = currentMainStage(c, qs);
    const sub = currentSubStage(c, qs);
    const ending = qs.endingId ? qd.endings.find((x) => x.id === qs.endingId) : undefined;
    const now = qs.done
      ? `結末：${esc(ending?.title ?? '')}`
      : `今やること：${main ? [...currentSideStages(s, c, qs), main].map((st) => `${esc(st.label)}（${esc(byId(c.locations, st.area).name)}）`).join('／') : '—'}`;
    const notes = qs.done ? [] : clueNotes(s, c, qs.questId);
    const subLine =
      qs.sub === 'hidden' || !qd.sub
        ? ''
        : `<div class="dim small">寄り道「${esc(qd.sub.title)}」：${
            { active: sub ? `${esc(sub.label)}（${esc(byId(c.locations, sub.area).name)}）／見返り：${esc(qd.sub.rewardText)}` : '途中', done: '果たした', expired: '果たせなかった' }[qs.sub]
          }</div>`;
    return `<div class="small">${now}</div>${subLine}${notes.length ? cluesHtml(notes) : ''}`;
  };
  const renderQuest = (): void => {
    const s = state;
    const stages = availableQuestStages(s, c);
    typeText('', `部品を${c.parts.length}つ集めて、車を直す。\n${stages.length ? '行き先を選ぶと、今いる場所から現地へ向かう。' : openLeads(s).length ? '「？」の場所で、活路を探す。' : ''}`.trim(), []);
    infoEl.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'plan card';
    box.innerHTML = `<div class="cm-head">${planHead()}</div>${planRows(s, c)
      .map((r) => planRowHtml(r, r.quest && r.found ? planDetail(r.quest) : ''))
      .join('')}`;
    infoEl.appendChild(box);
    // 行き先を先に、部品の一覧はその下に
    renderTiles(
      stages.map((st): Tile => {
        const q = questCmd(st);
        return { icon: 'flag', key: `path:${st.questId}:${st.stage.id}`, label: q.label, sub: (q.sub ?? '').split('・活路を').map((x, i) => (i ? `活路を${x}` : x)), primary: !!q.primary, disabled: !!q.disabled, wide: true, run: { do: q.run } };
      }),
      2,
    );
    renderFoot([{ label: '閉じる', run: () => openPanel(null) }]);
  };

  // ---------------------------------------------------------------- 人物（本人・仲間）
  /** 人物画面の見出しタブと、開いている折りたたみ（描き直しても保つ） */
  const personTabButtons = (): HTMLElement => {
    const row = document.createElement('div');
    row.className = 'pv-tabs';
    row.setAttribute('role', 'tablist');
    for (const [id, label] of [
      ['self', '本人'],
      ['mates', '仲間'],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `pv-btn pv-tab${personTab === id ? ' on' : ''}`;
      b.dataset.key = `tab:${id}`;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', personTab === id ? 'true' : 'false');
      b.textContent = label;
      b.addEventListener('click', () => {
        if (personTab === id) return;
        sfx.move();
        personTab = id;
        render();
        window.scrollTo(0, 0);
      });
      row.appendChild(b);
    }
    return row;
  };

  /** 折りたたみ：押すと中身が出る（▼／▲）。中身はボタンのすぐ下 */
  const foldHtml = (key: string, title: string, body: string, cls = ''): string => {
    const open = personOpen.has(key);
    return `<div class="pv-fold${cls ? ` ${cls}` : ''}${open ? ' open' : ''}"><button type="button" class="pv-btn pv-more" data-key="fold:${key}" data-fold="${key}" aria-expanded="${open}"><span>${title}</span><span class="pv-arrow" aria-hidden="true">${open ? '▲' : '▼'}</span></button>${
      open ? `<div class="pv-fold-body">${body}</div>` : ''
    }</div>`;
  };
  const bindFolds = (root: HTMLElement): void => {
    root.querySelectorAll<HTMLButtonElement>('button[data-fold]').forEach((b) =>
      b.addEventListener('click', () => {
        const k = b.dataset.fold ?? '';
        if (personOpen.has(k)) personOpen.delete(k);
        else personOpen.add(k);
        sfx.move();
        render();
      }),
    );
  };

  const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');

  const renderPerson = (): void => {
    eqHeadEl.innerHTML = `<span class="eh-brand">ROADKILL</span><span class="eh-title">人物</span>`;
    infoEl.appendChild(personTabButtons());
    if (personTab === 'self') renderSelf();
    else renderMates();
    bindFolds(infoEl);
    cmdsEl.innerHTML = '';
    cmdsEl.className = 'cmds list';
  };

  const renderSelf = (): void => {
    const s = state;
    const p = s.player;
    const ch = byId(c.characters, p.characterId);
    const set = ch.traitSets.find((t) => t.id === p.traitSetId);
    const next = nextLevelXp(p.level);
    const hpMax = maxHp(s, c);
    const face = closeFaceUrl(p.characterId);
    const vital = (label: string, now: number, max: number, accent = false): string =>
      `<div class="pv-vital"><div class="pv-vital-label">${label}</div><div class="pv-vital-num"><b>${now}</b>/${max}</div><div class="bar${accent ? ` accent${despairStage(now) >= 3 ? ' hot' : ''}` : ''}"><i style="width:${Math.max(0, Math.min(100, (now / max) * 100))}%"></i></div></div>`;

    // 顔・名前・年齢と職業・レベル・経験値／体力・精神・絶望
    const prof = document.createElement('section');
    prof.className = 'pv-profile card';
    prof.innerHTML = `<div class="pv-top">${face ? `<img class="pv-face" src="${face}" alt="${esc(ch.name)}" width="96" height="96">` : ''}<div class="pv-id">
        <div class="pv-name">${esc(ch.name)}</div>
        ${kanaHtml(ch)}
        <div class="pv-job">${ch.age}歳／${esc(ch.job)}</div>
        <div class="pv-lv">Lv <b>${p.level}</b>${p.pendingLevelUps ? '<span class="pv-up">↑ 特性を選べる</span>' : ''}</div>
        <div class="pv-xp">経験値 ${p.xp}/${next}</div>
        <div class="bar"><i style="width:${Math.max(0, Math.min(100, (p.xp / next) * 100))}%"></i></div>
        <div class="pv-xp dim">次のレベルまで ${Math.max(0, next - p.xp)}</div>
      </div></div>
      <div class="pv-vitals">${vital('体力', p.hp, hpMax)}${vital('精神', p.mind, p.mindMax)}${vital('絶望', s.despair, 100, true)}</div>`;
    infoEl.appendChild(prof);

    // 能力値（2列×3段）。大きい数字は装備を足した値。判定の補正は別の行に
    const statSec = section('能力値', 'pv-stats');
    const grid = document.createElement('div');
    grid.className = 'pv-stat-grid';
    for (const st of STATS) {
      const eff = effectiveStat(s, c, st);
      const gear = eff - p.stats[st];
      const mod = checkMod(s, c, st) - eff;
      const notes = [
        gear ? `<span>装備 ${signed(gear)}</span>` : '',
        mod ? `<span class="${mod < 0 ? 'bad' : ''}">判定 ${signed(mod)}</span>` : '',
      ].join('');
      grid.insertAdjacentHTML(
        'beforeend',
        `<div class="pv-stat"><div class="pv-stat-name">${STAT_NAME[st]}${notes ? `<div class="pv-stat-notes">${notes}</div>` : ''}</div><div class="pv-stat-val">${eff}</div></div>`,
      );
    }
    statSec.appendChild(grid);
    infoEl.appendChild(statSec);

    // 特性（はじめから持っている特性と、レベルアップで身につけた特性）
    const traitSec = section('特性', 'pv-traits');
    const traitRow = (tag: string, name: string, desc: string): string =>
      `<div class="pv-trait"><div class="pv-trait-name"><span class="pv-tag">${tag}</span>${esc(name)}</div><div class="pv-trait-desc">${esc(desc)}</div></div>`;
    let traits = set ? traitRow('固有', set.name, (set.description.split('\n')[0] ?? '')) : '';
    for (const id of p.levelTraits) {
      const d = byId(c.levelTraits, id);
      traits += traitRow('習得', d.name, d.description);
    }
    if (!p.levelTraits.length) traits += '<div class="pv-trait dim small">レベルが上がると、特性を身につけられる。</div>';
    traitSec.insertAdjacentHTML('beforeend', traits);
    infoEl.appendChild(traitSec);

    // 状態（感染は赤で強調。ほかの状態異常は影響と治し方）
    const condSec = section(`状態 ${p.conditions.length}/4`, 'pv-conds');
    let html = '';
    if (p.infection !== null) {
      const st = infectionStage(s);
      const stage = { none: '', latent: '潜伏', fever: '発熱', late: '末期' }[st];
      const stopped = p.suppressedUntil > s.clock;
      const effect = { none: '', latent: '影響なし', fever: '判定−1・残響の解読+1', late: '判定−2・不意打ちを受けにくい・仲間の信頼が1時間ごとに下がる' }[st];
      html += `<div class="pv-infect"><div class="pv-infect-head"><b>感染 ${p.infection}%</b><span>${stage}${stopped ? '・抑制中' : ''}</span></div>
        <div class="bar accent hot"><i style="width:${Math.min(100, p.infection)}%"></i></div></div>`;
      html += foldHtml(
        'infection',
        '感染の詳しいこと',
        `<p>いまの影響：${effect}</p><p>1時間ごとに+5。100で発症する（敗北）。</p><p>抑制薬で6時間止められる。効いていないあいだは、拠点で休めない。${stopped ? `いまは ${clockText(p.suppressedUntil)} まで止まっている。` : ''}</p><p class="dim">60%から発熱（判定−1・残響の解読+1）、80%から末期（判定−2）。</p>`,
      );
    } else {
      html += '<div class="pv-clean">感染：なし</div>';
    }
    const others: string[] = p.conditions.map((x) => {
      const d = byId(c.conditions, x.id);
      return `<div class="pv-cond"><div class="pv-cond-name">${esc(d.name)}</div><div>影響：${esc(d.description)}</div><div class="dim">治し方：${esc(cureText(c, x.id))}</div></div>`;
    });
    if (p.fatigue > 0) others.push(`<div class="pv-cond"><div class="pv-cond-name">疲労${p.fatigue}</div><div>影響：すべての判定−${p.fatigue}</div><div class="dim">治し方：休む</div></div>`);
    if (shaken(s)) others.push(`<div class="pv-cond"><div class="pv-cond-name">動揺</div><div>影響：判定−${shaken(s)}（精神力${SHAKEN_AT[0]}以下で−1、${SHAKEN_AT[1]}以下で−2）</div><div class="dim">治し方：精神力を${SHAKEN_AT[0] + 1}以上に戻す</div></div>`);
    html += others.length ? others.join('') : '<div class="pv-none">そのほかの状態異常：なし</div>';
    const meal = activeMeal(s, c);
    if (meal && p.meal) html += `<div class="pv-cond"><div class="pv-cond-name">${mealText(meal)}</div><div>効き目：${mealEffectText(meal)}</div><div class="dim">しばらく効く料理は、1つだけ効く。</div></div>`;
    condSec.insertAdjacentHTML('beforeend', html);
    infoEl.appendChild(condSec);

    // 折りたたみ：プロフィールと判定のしくみ
    const folds = document.createElement('div');
    folds.className = 'pv-folds';
    const night = nightPenalty(s, c);
    const now: string[] = [];
    if (p.fatigue > 0) now.push(`疲労 −${p.fatigue}`);
    if (night > 0) now.push(`夜 −${night}`);
    if (shaken(s)) now.push(`動揺 −${shaken(s)}`);
    if (infectionCheckMod(s)) now.push(`感染 ${signed(infectionCheckMod(s))}`);
    folds.innerHTML =
      foldHtml('profile', '人物プロフィール', quoteHtml(ch) + profileHtml(ch)) +
      foldHtml(
        'rules',
        '判定のしくみ',
        `<p>10面サイコロ＋能力値が、目標値（ふつう11・難しい14・とても難しい17）以上で成功。出目1は必ず失敗。</p>
         <p>能力値の大きい数字は、装備の分を足した値。「判定」の行は、状態・疲労・夜・動揺・感染・特性・仲間による増減で、判定のときにさらに足される。</p>
         <p>いま全部の判定にかかっているもの：${now.length ? now.join('・') : 'なし'}</p>`,
      );
    infoEl.appendChild(folds);
  };

  const renderMates = (): void => {
    const s = state;
    const seats = byId(c.vehicles, s.vehicleId).seats;
    const head = document.createElement('div');
    head.className = 'pv-mates-head';
    head.innerHTML = `<span>同行 <b>${presentCompanions(s).length}</b>/${seats}</span><span class="dim">出会った ${s.companions.length}人</span>`;
    infoEl.appendChild(head);
    if (s.companions.length === 0) {
      infoEl.insertAdjacentHTML('beforeend', '<div class="pv-mate card"><p class="dim">まだいない。街のどこかで、生き残った人に出会えるかもしれない。</p></div>');
      return;
    }
    const STATUS = { with: '同行中', bitten: '噛まれている', left: '去った', lost: '感染して去った' } as const;
    for (const x of s.companions) {
      const def = companionDef(c, x.id);
      const here = x.status === 'with' || x.status === 'bitten';
      const skillOn = here && x.trust >= def.skillTrust;
      const face = closeFaceUrl(x.id);
      const card = document.createElement('section');
      card.className = `pv-mate card${here ? '' : ' gone'}`;
      const meter = (label: string, v: number, note: string, accent = false): string =>
        `<div class="pv-meter"><span class="pv-meter-label">${label}</span><div class="bar${accent ? ' accent' : ''}"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></div><span class="pv-meter-num">${v}${note}</span></div>`;
      const ability = here
        ? `<dl class="pv-abil">
            <dt>同行の効果</dt><dd>${esc(def.buffText)}</dd>
            <dt>専用の力</dt><dd${skillOn ? '' : ' class="dim"'}>${esc(def.skillText)}${skillOn ? '' : `（信頼${def.skillTrust}以上で働く）`}</dd>
            <dt>戦闘で頼む</dt><dd>${
              def.request
                ? `${esc(def.request.label)}（4AP・成功${askPercent(x)}%${def.request.biteChance > 0 ? `・噛まれるおそれ${Math.round(def.request.biteChance * 100)}%` : ''}）${x.fear >= ASK_REFUSE_FEAR ? '<span class="bad">　いまは怖がって動けない</span>' : ''}`
                : '<span class="dim">頼めない（守る相手）</span>'
            }</dd>
          </dl>`
        : '';
      card.innerHTML = `<div class="pv-mate-top">${face ? `<img class="pv-mate-face" src="${face}" alt="${esc(def.fullName)}" width="96" height="96">` : ''}<div class="pv-mate-id">
          <div class="pv-mate-name">${esc(def.fullName)}</div>
          <div class="pv-job">${def.age}歳／${esc(def.role)}</div>
          <div class="pv-state${x.status === 'with' ? '' : x.status === 'bitten' ? ' danger' : ' off'}">${STATUS[x.status]}${x.status === 'bitten' ? '（数時間で去る）' : ''}</div>
          ${here ? meter('信頼', x.trust, '') + meter('恐怖', x.fear, x.warned ? ' 去りそう' : '', true) : ''}
        </div></div>${ability}${foldHtml(`mate:${x.id}`, 'プロフィール', `<p>${esc(def.profile)}</p>`, 'pv-fold-in')}`;
      infoEl.appendChild(card);
    }
  };

  // ---------------------------------------------------------------- 装備（持ち物・素材）
  const pick = (kind: PickKind, key: string | number): void => {
    // 装備画面では、選んでいるマスをもう一度押すと選ぶのをやめる
    picked = panel === 'equip' && picked?.kind === kind && picked.key === key ? null : { kind, key };
    equipNote = null;
    render();
  };

  /** 選んだものの説明と、できる操作（装備画面・物置で共通） */
  const pickedInfo = (): { title: string; desc: string; icon: string; cmds: Cmd[] } | null => {
    const s = state;
    if (!picked) return null;
    const manage = canManage();
    const note = manage ? '' : '探索中・拠点でだけ使える';
    const cmds: Cmd[] = [];
    if (picked.kind === 'inv' || picked.kind === 'store') {
      const list = picked.kind === 'inv' ? s.inventory : s.base.storage;
      const idx = picked.key as number;
      const e = list[idx];
      if (!e) return null;
      const def = byId(c.items, e.itemId);
      const title = `${def.name}${e.qty > 1 ? ` ×${e.qty}` : ''}${e.durability !== undefined ? `（耐久${e.durability}）` : ''}`;
      let desc = itemDesc(def) + swapText(activeMeal(s, c), def.use?.meal);
      if (picked.kind === 'store') cmds.push({ label: '持ち物に出す', sub: s.inventory.length >= INV_SLOTS ? '持ち物がいっぱい' : undefined, disabled: s.inventory.length >= INV_SLOTS, run: () => act({ type: 'withdraw', index: idx }) });
      else {
        if (['weapon', 'armor', 'accessory'].includes(def.category)) cmds.push({ label: '装備する', sub: note, primary: true, disabled: !manage, run: () => act({ type: 'equip', index: idx }) });
        if (def.use) cmds.push({ label: '使う', sub: note, primary: true, disabled: !manage, run: () => act({ type: 'useItem', index: idx }) });
        // 活路の鍵になる物は、その部品を手に入れるまで手放せない（終わったら、捨てても預けてもよい）
        const needed = neededForQuest(s, c, def.id);
        if (s.phase === 'hub' && !(needed && def.category === 'key'))
          cmds.push({ label: '物置に預ける', sub: s.base.storage.length >= STORAGE_SLOTS ? '物置がいっぱい' : undefined, disabled: s.base.storage.length >= STORAGE_SLOTS, run: () => act({ type: 'deposit', index: idx }) });
        if (!needed) cmds.push({ label: '捨てる', sub: note, disabled: !manage, run: () => act({ type: 'dropItem', index: idx }) });
        else desc += '（脱出に関わる大事な物。その部品を手に入れるまで捨てられない）';
        if (!needed && def.category === 'key') desc += '（もう役目は終えた。手放してもいい）';
      }
      return { title, desc, icon: itemIconUrl(def.id, def.category), cmds };
    }
    if (picked.kind === 'eq') {
      const slot = picked.key as EquipSlot;
      const e = s.equipment[slot];
      if (!e) return null;
      const def = byId(c.items, e.itemId);
      const full = s.inventory.length >= INV_SLOTS;
      cmds.push({ label: '外す', sub: !manage ? note : full ? '持ち物がいっぱい' : undefined, disabled: !manage || full, run: () => act({ type: 'unequip', slot }) });
      return { title: `［装備中］${def.name}${e.durability !== undefined ? `（耐久${e.durability}）` : ''}`, desc: itemDesc(def), icon: itemIconUrl(def.id, def.category), cmds };
    }
    if (picked.kind === 'slot') {
      // 空いた装備の欄：装備できる持ち物を並べる（持ち物のマスにも印をつける）
      const slot = picked.key as EquipSlot;
      s.inventory.forEach((e, i) => {
        const def = byId(c.items, e.itemId);
        if (def.category === slot) cmds.push({ label: `装備する：${def.name}`, sub: note, primary: true, disabled: !manage, run: () => act({ type: 'equip', index: i }) });
      });
      return { title: `${SLOT_NAME[slot]}：なし`, desc: cmds.length ? '印のついた持ち物を装備できる。' : `持ち物に、${SLOT_NAME[slot]}として装備できる物がない。`, icon: '', cmds };
    }
    const id = picked.key as string;
    return {
      title: `［素材］${byId(c.materials, id).name} ×${s.materials[id] ?? 0}`,
      desc: `素材袋（最大${byId(c.materials, id).stackLimit}）。作業台の工作に使う。`,
      icon: materialIconUrl(id),
      cmds: [{ label: '1つ捨てる', sub: note, disabled: !manage, run: () => act({ type: 'dropMaterial', materialId: id }) }],
    };
  };

  // ---------------------------------------------------------------- 装備（専用の画面：装備中3つ・持ち物8マス・素材袋・下に詳しい欄）
  /** 装備の効果のまとめ（武器のAP、装備による能力値の上乗せ） */
  const equipSummary = (): string[] => {
    const s = state;
    const parts: string[] = [];
    const w = s.equipment.weapon ? byId(c.items, s.equipment.weapon.itemId).weapon : undefined;
    parts.push(w ? weaponWeightText(w) : `素手・${weaponWeightText(UNARMED)}`);
    const bonus: Partial<Record<Stat, number>> = {};
    for (const slot of SLOTS) {
      const e = s.equipment[slot];
      const sb = e ? byId(c.items, e.itemId).statBonus : undefined;
      for (const st of STATS) if (sb?.[st]) bonus[st] = (bonus[st] ?? 0) + (sb[st] ?? 0);
    }
    for (const st of STATS) if (bonus[st]) parts.push(`${STAT_NAME[st]}${(bonus[st] ?? 0) > 0 ? '+' : ''}${bonus[st]}`);
    return parts;
  };

  const slotButton = (key: string, cls: string, inner: string, label: string, onClick: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `slot ${cls}${picked && `${picked.kind}:${picked.key}` === key ? ' selected' : ''}`;
    b.dataset.key = key;
    b.setAttribute('aria-label', label);
    b.setAttribute('aria-pressed', picked && `${picked.kind}:${picked.key}` === key ? 'true' : 'false');
    b.innerHTML = inner;
    b.addEventListener('click', () => {
      sfx.move();
      onClick();
    });
    return b;
  };
  const section = (title: string, cls: string): HTMLElement => {
    const sec = document.createElement('section');
    sec.className = `eq-sec card ${cls}`;
    sec.innerHTML = `<h3 class="eq-tab">${title}</h3>`;
    return sec;
  };

  const renderEquip = (): void => {
    const s = state;
    const p = s.player;
    eqHeadEl.innerHTML = `<span class="eh-brand">ROADKILL</span><span class="eh-vitals">体力 ${p.hp}/${maxHp(s, c)}　精神 ${p.mind}/${p.mindMax}</span><span class="eh-title">装備</span>`;
    // 選んでいたものがなくなった（使い切った・捨てた）ら、選ぶのをやめる
    if (picked && picked.kind !== 'slot' && !pickedInfo()) picked = null;

    // 装備中（横3列）
    const eqSec = section('装備中', 'eq-equipped');
    const row = document.createElement('div');
    row.className = 'eq-row';
    for (const slot of SLOTS) {
      const e = s.equipment[slot];
      const def = e ? byId(c.items, e.itemId) : null;
      const inner = `<span class="slot-band">${SLOT_NAME[slot]}</span>${
        def ? `<img class="slot-icon" src="${itemIconUrl(def.id, def.category)}" alt="">` : `<span class="slot-icon empty-icon"></span>`
      }<span class="slot-name">${def ? esc(def.name) : 'なし'}</span>${e?.durability !== undefined ? `<span class="slot-sub">耐久 ${e.durability}</span>` : ''}`;
      row.appendChild(
        slotButton(e ? `eq:${slot}` : `slot:${slot}`, `eq-slot${def ? '' : ' none'}`, inner, `${SLOT_NAME[slot]}：${def?.name ?? 'なし'}`, () => (e ? pick('eq', slot) : pick('slot', slot))),
      );
    }
    eqSec.appendChild(row);
    eqSec.insertAdjacentHTML('beforeend', `<div class="eq-summary">${equipSummary().map((x) => `<span>${esc(x)}</span>`).join('　')}</div>`);
    infoEl.appendChild(eqSec);

    // 所持品（4列×2段の8マス）。空いた装備の欄を選んでいるときは、装備できる物に印
    const want = picked?.kind === 'slot' ? (picked.key as string) : null;
    const invSec = section(`所持品 ${s.inventory.length}/${INV_SLOTS}`, 'eq-inv');
    const grid = document.createElement('div');
    grid.className = 'inv-grid';
    // 大事な物は、いっぱいでも持つので、8マスを超えることがある
    for (let i = 0; i < Math.max(INV_SLOTS, s.inventory.length); i++) {
      const e = s.inventory[i];
      if (!e) {
        grid.insertAdjacentHTML('beforeend', '<div class="slot inv-slot vacant" aria-hidden="true"><span class="slot-icon empty-icon"></span><span class="slot-name">空き</span></div>');
        continue;
      }
      const def = byId(c.items, e.itemId);
      const inner = `<img class="slot-icon" src="${itemIconUrl(def.id, def.category)}" alt=""><span class="slot-name">${esc(def.name)}${e.qty > 1 ? ` ×${e.qty}` : ''}</span>${
        e.durability !== undefined ? `<span class="slot-sub">耐久 ${e.durability}</span>` : def.category === 'key' ? '<span class="slot-sub">大事な物</span>' : ''
      }${want && def.category === want ? '<b class="slot-mark">装備できる</b>' : ''}`;
      grid.appendChild(slotButton(`inv:${i}`, `inv-slot${want && def.category === want ? ' candidate' : ''}`, inner, `${def.name}${e.qty > 1 ? ` ${e.qty}個` : ''}`, () => pick('inv', i)));
    }
    invSec.appendChild(grid);
    infoEl.appendChild(invSec);

    // 素材袋（所持品とは別。持っている素材だけ）
    const matSec = section('素材袋', 'eq-mats');
    const owned = c.materials.filter((m) => (s.materials[m.id] ?? 0) > 0);
    if (!owned.length) matSec.insertAdjacentHTML('beforeend', '<p class="dim small eq-none">素材はない。探索で見つかる。</p>');
    else {
      const list = document.createElement('div');
      list.className = 'mat-grid';
      for (const m of owned)
        list.appendChild(
          slotButton(`mat:${m.id}`, 'mat-slot', `<img class="mat-icon" src="${materialIconUrl(m.id)}" alt=""><span class="slot-name">${esc(m.name)}</span><span class="mat-qty">×${s.materials[m.id] ?? 0}</span>`, `${m.name} ${s.materials[m.id] ?? 0}個`, () =>
            pick('mat', m.id),
          ),
        );
      matSec.appendChild(list);
    }
    infoEl.appendChild(matSec);

    // 下の詳しい欄（画面の下に固定）
    const info = pickedInfo();
    const box = document.createElement('div');
    box.className = 'eq-detail card';
    const noteHtml = equipNote
      ? `<div class="eq-note">${esc(equipNote.text)}${equipNote.changes.map((ch) => `<span class="${changeTone(ch)}">・${esc(ch)}</span>`).join('')}</div>`
      : '';
    if (info) {
      box.innerHTML = `${noteHtml}<div class="eq-detail-body">${info.icon ? `<img class="detail-icon" src="${info.icon}" alt="">` : '<span class="detail-icon empty-icon"></span>'}<div class="detail-text"><div class="detail-name">${esc(info.title)}</div><div class="detail-desc">${esc(info.desc)}</div></div></div>`;
    } else {
      box.innerHTML = `${noteHtml}<div class="detail-hint">アイテムをタップすると、説明と操作が出る。空いた装備の欄をタップすると、装備できる物が分かる。</div>`;
    }
    if (info) {
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'eq-close';
      x.setAttribute('aria-label', '説明を閉じる');
      x.textContent = '×';
      x.addEventListener('click', () => ((picked = null), (equipNote = null), render()));
      box.appendChild(x);
    }
    footEl.appendChild(box);
    if (info?.cmds.length) {
      const actions = document.createElement('div');
      actions.className = 'foot-cmds eq-actions';
      for (const cmd of info.cmds) actions.appendChild(cmdButton(cmd));
      box.appendChild(actions);
    }
    cmdsEl.innerHTML = '';
    cmdsEl.className = 'cmds list';
  };

  /** 物置で選んだもの（リストの形のまま） */
  const renderPicked = (): void => {
    const info = pickedInfo();
    const back: Cmd = { label: 'やめる', primary: true, run: () => ((picked = null), render()) };
    if (!info) return back.run();
    const t = document.createElement('div');
    t.className = 'picked card';
    t.textContent = `${info.title}：${info.desc}`;
    infoEl.appendChild(t);
    renderCmds([...info.cmds.map((x) => ({ ...x, primary: false })), back], 'list');
  };

  const renderStorage = (): void => {
    const s = state;
    typeText('', panelNote?.text || c.text.safehouse.screens.storage, panelNote?.changes ?? []);
    skipTyping();
    if (picked) {
      renderPicked();
      return;
    }
    const cmds: Cmd[] = [];
    const rows = (list: InvEntry[], from: 'store' | 'inv', head: string): void =>
      list.forEach((e, i) => {
        const def = byId(c.items, e.itemId);
        cmds.push({
          label: `${def.name}${e.qty > 1 ? ` ×${e.qty}` : ''}`,
          key: `${from}:${i}`,
          img: itemIconUrl(def.id, def.category),
          tag: from === 'store' ? '出す' : '預ける',
          sub: itemDesc(def),
          ...(i ? {} : { head }),
          run: () => pick(from, i),
        });
      });
    rows(s.base.storage, 'store', `物置 ${s.base.storage.length}/${STORAGE_SLOTS}`);
    rows(s.inventory, 'inv', `持ち物 ${s.inventory.length}/${INV_SLOTS}`);
    renderCmds(cmds, 'list');
    renderFoot([{ label: 'もどる', primary: true, run: () => openPanel(null) }]);
  };

  /** 作業台・台所の料理・ガレージの「車の改造」 */
  const renderCraft = (kind: 'craft' | 'kitchen' | 'modify'): void => {
    const s = state;
    const mod = kind === 'modify';
    const cook = kind === 'kitchen';
    const scr = c.text.safehouse.screens;
    typeText('', panelNote?.text || (mod ? scr.modify : cook ? scr.kitchen : scr.workbench), panelNote?.changes ?? []);
    skipTyping();
    const box = document.createElement('div');
    box.className = 'panel card';
    box.innerHTML = `${mod ? `<p>${modsHtml()}</p>` : ''}<h3>素材袋</h3><p>${c.materials.map((m) => `${m.name}${s.materials[m.id] ?? 0}`).join('　')}</p>${
      kind === 'craft' && (s.base.installed ?? []).length ? `<h3>拠点のしかけ</h3><p>${esc((s.base.installed ?? []).map((id) => byId(c.items, id).name).join('・'))}</p>` : ''
    }${kind === 'craft' && s.knownRecipes.some((x) => isModRecipe(c, x)) ? '<p class="dim">車の改造は、ガレージでできる。</p>' : ''}`;
    infoEl.appendChild(box);
    const cmds: Cmd[] = s.knownRecipes
      .filter((rid) => isModRecipe(c, rid) === mod && !!byId(c.recipes, rid).kitchen === cook)
      .map((rid) => {
        const r = byId(c.recipes, rid);
        const ok = canCraft(s, c, rid);
        const cost = craftCost(s, c, r.id);
        const short = cost.filter((m) => (s.materials[m.materialId] ?? 0) < m.qty);
        // 要る数（持っている数）。足りない素材は、白黒を反転させる
        const need = cost.map((m) => `<span class="need${short.includes(m) ? ' lack' : ''}">${esc(byId(c.materials, m.materialId).name)}${m.qty}（${s.materials[m.materialId] ?? 0}）</span>`).join('');
        const item = byId(c.items, r.resultItemId);
        const minutes = craftMinutes(s, c, rid);
        const time = minutes ? `${minutes}分` : '0分';
        return {
          label: r.name,
          key: `make:${rid}`,
          img: itemIconUrl(item.id, item.category),
          tag: cook || mod ? time : `${r.category}・${time}`,
          sub: r.description,
          lines: [
            need,
            // 作れないわけ。足りない素材には、見つかりやすい場所を添える
            ...(ok.ok ? [] : short.length ? short.map((m) => esc(`${byId(c.materials, m.materialId).name}が見つかりやすい場所：${whereToFind(s, c, m.materialId).join('・')}`)) : [esc(ok.reason ?? '')]),
          ],
          disabled: !ok.ok || s.phase !== 'hub',
          run: () => act({ type: 'craft', recipeId: rid }),
        };
      });
    const first = cmds[0];
    if (first) first.head = mod ? '取り付ける' : '作る';
    // いま効いている料理があれば、入れかわることを知らせる
    const now = activeMeal(s, c);
    // 持っている料理は、台所でそのまま食べられる
    let eatHead = '食べる';
    if (cook)
      s.inventory.forEach((e, i) => {
        const def = byId(c.items, e.itemId);
        if (!def.dish) return;
        cmds.push({
          label: `${def.name}${e.qty > 1 ? ` ×${e.qty}` : ''}`,
          key: `eat:${i}`,
          img: itemIconUrl(def.id, def.category),
          tag: '食べる',
          sub: `${def.description}${swapText(now, def.use?.meal)}`,
          ...(eatHead ? { head: eatHead } : {}),
          run: () => act({ type: 'useItem', index: i }),
        });
        eatHead = '';
      });
    renderCmds(cmds, 'list');
    renderFoot([{ label: 'もどる', primary: true, run: () => openPanel(null) }]);
  };

  // ---------------------------------------------------------------- 記録（専用の画面：灰見市の全景・いまの崩壊・記録・真相・エコーズ）
  /** 折りたたまずに出す、新しい出来事の数 */
  const LOG_SHOWN = 6;
  const renderRecord = (): void => {
    const s = state;
    eqHeadEl.innerHTML = `<span class="eh-brand">ROADKILL</span><span class="eh-vitals">${clockLabel(s.clock)}</span><span class="eh-title">記録</span>`;

    const fallen = section(`街の崩壊 ${s.worldChanges.length}/${c.worldChanges.length}`, 'rec-fall');
    const cal = byId(c.calamities, s.calamityId);
    const row = (tag: string, name: string, text: string, cls = ''): string =>
      `<div class="rec-item${cls}"><div class="rec-name"><span class="rec-tag">${tag}</span>${esc(name)}</div><div>${esc(text).replaceAll('\n', '<br>')}</div></div>`;
    fallen.insertAdjacentHTML(
      'beforeend',
      row('災厄', cal.name, cal.summary) +
        (s.worldChanges.length
          ? s.worldChanges.map((id) => byId(c.worldChanges, id)).map((w) => row('崩壊', w.name, w.description, ' fall')).join('')
          : '<p class="dim rec-none">まだ何も壊れていない。絶望が深まると、街は少しずつ崩れていく。</p>'),
    );
    infoEl.appendChild(fallen);

    const logSec = section('記録', 'rec-log');
    const lines = [...s.log].reverse();
    const list = (xs: string[]): string => `<ul class="rec-lines">${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    logSec.insertAdjacentHTML(
      'beforeend',
      lines.length
        ? list(lines.slice(0, LOG_SHOWN)) + (lines.length > LOG_SHOWN ? foldHtml('rec-log', `前の記録（${lines.length - LOG_SHOWN}件）`, list(lines.slice(LOG_SHOWN)), 'pv-fold-in') : '')
        : '<p class="dim rec-none">記録はまだない。</p>',
    );
    infoEl.appendChild(logSec);

    const truth = section(`真相の断片 ${knownFragments(s).length}/${c.fragments.length}`, 'rec-truth');
    truth.insertAdjacentHTML(
      'beforeend',
      s.fragments.length
        ? s.fragments
            .map((id) => byId(c.fragments, id))
            .map((f) => `<div class="rec-item"><div class="rec-name">${esc(f.title)}</div><div>${esc(f.text).replaceAll('\n', '<br>')}</div></div>`)
            .join('')
        : '<p class="dim rec-none">このランでは、まだ見つけていない。</p>',
    );
    infoEl.appendChild(truth);

    const decoded = s.decoded.map((id) => byId(c.enemies, id)).flatMap((e) => (e.echo ? [{ id: e.id, name: e.epithet ? `${e.epithet}（${e.narration.who}）` : e.name, echo: e.echo }] : []));
    const echo = section(`エコーズの正体 ${decoded.length}種`, 'rec-echo');
    echo.insertAdjacentHTML(
      'beforeend',
      decoded.length
        ? `<div class="pv-folds">${decoded
            .map((e) =>
              foldHtml(
                `rec-${e.id}`,
                esc(e.name),
                `<p>「${esc(echoText(s, c, e.echo.speech.meet[0] ?? ''))}」</p><p>${esc(e.echo.revealText).replaceAll('\n', '<br>')}</p><p class="dim">${esc(e.echo.lifeRecord)}</p>`,
                'pv-fold-in',
              ),
            )
            .join('')}</div>`
        : '<p class="dim rec-none">戦闘中の「観察する」や探索で、残響を解読できる。</p>',
    );
    infoEl.appendChild(echo);
    bindFolds(infoEl);
    cmdsEl.innerHTML = '';
    cmdsEl.className = 'cmds list';
  };

  // ---------------------------------------------------------------- 下のタブ（拠点か現在地・地図・装備・人物・記録）
  const renderTabs = (): void => {
    tabsEl.innerHTML = '';
    const ingame = !['prologue', 'result'].includes(state.phase);
    // 専用の画面では「もどる」だけにする
    tabsEl.hidden = !ingame || screenEl.dataset.view === 'act';
    // いちばん左は、いまいる場所の画面。帰る操作ではないので、時間は進まない
    const atBase = state.locationId === 'base';
    const tabs: { id: Panel; icon: CmdIcon; label: string }[] = [
      { id: null, icon: atBase ? 'home' : 'pin', label: atBase ? '拠点' : '現在地' },
      { id: 'map', icon: 'map', label: '地図' },
      { id: 'equip', icon: 'bag', label: '装備' },
      { id: 'person', icon: 'person', label: '人物' },
      { id: 'record', icon: 'book', label: '記録' },
    ];
    for (const t of tabs) {
      const b = document.createElement('button');
      b.type = 'button';
      const active = panel === t.id || (t.id === null && (panel === null || ROOM_PANELS.includes(panel)));
      b.className = `tab${active ? ' active' : ''}`;
      b.innerHTML = `${iconSvg(t.icon)}<span>${t.label}</span>`;
      b.addEventListener('click', () => {
        if (t.id !== null && panel !== t.id) sfx.menuOpen();
        else sfx.move();
        panel = t.id;
        picked = null;
        render();
        focusFirst();
      });
      tabsEl.appendChild(b);
    }
  };

  // ---------------------------------------------------------------- 全体
  /** 画面の種類。戦闘と都市マップは専用のレイアウトに切り替える */
  type View = 'explore' | 'combat' | 'map' | 'equip' | 'person' | 'record' | 'act' | 'after' | 'result';
  const viewOf = (): View => {
    if (saveFailed) return 'explore';
    if (actView || panel === 'craft' || panel === 'kitchen' || panel === 'modify' || panel === 'storage' || panel === 'mates' || panel === 'trade') return 'act';
    if (panel === 'record') return 'record';
    if (panel === 'map') return 'map';
    if (panel === 'equip') return 'equip';
    if (panel === 'person') return 'person';
    if (panel === null && state.phase === 'combat' && state.combat) return state.combat.over ? 'after' : 'combat';
    // 結末の文は探索と同じ画面で読み、読み終わると記録の表に変わる
    if (state.phase === 'result' && endAt >= endingRead().length) return 'result';
    return 'explore';
  };

  /** 描き直しても、ページの位置と選んでいたボタンの位置を保つ（GDD v0.7 4.1） */
  let keptKey = '';
  const screenKey = (): string => `${state.phase}${state.combat?.over ?? ''}|${panel ?? ''}|${state.shop.inside ? 'shop' : ''}|${panel === 'person' ? personTab : panel === 'trade' ? tradeTab : ''}|${room}|${actView?.title ?? ''}|${levelShown()?.to ?? ''}`;
  let keptHeight = 0;
  const render = (): void => {
    const y = window.scrollY;
    const buttonsBefore = cmdButtons();
    const activeIdx = buttonsBefore.indexOf(document.activeElement as HTMLButtonElement);
    const activeLabel = activeIdx >= 0 ? buttonKey(buttonsBefore[activeIdx]) : null;
    const viewBefore = screenEl.dataset.view;
    // 同じ画面にいる間は、コマンド欄の高さを縮めない。
    // 縮むとページの下端が上がって、画面が勝手に上へ動いてしまうため。
    const key = screenKey();
    // （タイルの画面は1画面に収まるので、いらない）
    keptHeight = key === keptKey && !tiled() ? Math.max(keptHeight, cmdWin.offsetHeight) : 0;
    cmdWin.style.minHeight = keptHeight > 0 ? `${keptHeight}px` : '';
    renderInner();
    const keyAfter = screenKey();
    if (keyAfter !== key || tiled()) {
      keptHeight = 0;
      cmdWin.style.minHeight = '';
    }
    keptKey = keyAfter;
    // 画面の種類が変わったら（戦闘が始まった・地図を開いた・閉じた）、いちばん上から見せる
    if (viewBefore !== screenEl.dataset.view) window.scrollTo(0, 0);
    else window.scrollTo(0, keyAfter === key ? y : Math.min(y, window.scrollY));
    if (viewBefore === 'combat' && screenEl.dataset.view === 'after') focusFirst();
    else if (activeIdx >= 0) {
      const after = cmdButtons();
      const same = after.find((b) => buttonKey(b) === activeLabel && !b.disabled) ?? after[Math.min(activeIdx, after.length - 1)];
      (same && !same.disabled ? same : after.find((b) => !b.disabled))?.focus({ preventScroll: true });
    }
    // ボタンまで並べ終わってから、本文の欄の高さで「続き」を数えなおす
    markOverflow();
  };

  const renderInner = (): void => {
    if ((panel === 'craft' || panel === 'kitchen' || panel === 'modify' || panel === 'storage' || panel === 'mates' || panel === 'escape') && state.phase !== 'hub') panel = null;
    if (panel === 'quest' && !canManage()) panel = null;
    if (panel === 'trade' && !(state.phase === 'area' && state.shop.inside)) panel = null;
    if (panel === 'clues' && !eventClues().length) panel = null;
    if (state.phase !== 'combat') combatMore = false;
    const view = viewOf();
    screenEl.dataset.view = view;
    // 手帳・脱出計画・手がかり・レベルアップの選択：場面の絵をしまって、一覧を1画面に収める
    const picking = panel === null && canManage() && state.player.pendingLevelUps > 0 && levelShown() === null;
    const listed = view === 'explore' && !saveFailed && (panel === 'quest' || panel === 'clues' || picking || (!panel && state.phase === 'notice' && state.notices[0]?.view === 'notebook'));
    frameEl.hidden = listed;
    screenEl.classList.toggle('in-notebook', listed);
    // 導入のあいだは、能力値と時計を隠して、話だけを読ませる
    screenEl.classList.toggle('in-prologue', state.phase === 'prologue');
    // 結末でも隠す：読んでいる途中で、数字を見せない
    screenEl.classList.toggle('in-result', state.phase === 'result');
    screenEl.classList.toggle('in-levelup', levelShown() !== null);
    // 本文の欄を隠す画面では、文字送りを終わらせておく（隠れた文字送りでキー入力が消えないように）
    if (view === 'map' || view === 'equip' || view === 'person' || view === 'record' || view === 'combat') skipTyping();
    updatePage();
    renderHud();
    labelEl.textContent = state.phase === 'prologue' ? (pro.scenes?.[pro.at]?.title ?? '灰見市') : view === 'after' ? '戦闘終了' : state.phase === 'combat' ? 'ENCOUNTER' : sceneName();
    rightEl.textContent = view === 'after' ? `TURN ${String(state.combat?.round ?? 0).padStart(2, '0')}` : state.phase === 'combat' || state.phase === 'result' ? '' : shownPeriod();
    renderQuestMark();
    cmdWin.classList.toggle('shaken', shaken(state) > 0 && settings.fx !== 'off' && settings.shake);
    footEl.innerHTML = '';
    if (view !== 'combat') {
      cbHeadEl.innerHTML = '';
      cbEnemiesEl.innerHTML = '';
      cbStatusEl.innerHTML = '';
      cbQueueEl.innerHTML = '';
      shownQueue = 0;
    }
    if (state.phase !== 'combat') logKey = '';
    mapHeadEl.innerHTML = '';
    roomTabsEl.innerHTML = '';
    // 話を読む・選ぶ画面は、どれも同じ並びで1画面に収める（一覧を見せる画面だけは、縦に長くてよい）
    const framed = view === 'explore' && !saveFailed && !listed;
    screenEl.classList.toggle('fit', framed);
    screenEl.classList.toggle('tiled', framed);
    screenEl.classList.toggle('in-story', framed && (!canManage() || currentPages()?.pages[pageAt] !== undefined));
    // 質店の取引：絵をしまって、品物だけを広く並べる
    screenEl.classList.toggle('in-trade', view === 'act' && panel === 'trade');
    eqHeadEl.innerHTML = '';
    if (view === 'act') {
      const p = state.player;
      const title = actView?.title ?? (panel === 'trade' ? c.shop.shopName : panel === 'craft' ? '作業台' : panel === 'kitchen' ? '料理' : panel === 'modify' ? '車の改造' : panel === 'storage' ? '物置' : '仲間と話す');
      eqHeadEl.innerHTML = panel === 'trade' && !actView ? `<span class="eh-title">${esc(title)}</span><span class="eh-credit">帳面の貸し <b>${state.shop.credit}</b></span>` : `<span class="eh-title">${esc(title)}</span><span class="eh-vitals">体力 ${p.hp}/${maxHp(state, c)}　精神 ${p.mind}/${p.mindMax}　絶望 ${state.despair}</span>`;
    }
    renderMate();
    if (view !== 'equip') equipNote = null;
    infoEl.innerHTML = '';
    if (saveFailed) renderSaveFailed();
    else if (actView) renderAct(actView);
    else if (panel === 'map') renderMap();
    else if (panel === 'equip') renderEquip();
    else if (panel === 'person') renderPerson();
    else if (panel === 'record') renderRecord();
    else if (panel === 'craft') renderCraft('craft');
    else if (panel === 'kitchen') renderCraft('kitchen');
    else if (panel === 'modify') renderCraft('modify');
    else if (panel === 'mates') renderMateSelect();
    else if (panel === 'storage') renderStorage();
    else if (panel === 'trade') renderTrade();
    else if (panel === 'quest') renderQuest();
    else if (panel === 'escape') renderEscape();
    else if (panel === 'clues') renderClues();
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
          if (view === 'after') renderAfter();
          else renderCombat();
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
    // 大写しのあいだは、もとの場所の音のまま
    const place = state.phase === 'prologue' ? 'residential' : page?.art && !page.art.startsWith('enemy:') ? page.art : sceneId();
    const music = chooseMusic(state, c, place);
    if (page?.music === 'stop') applyMusic({ ...music, id: null, heartbeat: 0 });
    else applyMusic(page?.music ? { ...music, id: page.music } : music);
    setRain(rainNow() ? chooseRain(state, place) : 'off');
  };

  const focusFirst = (): void => {
    cmdButtons()
      .find((b) => !b.disabled)
      ?.focus({ preventScroll: true });
  };

  // ---------------------------------------------------------------- キーボード
  const isGrid = (): boolean => cmdsEl.classList.contains('grid') || cmdsEl.classList.contains('grid3');
  const onKey = (e: KeyboardEvent): void => {
    // サイコロのウィンドウが開いているあいだのキーは、dice.ts が受け取る
    if (rolled) return;
    const buttons = cmdButtons().filter((b) => !b.disabled);
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const move = (d: number): void => {
      e.preventDefault();
      const next = buttons[(idx + d + buttons.length) % buttons.length] ?? buttons[0];
      next?.focus();
      sfx.move();
    };
    // 語りの欄：決定キーはボタンが受け取る
    if (!tellEl.hidden) {
      if (/^([zx]|Escape)$/i.test(e.key)) {
        e.preventDefault();
        tellNext.click();
      }
      return;
    }
    // 大きく開いた戦闘ログ：矢印で送り、X・Esc・L・Zで閉じる
    if (!logFullEl.hidden) {
      const by: Record<string, number> = { ArrowDown: 80, s: 80, S: 80, ArrowUp: -80, w: -80, W: -80 };
      const dy = by[e.key];
      if (dy !== undefined) {
        e.preventDefault();
        logFullBody.scrollBy(0, dy);
      } else if (/^([xzl]|Escape)$/i.test(e.key)) {
        e.preventDefault();
        closeLog();
      }
      return;
    }
    // 戦闘と結果の画面：Lで戦闘ログを大きく開く
    if (/^l$/i.test(e.key) && (screenEl.dataset.view === 'combat' || screenEl.dataset.view === 'after') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      openLog();
      return;
    }
    // 戦闘ログの枠を選んでいるあいだの上下は、ログを送る
    if (document.activeElement === logEl && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) return;
    // 戦闘：Q・Eで狙う相手を切り替える（敵が複数のとき）。残響の詳しい欄はRで開く・閉じる
    if (screenEl.dataset.view === 'combat' && state.combat && !state.combat.over && answering === null && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const k = e.key.toLowerCase();
      const living = state.combat.enemies.filter((x) => !x.dead);
      if ((k === 'q' || k === 'e') && living.length > 1) {
        e.preventDefault();
        const i = Math.max(0, living.findIndex((x) => x.uid === target));
        target = living[(i + (k === 'e' ? 1 : -1) + living.length) % living.length]?.uid ?? target;
        sfx.move();
        render();
        return;
      }
      if (k === 'r' && cbEnemiesEl.querySelector('.cbp-echo')) {
        e.preventDefault();
        echoOpen = !echoOpen;
        sfx.move();
        render();
        return;
      }
    }
    // H：上の欄のくわしい中身を開く・たたむ
    if (e.key.toLowerCase() === 'h' && !moreBtn.hidden && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      toggleHud();
      return;
    }
    // 質店の取引：Q・Eで、もらう・渡すを切り替える
    if (panel === 'trade' && /^[qe]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      setTradeTab(tradeTab === 'buy' ? 'sell' : 'buy');
      return;
    }
    // 拠点：Q・Eで部屋を切り替える。タイルの画面では、Cで本文の続きを読む
    if (tiled() && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const k = e.key.toLowerCase();
      if ((k === 'q' || k === 'e') && roomTabsEl.childElementCount) {
        e.preventDefault();
        sfx.move();
        enterRoom(ROOMS[(ROOMS.indexOf(room) + (k === 'e' ? 1 : ROOMS.length - 1)) % ROOMS.length] ?? 'living');
        return;
      }
      if (k === 'c') {
        e.preventDefault();
        if (!skipTyping()) pageText();
        return;
      }
    }
    // タイル・装備・人物の画面：矢印で、見た目の上下左右にあるマスやボタンへ動く
    const dir: Record<string, [number, number]> = { ArrowUp: [0, -1], w: [0, -1], W: [0, -1], ArrowDown: [0, 1], s: [0, 1], S: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const d2 = dir[e.key];
    if (d2 && (tiled() || cmdsEl.classList.contains('tiles') || screenEl.dataset.view === 'equip' || screenEl.dataset.view === 'person' || screenEl.dataset.view === 'record')) {
      e.preventDefault();
      const cur = document.activeElement;
      if (!(cur instanceof HTMLButtonElement) || !buttons.includes(cur)) {
        if (buttons[0]) buttons[0].focus();
        else if (d2[1]) window.scrollBy(0, d2[1] * 160);
        return;
      }
      const center = (el: Element): [number, number] => {
        const r = el.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      };
      const [cx, cy] = center(cur);
      let best: HTMLButtonElement | null = null;
      let bestScore = Infinity;
      for (const b of buttons) {
        if (b === cur) continue;
        const [bx, by] = center(b);
        const along = d2[0] ? (bx - cx) * d2[0] : (by - cy) * d2[1];
        if (along <= 4) continue;
        const score = along + 2 * (d2[0] ? Math.abs(by - cy) : Math.abs(bx - cx));
        if (score < bestScore) {
          bestScore = score;
          best = b;
        }
      }
      if (best) {
        best.focus({ preventScroll: true });
        best.scrollIntoView({ block: 'nearest' });
        sfx.move();
      } else if (d2[1]) window.scrollBy(0, d2[1] * 160); // その先にボタンがなければ、画面を送る
      return;
    }
    // 数字キーで番号付きの選択肢を選ぶ
    if (/^[1-9]$/.test(e.key) && cmdsEl.classList.contains('tiles')) {
      const all = Array.from(cmdsEl.querySelectorAll<HTMLButtonElement>('button.cmd'));
      const b = all[Number(e.key) - 1];
      if (b && !b.disabled) b.click();
      else if (b) sfx.denied();
      return;
    }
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
        if (isGrid()) move(1);
        break;
      case 'ArrowLeft':
        if (isGrid()) move(-1);
        break;
      case 'z':
      case 'Z':
        e.preventDefault();
        skipVoice();
        if (skipTyping()) break;
        (idx >= 0 ? buttons[idx] : buttons[0])?.click();
        break;
      case 'x':
      case 'X':
      case 'Escape':
        if (skipTyping()) break;
        if (actView) closeAct();
        else if (answering !== null) {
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
        skipVoice();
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
  if (state.phase === 'combat' && state.combat && !state.combat.history) openTell(state.combat.roundLog, true);
}

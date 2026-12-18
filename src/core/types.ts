/**
 * ゲームデータ（data/ のJSON）とラン状態の型（GDD 16.1）。
 * P1（縦切り試作）で使う範囲だけを定義する。
 */

export type Stat = 'STR' | 'AGI' | 'INT' | 'PER' | 'WIL' | 'CHA';
export const STATS: readonly Stat[] = ['STR', 'AGI', 'INT', 'PER', 'WIL', 'CHA'];

export type Distance = 'far' | 'mid' | 'contact';
export const DISTANCES: readonly Distance[] = ['far', 'mid', 'contact'];

export type Fx = 'flash' | 'noise' | 'shake' | 'dark' | 'warp' | 'sfx';

// ---------------------------------------------------------------- キャラクター

/** 特性の効果。エンジンが知っている種類だけを使う。 */
export type TraitEffect =
  | { type: 'apBonus'; value: number }
  | { type: 'showNoiseNumber' }
  | { type: 'dangerSense' }
  | { type: 'predecoded'; enemyId: string }
  | { type: 'extraEvents'; tag: string }
  | { type: 'mindLossReduce'; value: number }
  | { type: 'craftTimeHalf' }
  | { type: 'healBonus'; percent: number }
  | { type: 'noNightPenalty' };

export interface StartingItem {
  itemId: string;
  qty: number;
  equip?: boolean;
}

export interface TraitSetDef {
  id: string;
  name: string;
  description: string;
  effects: TraitEffect[];
  startingItems: StartingItem[];
  startingMaterials: { materialId: string; qty: number }[];
}

export interface CharacterDef {
  id: string;
  name: string;
  kana: string;
  profile: string;
  stats: Record<Stat, number>;
  traitSets: [TraitSetDef, TraitSetDef];
  /** P1で選べるか */
  available: boolean;
}

// ---------------------------------------------------------------- アイテム・素材・レシピ

export type ItemCategory = 'weapon' | 'armor' | 'accessory' | 'decoy' | 'medical' | 'food' | 'key';

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  description: string;
  stackLimit: number;
  /** 武器・防具の耐久 */
  durability?: number;
  weapon?: { damage: number; accuracy: number; reach: Distance; pushBonus: number; noise: number };
  armor?: { biteReduce: number };
  accessory?: { negatesNight?: boolean };
  decoy?: { rounds: number };
  /** 使ったときの効果（治療・食事） */
  use?: { hp?: number; mind?: number; cures?: string[] };
}

export interface MaterialDef {
  id: string;
  name: string;
  stackLimit: number;
}

export interface RecipeDef {
  id: string;
  name: string;
  category: string;
  materials: { materialId: string; qty: number }[];
  minutes: number;
  basic: boolean;
  resultItemId: string;
  description: string;
}

// ---------------------------------------------------------------- 状態（負傷）

export interface ConditionDef {
  id: string;
  name: string;
  description: string;
  checkMods?: Partial<Record<Stat, number>>;
  hitMod?: number;
  fleeMod?: number;
  decodeMod?: number;
  moveMinutes?: number;
  hpPerHour?: number;
  maxHpMod?: number;
  noStrongAttack?: boolean;
  restMindHalf?: boolean;
  /** 治し方 */
  cure: { items?: string[]; rests?: number; afterCombat?: boolean };
}

// ---------------------------------------------------------------- エコーズ

export type IntentKind = 'sprint' | 'grab' | 'bite' | 'echo' | 'knock';

export interface EnemyDef {
  id: string;
  name: string;
  lineage: 'daily' | 'job' | 'mutant' | 'swarm' | 'special';
  hp: number;
  power: number;
  speed: number;
  damageType: 'hp' | 'mind' | 'both';
  canFlee: boolean;
  isBoss?: boolean;
  /** 逃走判定への補正（持ち場から離れない敵など） */
  fleeBonus?: number;
  /** 接触距離での行動の重み */
  contactPool: { intent: IntentKind; weight: number }[];
  echo: {
    lines: string[];
    decodeDifficulty: number;
    revealText: string;
    lifeRecord: string;
    weakness: { label: string; stunRounds: number; mindCost: number; noiseDelta: number; text: string };
  };
  introText: string;
  hitTexts: [string, string, string];
  drop: { materialId: string; qty: number; chance: number }[];
  spriteId: string;
  areas: string[];
}

// ---------------------------------------------------------------- 効果と条件（JSONから使う）

export type Effect =
  | { type: 'despair'; value: number }
  | { type: 'hp'; value: number }
  | { type: 'mind'; value: number }
  | { type: 'time'; minutes: number }
  | { type: 'noise'; value: number }
  | { type: 'item'; itemId: string; qty: number }
  | { type: 'material'; materialId: string; qty: number }
  | { type: 'loot'; pool: string }
  | { type: 'addCondition'; conditionId: string }
  | { type: 'removeCondition'; conditionId: string }
  | { type: 'decode'; enemyId: string }
  | { type: 'flag'; key: string; value: boolean }
  | { type: 'revealHidden'; key: string }
  | { type: 'combat'; enemies: string[]; distance: Distance; onWin?: string; stunRounds?: number; predecoded?: boolean }
  | { type: 'quest'; action: 'setStage'; stageId: string }
  | { type: 'quest'; action: 'subActivate' | 'subComplete' | 'complete' }
  | { type: 'loseMaterials'; fraction: number };

export type Condition =
  | { type: 'despairRange'; min: number; max: number }
  | { type: 'flag'; key: string; value: boolean }
  | { type: 'hasItem'; itemId: string }
  | { type: 'decoded'; enemyId: string }
  | { type: 'trait'; tag: string }
  | { type: 'night'; value: boolean }
  | { type: 'worldChange'; id: string; value: boolean };

export type NextRef = string | { byHidden: string; map: Record<string, string> };

export interface OutcomeDef {
  text?: string;
  effects?: Effect[];
  fx?: Fx;
  next?: NextRef;
}

export interface ChoiceDef {
  id: string;
  label: string;
  kind: 'auto' | 'check' | 'locked';
  check?: { stat: Stat; difficulty: number };
  lock?: { condition: Condition; label: string };
  /** 表示する条件（満たさないと選択肢ごと出ない。真相などの隠し選択肢用） */
  visibleIf?: Condition[];
  success: OutcomeDef;
  failure?: OutcomeDef;
}

export interface EventNodeDef {
  text: string;
  choices: ChoiceDef[];
}

export interface EventDef {
  id: string;
  title: string;
  area: string;
  /** 'random' = 探索で抽選、'quest' = クエストの場面 */
  kind: 'random' | 'quest';
  weight: number;
  repeatPolicy: { maxPerRun: number };
  conditions: Condition[];
  hiddenStateRoll?: { key: string; table: { value: string; weight: number }[] };
  sceneId: string;
  entryNode: string;
  nodes: Record<string, EventNodeDef>;
}

// ---------------------------------------------------------------- クエスト

export interface QuestStageDef {
  id: string;
  area: string;
  eventId: string;
  label: string;
  /** ボス戦の場面か（始めた時点でサブクエストは消える） */
  boss?: boolean;
}

export interface QuestEndingDef {
  id: 'normal' | 'special' | 'cost';
  title: string;
  text: string;
  effects: Effect[];
}

export interface QuestDef {
  id: string;
  title: string;
  partId: string;
  area: string;
  summary: string;
  stages: QuestStageDef[];
  sub: {
    id: string;
    title: string;
    summary: string;
    rewardText: string;
    rewardItemId?: string;
    stages: QuestStageDef[];
  };
  endings: QuestEndingDef[];
  /** クエスト解決で絶望値に加える量（街が次の段階へ） */
  completionDespair: number;
}

export interface PartDef {
  id: string;
  name: string;
}

// ---------------------------------------------------------------- 世界

export interface LocationDef {
  id: string;
  name: string;
  kind: 'base' | 'area';
  risk: number;
  edges: string[];
  sceneId: string;
  description: string;
  encounterPool: { enemyId: string; weight: number }[];
  lootPool: string;
}

export interface LootPoolDef {
  id: string;
  entries: { kind: 'item' | 'material'; id: string; qty: number; weight: number }[];
  rolls: number;
}

export interface WorldChangeDef {
  id: string;
  name: string;
  despairDelta: number;
  noticeText: string;
  description: string;
  effects: { blackout?: boolean; lootWaterHalf?: boolean; riskUp?: { area: string; value: number } };
}

export interface CalamityDef {
  id: string;
  name: string;
  summary: string;
  noiseReduce: number;
  ambushUp: boolean;
}

export interface EndingDef {
  id: string;
  name: string;
  kind: 'clear' | 'defeat';
  cause?: 'despair' | 'hp' | 'mind';
  text: string;
}

export interface Content {
  characters: CharacterDef[];
  items: ItemDef[];
  materials: MaterialDef[];
  recipes: RecipeDef[];
  conditions: ConditionDef[];
  enemies: EnemyDef[];
  events: EventDef[];
  quests: QuestDef[];
  parts: PartDef[];
  locations: LocationDef[];
  lootPools: LootPoolDef[];
  worldChanges: WorldChangeDef[];
  calamities: CalamityDef[];
  endings: EndingDef[];
  text: { prologue: string[]; broadcasts: { id: string; maxDespair: number; text: string }[] };
}

// ---------------------------------------------------------------- ラン状態

export type Phase = 'prologue' | 'hub' | 'area' | 'event' | 'combat' | 'notice' | 'result';

export interface InvEntry {
  itemId: string;
  qty: number;
  durability?: number;
}

export interface ResultView {
  text: string;
  /** 「絶望値 +2」など、何が変わったかの一覧 */
  changes: string[];
  fx?: Fx;
}

export interface ActiveEvent {
  eventId: string;
  nodeId: string;
  hidden: Record<string, string>;
  revealed: string[];
  /** 選択の結果を表示中か。表示中なら「次へ」で next に進む */
  result: ResultView | null;
  next: string | null;
  /** 解決済みの選択（同じイベント実行で効果を重複させない） */
  resolvedChoices: string[];
}

export interface EnemyState {
  uid: number;
  enemyId: string;
  hp: number;
  distance: Distance;
  intent: IntentKind | 'stunned' | 'left';
  stun: number;
  answered: number;
  decoded: boolean;
  dead: boolean;
}

export interface CombatAction {
  action: CombatActionId;
  target?: number;
  itemIndex?: number;
}

export type CombatActionId =
  | 'attack'
  | 'strong'
  | 'push'
  | 'guard'
  | 'decoy'
  | 'aim'
  | 'heal'
  | 'shake'
  | 'observe'
  | 'answer'
  | 'flee';

export interface CombatState {
  round: number;
  enemies: EnemyState[];
  noise: number;
  reinforcements: number;
  nextUid: number;
  restrained: boolean;
  offBalance: boolean;
  guard: boolean;
  aim: number;
  /** 直前のラウンドの出来事 */
  roundLog: string[];
  onWin: string | null;
  bossFight: boolean;
  over: null | 'win' | 'fled' | 'lose';
  summary: string[];
}

export interface QuestState {
  questId: string;
  stageId: string | null;
  sub: 'hidden' | 'active' | 'done' | 'expired';
  subStageId: string | null;
  done: boolean;
  endingId: string | null;
}

export interface Notice {
  title: string;
  text: string;
  changes: string[];
}

export interface PlayerState {
  characterId: string;
  traitSetId: string;
  stats: Record<Stat, number>;
  hp: number;
  hpMax: number;
  mind: number;
  mindMax: number;
  conditions: { id: string; rests: number }[];
  fatigue: number;
  awakeMinutes: number;
}

export interface RunState {
  runId: string;
  contentVersion: number;
  seed: number;
  rng: { algorithm: 'mulberry32'; state: number };
  phase: Phase;
  /** 1日目0:00からの経過分 */
  clock: number;
  nextWaterAt: number;
  nextFoodAt: number;
  calamityId: string;
  vehicleId: string;
  locationId: string;
  despair: number;
  despairReductionTotal: number;
  craftMinutesBank: number;
  player: PlayerState;
  inventory: InvEntry[];
  equipment: { weapon: InvEntry | null; armor: InvEntry | null; accessory: InvEntry | null };
  materials: Record<string, number>;
  knownRecipes: string[];
  decoded: string[];
  parts: string[];
  quest: QuestState;
  worldChanges: string[];
  flags: Record<string, boolean>;
  areaNoise: Record<string, number>;
  eventCounts: Record<string, number>;
  event: ActiveEvent | null;
  combat: CombatState | null;
  notices: Notice[];
  /** 直近の出来事（記録画面用） */
  log: string[];
  /** 拠点やエリアで、直前の行動の結果を表示する */
  lastResult: ResultView | null;
  outcome: null | { kind: 'clear' | 'defeat'; endingId: string; questEndingId?: string };
  stats: { explores: number; battles: number; kills: number; fled: number; crafted: number };
  revision: number;
}

export type Command =
  | { type: 'begin' }
  | { type: 'travel'; to: string }
  | { type: 'explore'; careful: boolean }
  | { type: 'questScene'; stageId: string }
  | { type: 'choose'; choiceId: string }
  | { type: 'continue' }
  | { type: 'rest' }
  | { type: 'craft'; recipeId: string }
  | { type: 'equip'; index: number }
  | { type: 'unequip'; slot: 'weapon' | 'armor' | 'accessory' }
  | { type: 'useItem'; index: number }
  | { type: 'dropItem'; index: number }
  | { type: 'dropMaterial'; materialId: string }
  | { type: 'combatExecute'; actions: CombatAction[] }
  | { type: 'ackNotice' };

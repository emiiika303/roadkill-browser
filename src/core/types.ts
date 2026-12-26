/**
 * ゲームデータ（data/ のJSON）とラン状態の型（GDD 16.1）。
 * P1（縦切り試作）で使う範囲だけを定義する。
 */

export type Stat = 'STR' | 'AGI' | 'INT' | 'PER' | 'WIL' | 'CHA';
export const STATS: readonly Stat[] = ['STR', 'AGI', 'INT', 'PER', 'WIL', 'CHA'];

/** 戦闘の始まり方（GDD v0.7 7.1）。random は開始時に抽選する */
export type CombatStart = 'first' | 'normal' | 'ambush' | 'random';

export type Fx = 'flash' | 'noise' | 'shake' | 'dark' | 'warp' | 'sfx';

// ---------------------------------------------------------------- キャラクター

/** 特性の効果。エンジンが知っている種類だけを使う。 */
export type TraitEffect =
  | { type: 'apBonus'; value: number }
  | { type: 'showNoiseNumber' }
  | { type: 'dangerSense' }
  | { type: 'predecoded'; enemyId: string }
  | { type: 'extraEvents'; tag: string }
  /** 精神力の減少を減らす。needsCompanion：仲間が同行しているときだけ（美穂［母の強さ］） */
  | { type: 'mindLossReduce'; value: number; needsCompanion?: boolean }
  | { type: 'craftTimeHalf' }
  | { type: 'healBonus'; percent: number }
  | { type: 'noNightPenalty' }
  /** 修理の時間が半分（拓也［整備の勘］） */
  | { type: 'repairHalf' }
  /** 疲労がたまる間隔（分）。ふつうは480（七海［夜勤明け］は720） */
  | { type: 'fatigueInterval'; minutes: number }
  /** 特別なレシピを最初から知っている（拓也の車両系、七海の医療系） */
  | { type: 'recipes'; ids: string[] }
  /** 車両強化を取り付けられる数が増える（拓也［機械いじり］） */
  | { type: 'upgradeSlots'; value: number }
  /** 咬傷直後の処置：感染の確定を一度だけ、知力の判定で防げる（七海［処置の手順］） */
  | { type: 'biteCare' }
  /** 仲間の恐怖度の上昇が半分（美穂［母の強さ］） */
  | { type: 'fearHalf' }
  /** 真相の断片のイベントが出やすい（記者［取材メモ］） */
  | { type: 'fragmentSense' }
  /** 「仲間と話す」で信頼が多く上がる。仲間に誘う判定に補正（記者［聞き込み］） */
  | { type: 'trustBonus'; value: number }
  // ---- レベルアップで取る特性（P3手直し）。同じ種類は足し合わせる
  /** 逃げるの判定に補正 */
  | { type: 'fleeBonus'; value: number }
  /** 取ったときに体力・精神力の最大値が上がる（その分も回復） */
  | { type: 'maxUp'; hp: number; mind: number }
  /** エリアに残る気配が増えるとき、その量を減らす */
  | { type: 'noiseReduce'; value: number }
  /** 探索で物を見つけたとき、確率でもう1回拾う */
  | { type: 'lootExtra'; chance: number }
  /** 探索で物を見つけたとき、確率で決まった物も拾う（area があればその場所だけ） */
  | { type: 'findExtra'; area?: string; kind: 'item' | 'material'; id: string; chance: number }
  /** 残響の観察（解読）の判定に補正 */
  | { type: 'decodeBonus'; value: number }
  /** 攻撃の命中に補正（weaponIds があれば、その武器のときだけ） */
  | { type: 'accuracyBonus'; value: number; weaponIds?: string[] }
  /** 突き飛ばすの判定に補正 */
  | { type: 'pushBonus'; value: number }
  /** 休むときの体力・精神力の回復が増える */
  | { type: 'restBonus'; value: number }
  /** 休むと、確率で状態（負傷）が1つ治る */
  | { type: 'restCure'; chance: number }
  /** 「仲間と話す」で信頼がさらに上がり、恐怖がさらに下がる */
  | { type: 'talkBonus'; trust: number; fear: number }
  /** 移動の時間を減らす（1区間20分より短くはならない） */
  | { type: 'moveMinutes'; value: number }
  /** 戦闘で先制する重みを増やす（その分、ふつうが減る） */
  | { type: 'firstStrike'; value: number }
  /** 料理で、確率で食材が1つ減らずに済む */
  | { type: 'cookSave'; chance: number }
  /** 車の修理の判定に補正 */
  | { type: 'repairBonus'; value: number }
  /** 戦闘の行動のAPを減らす */
  | { type: 'apCost'; action: CombatActionId; value: number }
  /** 感染の進行を遅くする（毎時の上昇量を減らす） */
  | { type: 'infectionSlow'; value: number }
  /** ニュースで、次に起きる崩壊の名前がはっきり分かる */
  | { type: 'newsPrecise' }
  /** 能力値の判定に補正 */
  | { type: 'checkBonus'; stat: Stat; value: number };

/** レベルアップで選べる特性（共通、またはキャラ専用） */
export interface LevelTraitDef {
  id: string;
  name: string;
  description: string;
  /** キャラ専用ならキャラのid。なければ共通 */
  characterId?: string;
  effects: TraitEffect[];
}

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

/** サイコロで決まる数：n個の、s面のサイコロ＋plus（「2d6＋2」なら { n: 2, s: 6, plus: 2 }）。画面には「4〜14」のように幅で出す */
export interface Dice {
  n: number;
  s: number;
  plus: number;
}

export interface CharacterDef {
  id: string;
  name: string;
  /** フリガナ（カタカナ）。画面では名前の下の行に出す */
  kana: string;
  /** 名前の下に出す年齢と職業（プロフィールの文では繰り返さない） */
  age: number;
  job: string;
  /** その人らしさが出るひと言（「」は画面で付ける）。改行してよい所で区切って並べる */
  quote: string[];
  /** 背景。改行で段落を分ける */
  profile: string;
  stats: Record<Stat, number>;
  traitSets: [TraitSetDef, TraitSetDef];
  /** 最初から同行している仲間（美穂の千鶴。V1.0計画の決定2） */
  companion?: string;
  /** 選択画面に出すか */
  available: boolean;
  /** 解放キャラ：周回の記録で条件を満たすと選べる（GDD 14.1）。なければ最初から選べる */
  unlock?: { type: 'fragments'; count: number; text: string };
}

// ---------------------------------------------------------------- アイテム・素材・レシピ

/** 武器の重さ（GDD 7.3、P4）：攻撃のAPが変わる。軽い3・ふつう4・重い5、強攻撃は+2 */
export type WeaponWeight = 'light' | 'normal' | 'heavy';

export type ItemCategory = 'weapon' | 'armor' | 'accessory' | 'decoy' | 'throw' | 'medical' | 'food' | 'key' | 'tool' | 'vehicle' | 'base';

/** 料理の効き目（GDD C97）：倒れる一撃を1回こらえる・戦闘のAP・精神力の減りを減らす・攻撃のダメージ */
export type MealEffect = 'endure' | 'ap' | 'mindGuard' | 'power';

export interface MealDef {
  /** 上の欄に出す短い名前 */
  label: string;
  effect: MealEffect;
  value: number;
  /** 匂い：エリアの気配が増えるとき、この分だけ多く増える */
  smell?: number;
}

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  description: string;
  stackLimit: number;
  /** 物々交換の価値（P4、GDD 3.5）。大事な物・車の部品と強化・noTrade の物にはない */
  value?: number;
  /** 交換できない（仲間の遺品など） */
  noTrade?: boolean;
  /** 武器・防具の耐久 */
  durability?: number;
  /** strongApCut：強攻撃のAPがこの分だけ少ない（特注の大型レンチなど） */
  weapon?: { weight: WeaponWeight; damage: Dice; accuracy: number; pushBonus: number; noise: number; strongApCut?: number };
  /** 装備しているあいだの能力値の上乗せ（上限10を超えてよい） */
  statBonus?: Partial<Record<Stat, number>>;
  /** shakeBonus：「拘束を解く」の判定に足す（防咬手袋） */
  armor?: { biteReduce: number; shakeBonus?: number };
  accessory?: { negatesNight?: boolean };
  decoy?: { rounds: number };
  /** 戦闘で投げる（火炎瓶）：敵全員にダメージ。屋内では使えない */
  throw?: { damage: number; noise: number };
  /** 使ったときの効果（治療・食事）。suppress：感染の進行を止める時間（分、抑制薬）、meal：食べてからしばらく効く（1つだけ。戦闘中は食べられない）、fear：同行している仲間の恐怖の増減、light：夜の不利をなくす時間（分）、repairWeapon：装備中の武器の耐久を戻す */
  use?: { hp?: number; mind?: number; meal?: MealDef; fear?: number; cures?: string[]; suppress?: number; light?: number; repairWeapon?: boolean };
  /** 台所で作った料理。千鶴がいると回復が2倍、戦闘中にも食べられる、「食べた料理」に数える */
  dish?: boolean;
  /** 拠点の設備（持ち物の枠を使わない）。firstStrike：拠点が襲われたとき必ず先制 */
  base?: { firstStrike?: boolean };
}

export interface MaterialDef {
  id: string;
  name: string;
  stackLimit: number;
  /** 物々交換の価値（P4） */
  value: number;
}

// ---------------------------------------------------------------- 物々交換の店（P4、GDD 3.5）

export interface ShopGoodsRef {
  kind: 'item' | 'material';
  id: string;
}

export interface ShopWantedDef {
  id: string;
  label: string;
  /** 店主がこの種類を欲しがるときの台詞 */
  line: string;
  categories: ItemCategory[];
  items: string[];
  materials: string[];
}

export interface ShopPriceMod {
  worldChange: string;
  mult: number;
  items?: string[];
  materials?: string[];
  /** すべての物 */
  all?: boolean;
  /** 店が出す品物の値段だけに効く（引き取りの値段は変わらない） */
  shopSellOnly?: boolean;
  note?: string;
}

export interface ShopDef {
  id: string;
  shopName: string;
  location: string;
  keeper: { name: string; fullName: string; kana: string; profile: string };
  stockSize: number;
  /** 引き取るときの割合（欲しがっている種類は満額） */
  buyRate: number;
  texts: { enter: string; again: string; trade: string; leave: string; sell: string; sellWanted: string; buy: string };
  wanted: ShopWantedDef[];
  stock: (ShopGoodsRef & { weight: number })[];
  priceMods: ShopPriceMod[];
}

/** ランの中の店の状態。品ぞろえはシードと「終えた依頼の数」から決まるので、買った枠だけを覚える */
export interface ShopState {
  /** 店の中にいる */
  inside: boolean;
  /** 一度でも入ったか（あいさつの文を変える） */
  visited: boolean;
  /** 帳面の貸し */
  credit: number;
  /** 品ぞろえの回（終えた依頼の数）と、その回にもう持っていった枠 */
  round: number;
  bought: number[];
}

export interface RecipeDef {
  id: string;
  name: string;
  category: string;
  materials: { materialId: string; qty: number }[];
  /** 台所で作る料理（作業台には出ない。工作の時間や素材が減る特性・仲間は効かない） */
  kitchen?: boolean;
  /** 料理を作ったときの文（台所の料理だけ） */
  cookText?: string;
  minutes: number;
  basic: boolean;
  /** 作るとアイテムになる。車両強化は vehicleUpgrade（所持品を使わない） */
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

export type IntentKind = 'grab' | 'bite' | 'echo' | 'knock';

/** エコーズの台詞。right だけがひらがなに戻る。ほかは漢字とカタカナだけ（GDD 13.3） */
export interface EchoSpeech {
  /** 出会ったとき（先頭は図鑑にも出す） */
  meet: string[];
  /** ふだんのつぶやき */
  murmur: string[];
  /** 激昂したとき・傷ついて襲いかかるとき */
  rage: string[];
  /** 初めて傷ついたとき */
  hurt?: string[];
  /** 倒れるとき */
  fall: string[];
  /** 残響に応えられたあとで倒れるとき */
  fallCalm: string[];
  /** 正しく応えられたとき */
  right: string[];
  /** 応え方が違ったとき（なければ rage を使う） */
  wrong?: string[];
}

export interface EchoDef {
  speech: EchoSpeech;
  decodeDifficulty: number;
  revealText: string;
  lifeRecord: string;
  /** leaves：正解すると戦闘から離れていく（運転手の降車ブザーなど） */
  weakness: { label: string; stunRounds: number; mindCost: number; noiseDelta: number; leaves?: boolean };
  /**
   * お祓い型の応答（GDD v0.5 8.2）。length 手を options から順に選ぶ。
   * fixed：種類ごとに決まっている最初の手（正体）。残りの手は1体ごとに pool から選ばれる。
   * 観察で分かったときの様子は、敵の narration.hints（options と同じ並び）
   */
  answer: { options: string[]; fixed: number[]; pool: number[]; length: number };
}

/** 人間の敵（P4後半③）。話しかけると退く。体力が減ると逃げ出す */
export interface HumanDef {
  /** 怒鳴る・脅すときの台詞 */
  lines: string[];
  /** 「話しかける」（魅力）の目標値 */
  talkDifficulty: number;
  talkText: string;
  talkFailText: string;
  /** 体力がこの割合以下になると、毎ターン一定の確率で逃げ出す（0なら逃げない） */
  fleeBelow: number;
  fleeText: string;
  /** 受けるダメージを減らす（構えが固い） */
  armor?: number;
  /** 掴むと、素材を1つ奪う */
  robs?: boolean;
}

/** 敵ごとの戦闘の語り。どれも、いくつかの文から順ぐりに1つ選ぶ */
export interface Narration {
  /** 語りでの呼び方（長い名前は短くする。「小百合」など） */
  who: string;
  open: Record<'first' | 'normal' | 'ambush', string[]>;
  /** こちらの攻撃が当たったあとの様子（弱り具合ごと） */
  react: Record<'fresh' | 'hurt' | 'weak', string[]>;
  fall: string[];
  /** 噛まれた（掴まれているとき・構えたとき・防具があるときで変わる。{item} は防具） */
  bite: { any: string[]; guard: string[]; armor: string[]; held: string[] };
  grab: string[];
  grabMiss: string[];
  /** 動けない・正しく応えられて止まっている */
  still: string[];
  calm?: string[];
  /** 物を叩いて音を立てる（その行動をする敵だけ） */
  knock?: string[];
  /** 次の動き（予兆） */
  sign: Partial<Record<IntentKind, string[]>>;
  /** 観察で応え方が分かったときの様子（echo.answer.options と同じ順） */
  hints?: (string | null)[];
  /** 残響に正しく応えたとき・間違えたとき（人間の敵にはない） */
  answered?: string[];
  wrong?: string[];
  /** 主だけ：大きな一撃の前ぶれ（ない敵は、combat.json の共通の文） */
  heavySign?: string[];
  /** 主だけ：動いているあいだ、攻撃が深く入らなかったとき */
  guarded?: string[];
  /** 主だけ：その主の動き（bossMove）。傷をふさぐ・1ターンに2回め以降の噛みつき */
  move?: string[];
  /** 主だけ：手がかりがあって、1手目が分かっているとき（戦いの始まりに出す） */
  known?: string[];
}

export type WeaponStyle = 'fist' | 'light' | 'blunt' | 'heavy' | 'blade' | 'axe' | 'nail' | 'spear';

/** こちらの行動の語り（data/text/combat.json）。{me} 自分、{who} 相手、{weapon} 武器、{item} 使った物、{enemy} 敵の名前 */
export interface CombatText {
  /** 武器の id → 文の種類 */
  styles: Record<string, WeaponStyle>;
  hit: Record<WeaponStyle, string[]>;
  strong: Record<WeaponStyle, string[]>;
  miss: Record<'fist' | 'swing' | 'spear', string[]>;
  flee: Record<'rain' | 'outdoor' | 'indoor', string[]>;
  /** 出目10の会心の一撃（当たった文のあとに続ける） */
  crit: string[];
  /** 力をためた大きな一撃の前ぶれ（エコーズと、人間） */
  heavySign: { echo: string[]; human: string[] };
  /** 動いている主に、攻撃が深く入らなかったとき */
  guarded: string[];
  strongMiss: string[];
  throat: string[];
  push: string[];
  pushed: string[];
  pushFail: string[];
  guard: string[];
  aim: string[];
  decoy: string[];
  lured: string[];
  throw: string[];
  heal: string[];
  eat: string[];
  /** 雑炊のおかげで、倒れる一撃をこらえた */
  endure: string[];
  shake: string[];
  shakeFail: string[];
  release: string[];
  fleeFail: string[];
  weaponBreak: string[];
  armorBreak: string[];
  reinforce: string[];
  another: string[];
  observe: string[];
  observeFail: string[];
  answer: string[];
  noEffect: string[];
  /** 仲間に頼む（{item} は仲間の名前） */
  ask: string[];
  askBitten: { near: string[]; after: string[] };
  askFled: string[];
  askKnown: string[];
  talk: string[];
  killed: string[];
}

export interface EnemyDef {
  id: string;
  name: string;
  /** 二つ名。遭遇・敵の欄・結果・図鑑に大きく出す（戦闘の文は narration.who の短い名前）。呼ぶ者と人間にはない */
  epithet?: string;
  /** human：人間の敵（残響がない。話しかけて退かせる。噛まないので感染しない） */
  lineage: 'daily' | 'job' | 'mutant' | 'swarm' | 'special' | 'human';
  hp: number;
  power: number;
  speed: number;
  damageType: 'hp' | 'mind' | 'both';
  canFlee: boolean;
  isBoss?: boolean;
  /** 倒したときの経験値 */
  xp: number;
  /** 逃走判定への補正（持ち場から離れない敵など） */
  fleeBonus?: number;
  /** 群体：噛みつきの回数の上限。体力が減るほど回数が減る（GDD 8.3） */
  swarm?: number;
  /** 探索中に出会ったとき、同じ種類がもう1体いっしょに現れる確率（生徒など、GDD 8.4） */
  groupChance?: number;
  /** 動けるあいだ、毎ラウンドこの分だけ騒音が増える（叫び手など）。狙って当てると止まる */
  screamNoise?: number;
  /** 声・噛みつきで減る精神力（なければふつうの2。群れの噛みつきは1） */
  mindPower?: number;
  /** 動けるあいだ、毎ターン近くにいるだけで減る精神力（叫び手） */
  mindAura?: number;
  /**
   * 主だけの動き（V1.0計画の10）。charge：力をためて大ダメージ、double：1ターンに2回噛む、
   * growing：放っておくと噛みつきが増える、noisy：騒音が高いほど噛みつきが増える、mending：3ターンごとに体力が戻る
   */
  bossMove?: 'charge' | 'double' | 'growing' | 'noisy' | 'mending';
  /** 敵の行動の重み */
  contactPool: { intent: IntentKind; weight: number }[];
  /** エコーズの残響（人間の敵にはない） */
  echo?: EchoDef;
  /** 人間の敵だけ */
  human?: HumanDef;
  /** 倒したあとの結果画面の描写 */
  fallText: string;
  /** 戦闘の語り */
  narration: Narration;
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
  | { type: 'combat'; enemies: string[]; start: CombatStart; onWin?: string; stunRounds?: number; predecoded?: boolean; edge?: CombatEdge; open?: CombatOpen; voice?: string }
  | { type: 'quest'; action: 'setStage'; stageId: string }
  | { type: 'quest'; action: 'subActivate' | 'subComplete' }
  /** クエストを終える。どの結末（ルート）になるかはイベント側で決める */
  | { type: 'quest'; action: 'complete'; ending: QuestEndingId }
  /** 手がかりをメモに残す（いま進めている、謎を解く依頼の） */
  | { type: 'clue'; id: string }
  | { type: 'loseMaterials'; fraction: number }
  /** 最後の危機を越えて、街を出る（勝利） */
  | { type: 'escape' }
  /** 真相の断片を見つける（GDD 14.2） */
  | { type: 'fragment'; id: string }
  /** 仲間が加わる（同行の空きがあるとき） */
  | { type: 'recruit'; companionId: string }
  /** 設計メモ：作り方を覚える */
  | { type: 'learnRecipe'; recipeId: string }
  /** 同行している仲間のだれか1人が噛まれる（数時間後に去る） */
  | { type: 'companionBitten' }
  /** 感染判定（噛まれたとき。選択肢に「噛まれるおそれ」を必ず書く） */
  | { type: 'infect'; chance: number }
  /** 拠点：物置に預けた物が1つなくなる（空なら、なくならない） */
  | { type: 'loseStored' }
  /** 拠点：バリケードが1段階こわれる */
  | { type: 'breakBarricade' }
  /** もめた相手に、あとをつけられる（次に拠点へ戻ったか、夜に休んだ時に襲ってくる。1周に1回まで） */
  | { type: 'followed' }
  /** 去った仲間（呼ぶ者）が、遺品を残して、もう来なくなる */
  | { type: 'farewell' }
  /** 同行している仲間全員の信頼・恐怖を変える */
  | { type: 'trust'; value: number }
  | { type: 'fear'; value: number };

export type Condition =
  | { type: 'despairRange'; min: number; max: number }
  | { type: 'flag'; key: string; value: boolean }
  /** 持っているか（value が false なら、持っていないか） */
  | { type: 'hasItem'; itemId: string; value?: boolean }
  /** その素材を1つ以上持っている */
  | { type: 'hasMaterial'; materialId: string }
  | { type: 'decoded'; enemyId: string }
  | { type: 'trait'; tag: string }
  | { type: 'night'; value: boolean }
  /** 時間帯（朝・昼・夕・夜） */
  | { type: 'period'; is: ('朝' | '昼' | '夕' | '夜')[] }
  /** いまいる場所の気配（騒音の残り、0〜10）が min 以上か。高いほど遭遇しやすい */
  | { type: 'areaNoise'; min: number }
  /** 着いた時の場面（arrivals）を、このランで読んだか。ids のどれか1つでも読んでいれば「読んだ」 */
  | { type: 'arrived'; ids: string[]; value: boolean }
  | { type: 'worldChange'; id: string; value: boolean }
  | { type: 'calamity'; id: string }
  | { type: 'hasVehicleUpgrade'; id: string }
  /** 仲間が同行しているか（id がなければ、だれか1人でも） */
  | { type: 'companionWith'; id?: string; value: boolean }
  /** 同行の空きがあるか */
  | { type: 'seatFree'; value: boolean }
  /** 感染しているか */
  | { type: 'infected'; value: boolean }
  /** 拠点のバリケードの段階（min〜max。なければ0〜3） */
  | { type: 'barricade'; min?: number; max?: number }
  /** いまの場面の隠し状態（hiddenStateRoll）が、この値か */
  | { type: 'hidden'; key: string; is: string }
  /** このランで、その出来事がもう起きたか */
  | { type: 'eventSeen'; id: string; value: boolean }
  /** このランのクエストのようす：open＝まだ終わっていない、ほかは、たどり着いた結末 */
  | { type: 'questState'; questId: string; state: 'open' | QuestEndingId }
  /** 主人公がだれか */
  | { type: 'character'; id: string }
  /** 謎を解く依頼：この周回の真相 */
  | { type: 'truth'; questId: string; id: string }
  /** 手がかりを見つけたか */
  | { type: 'clue'; questId: string; id: string; value: boolean }
  /** any の手がかりを、1つでも見つけたか（value が false なら、1つも見つけていないか） */
  | { type: 'clues'; questId: string; any: string[]; value: boolean }
  /** この周回で調べられる場所で、まだ調べていないか */
  | { type: 'spot'; questId: string; id: string }
  /** まだ調べられる回数が残っているか */
  | { type: 'searchLeft'; questId: string; value: boolean };

/** 次の場面。cases は、上から見て最初に条件に合ったもの（効果を反映したあとで決める）。どれにも合わなければ else */
export type NextRef = string | { byHidden: string; map: Record<string, string> } | { cases: { if: Condition[]; next: string }[]; else: string };

export interface OutcomeDef {
  text?: string;
  /** 結果の文を読むあいだの挿絵。まだ絵がなければ、場面の絵のまま */
  illust?: string;
  effects?: Effect[];
  fx?: Fx;
  next?: NextRef;
  /** 襲ってこない人を殴ってしまった（影の場面）。リザルトの「手にかけた人間」に数える */
  struck?: true;
  /** 隠し状態（hiddenStateRoll）の値ごとに、まるごと別の結果にする（影の正体）。書いたら、ほかの項目は使わない */
  byHidden?: { key: string; map: Record<string, OutcomeDef> };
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

/** ページの演出。決まった名前のものだけを使う（描き方は src/ui/game.ts） */
export type PageFx = Fx | 'blood' | 'jump';

/**
 * 場面の「ページ」。読むだけで、ゲームの状態は変えない。めくった位置は画面だけが覚えている（セーブしない）。
 * 絵・音楽は、次に変えるまで続く。効果音と演出は、そのページで1回だけ。
 */
export interface PageDef {
  text: string;
  /** このページを出す条件（満たさなければ、飛ばす） */
  if?: Condition[];
  /** 絵：場面のid、'enemy:（敵の絵のid）'＝顔の大写し、'scene'＝もとの場面に戻す */
  art?: string;
  /** 挿絵：このページのあいだだけ、場面の絵の代わりに出す（assets/scenes/scene_ev_（id）.png）。まだ絵がなければ、場面の絵のまま */
  illust?: string;
  /** 音楽：曲のid、'stop'＝止める、'scene'＝もとの曲に戻す */
  music?: string;
  /** 効果音のid（src/sound/data/sfx.ts） */
  sfx?: string;
  fx?: PageFx;
  /** めくるボタンの文字（「振り返る」など、主人公の動作）。なければ「次へ」 */
  next?: string;
  /** 主人公が心の中で思ったこと。文は（　）で囲み、画面では小さな顔と名前の札を付ける */
  thought?: boolean;
}

/** 導入の場面。ask があれば、ページのあとで1つ選ぶ（続きの文が変わるだけで、状態は変えない） */
export interface PrologueScene {
  /** 絵の上の帯に出す、時と場所 */
  title: string;
  period: '朝' | '昼' | '夕' | '夜';
  pages: PageDef[];
  /** 長雨の回でも、雨を降らせない（雨が降りはじめる前の話） */
  dry?: boolean;
  /** illust は、選ぶあいだ出しておく挿絵 */
  ask?: { text: string; illust?: string; choices: { label: string; pages: PageDef[] }[] };
}

/** 導入：前ぶれ → キャラごとの話 → 夜 → 街を出る理由 → 車。short は、2回目からの短い話 */
export interface PrologueText {
  omen: PrologueScene[];
  stories: Record<string, PrologueScene[]>;
  /** まだ話のないキャラ */
  other: PrologueScene[];
  night: PrologueScene[];
  why: Record<string, PrologueScene>;
  car: PrologueScene;
  short: PrologueScene;
}

export interface EventNodeDef {
  /** text と選択肢の前に、1枚ずつ読むページ */
  pages?: PageDef[];
  /** 選択肢といっしょに出す文。隠し状態の値ごとに変えられる（影の手がかり） */
  text: string | { byHidden: string; map: Record<string, string> };
  /** その文と選択肢を出しているあいだの挿絵（ページには出さない） */
  illust?: string;
  choices: ChoiceDef[];
}

export interface EventDef {
  id: string;
  title: string;
  area: string;
  /**
   * 'random' = 探索で抽選、'quest' = クエストの場面、'escape' = 脱出ルートの最後の危機、
   * 'shade' = 遭遇の前置き「影」（探索中と移動中の遭遇の代わりに出る）、
   * 'call' = 活路が見つかる「発生の場面」（ふだんの探索の代わりに出る）、'raid' = 拠点の襲撃。area '*' はどこでも
   */
  kind: 'random' | 'quest' | 'escape' | 'shade' | 'call' | 'raid';
  /** 拠点の襲撃（kind: 'raid'）の、相手と形 */
  raid?: RaidEventDef;
  weight: number;
  repeatPolicy: { maxPerRun: number };
  conditions: Condition[];
  hiddenStateRoll?: { key: string; table: { value: string; weight: number }[] };
  sceneId: string;
  /** 発生の場面（kind: 'call'）：見つかるクエストと、見つかる前の探索で足す「前ぶれ」（1つ目・2つ目） */
  questId?: string;
  omens?: [string, string];
  /**
   * このイベントのあいだ、ずっと出しておく挿絵（影の絵・発生の絵）。まだ絵がなければ、場所の絵のまま
   * （影だけは、仮の黒い影を重ねる。src/ui/art/shade.ts）
   */
  illust?: string;
  entryNode: string;
  nodes: Record<string, EventNodeDef>;
  /** 真相の断片のイベント：その断片をもう知っていれば（前のランを含む）出ない */
  fragment?: string;
  /** 仲間の加入イベント：その仲間にこのランでもう会っていれば出ない */
  companion?: string;
  /** 人間が相手のイベント（加藤の「顔が利く」が効く） */
  human?: boolean;
  /** 条件を満たすと、出やすさが factor 倍になる（人間のイベントと崩壊など） */
  boost?: { condition: Condition; factor: number };
}

// ---------------------------------------------------------------- クエスト

export interface QuestStageDef {
  id: string;
  area: string;
  eventId: string;
  label: string;
  /** ボス戦の場面か（始めた時点でサブクエストは消える） */
  boss?: boolean;
  /** この段階のあいだ、いっしょに選べる寄り道の段階 */
  side?: string[];
  /** 寄り道として選べる条件 */
  if?: Condition[];
}

/** 謎を解く依頼の真相。周回ごとに1つ */
export interface TruthDef {
  id: string;
  weight: number;
  /** 届けるもの（Aルートに要る）と、それが手に入る寄り道の段階 */
  itemId: string;
  stageId: string;
  /** 向き合う場面で、この真相を指す選択肢のid */
  answer: string;
}

export interface ClueDef {
  id: string;
  /** 見つけた場所の名前 */
  place: string;
  /** 真相ごとのメモの文 */
  texts: Record<string, string>;
  /** 調べる場面で選ぶ場所か */
  spot?: boolean;
  /** 決め手になる真相 */
  keyFor?: string[];
}

export interface MysteryDef {
  truths: TruthDef[];
  /** 調べる場面に出す場所の数、必ず出す場所、調べられる回数 */
  offerSpots: number;
  alwaysSpots: string[];
  searchLimit: number;
  /** はじめて決め手を見つけたときの絶望値 */
  keyDespair: number;
  clues: ClueDef[];
}

export type QuestEndingId = 'normal' | 'special' | 'cost';

export interface QuestEndingDef {
  id: QuestEndingId;
  title: string;
  /** クリアの仕方（A＝手間も危険も大きい、B＝ふつう、C＝楽で安全だが代償あり） */
  route: 'A' | 'B' | 'C';
  /** このルートでクリアしたときの経験値（A50・B30・C20） */
  xp: number;
  /** 後日談。結末の知らせ（text と手に入れたもの）の前に、1枚ずつ読む */
  epilogue?: PageDef[];
  text: string;
  effects: Effect[];
}

export interface QuestDef {
  id: string;
  title: string;
  partId: string;
  area: string;
  summary: string;
  /** 手帳の文。まだ見つけていないあいだ、場所の名前といっしょに一覧に出す（どんな部品が、なぜそこにありそうか。題名は書かない） */
  note: string;
  stages: QuestStageDef[];
  /** サブクエスト。謎を解く依頼では、寄り道が代わりになるので、なくてもよい */
  sub?: {
    id: string;
    title: string;
    summary: string;
    rewardText: string;
    rewardItemId?: string;
    stages: QuestStageDef[];
  };
  endings: QuestEndingDef[];
  /** 災厄の型の専用クエスト（その型のランで優先して選ぶ） */
  calamity?: string;
  /** 謎を解く依頼（真相・手がかり）。これがある依頼は「大きな依頼」（1周に2本） */
  mystery?: MysteryDef;
}

export interface PartDef {
  id: string;
  name: string;
}

// ---------------------------------------------------------------- 世界

/** 場所の描写の1つ。同じ枠（slot）のうち、条件に合う最初の1つだけを使う */
export interface AreaLine {
  slot: string;
  if?: Condition[];
  text: string;
  /** 同じ枠の、条件に合う mix の文から1つを選ぶ（時間がたつと変わる。同じ文が続くのを防ぐ） */
  mix?: boolean;
}

/** その場所に着いた時の場面。1回のランで1度だけ読む。上から見て、条件に合う、まだ読んでいない最初の1つを出す */
export interface ArrivalDef {
  id: string;
  if?: Condition[];
  /** 1枚ずつ読むページ */
  pages: PageDef[];
  /** 読み終わったあと、行動を選ぶ画面に出す文 */
  text: string;
  /** その文を出しているあいだの挿絵 */
  illust?: string;
}

export interface LocationDef {
  id: string;
  name: string;
  /** locked：地図に見えるが、まだ行けない地点 */
  kind: 'base' | 'area' | 'locked';
  risk: number;
  /** 都市マップ上の位置（マス目）と記号 */
  map: { x: number; y: number; icon: string };
  edges: string[];
  sceneId: string;
  description: string;
  /** 状況で変わる描写（なければ description）。並んだ順に枠を見て、3つまでつなげる */
  lines?: AreaLine[];
  /** 着いた時の場面（なければ「〇〇に着いた。」だけ） */
  arrivals?: ArrivalDef[];
  encounterPool: { enemyId: string; weight: number }[];
  lootPool: string;
}

/** 探索で見つかった物 */
export interface Find {
  kind: 'item' | 'material';
  id: string;
  qty: number;
}

export interface LootPoolDef {
  id: string;
  entries: { kind: 'item' | 'material'; id: string; qty: number; weight: number }[];
  rolls: number;
}

export interface WorldChangeDef {
  id: string;
  name: string;
  noticeText: string;
  description: string;
  effects: {
    blackout?: boolean;
    lootWaterHalf?: boolean;
    noWater?: boolean;
    riskUp?: { area: string; value: number };
    /** すべてのエリアの危険度が上がる */
    riskUpAll?: number;
    /** ニュースから街の情報と崩壊のヒントが消える（報道停止） */
    noNews?: boolean;
    /** 通れなくなる道（地点の組） */
    blockEdges?: [string, string][];
    /** 見つかりにくくなる素材・アイテム（探索で出る重みが半分） */
    lootScarce?: string[];
  };
}

export interface VehicleDef {
  id: string;
  name: string;
  seats: number;
  description: string;
  /** 修理にかかる時間（分）と、知力の判定の目標値 */
  repairMinutes: number;
  repairTarget: number;
  /** 取り付けられる強化の数 */
  upgradeSlots: number;
}

export interface EscapeRouteDef {
  id: string;
  name: string;
  description: string;
  /** 最後の危機のイベント */
  eventId: string;
  /** この崩壊が起きていると通れない */
  blockedBy: string[];
  /** この崩壊が起きていると危険になる（最後の危機の戦闘に dangerEnemy が1体加わる） */
  dangerBy: string[];
  /** 危険なときに、最後の危機の戦闘に加わる敵 */
  dangerEnemy: string;
}

/** 襲撃の相手：感染者・略奪者・この家の持ち主・去った仲間（呼ぶ者） */
export type RaidWho = 'echo' | 'human' | 'owner' | 'caller';
/** 拠点に戻った時か、休んだ時か */
export type RaidWhen = 'back' | 'rest';
/** 襲撃の確率の表：戻った時・昼に休んだ時・夜に休んだ時 */
export type RaidSlot = 'back' | 'day' | 'night';

export interface RaidEventDef {
  who: RaidWho;
  when: RaidWhen;
  /** 解読していると判定が有利になる相手 */
  enemyId?: string;
  /** 体力が半分以下で戻った時に決めておく、戦いにならない隠し状態の値。なければ、その時は出ない */
  quiet?: string;
}

/** 拠点の襲撃の数字（GDD C96）。確率はすべて% */
export interface RaidDef {
  /** 絶望値0〜24／25〜／50〜／75〜 の確率 */
  despair: Record<RaidSlot, number[]>;
  perCollapse: number;
  perBarricade: number;
  max: Record<RaidSlot, number>;
  /** 一度起きたら、この時間（分）は起きない */
  restMinutes: number;
  weights: Record<'echo' | 'human' | 'owner', number>;
  weightMods: { worldChange: string; weights: Partial<Record<'echo' | 'human' | 'owner', number>> }[];
  /** 崩壊のあと、敵が1体増える */
  more: { who: RaidWho; worldChange: string; enemyId: string }[];
  /** この数の崩壊のあと、まだ襲われていなければ、戻った時に必ず起きる */
  forceCollapses: number;
  /** 噛まれた仲間が、拠点へ来るまでの時間（噛まれてからの分） */
  callerMinutes: number;
  decodedBonus: number;
  /** 襲われた時の、仲間の恐怖 */
  fear: number;
  /** もめて逃げると、あとをつけてくる相手 */
  followers: string[];
  text: { win: Record<RaidWho, string>; followed: string; lost: string; robbed: string; bitten: string };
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
  cause?: 'despair' | 'hp' | 'mind' | 'infection';
  text: string;
  /** 仲間が同行しているときの結びの一文（{name} は仲間の名前） */
  companionText?: string;
  /** キャラごとの文（text のあと、仲間の一文の前） */
  characterText?: Record<string, string>;
  /** 最後にもう一度、全員に共通の締めの文 */
  closing?: string;
  /** 結末の絵（scene_ev_○○.png の○○）。まだ用意されていなければ、いまの場所の絵のまま */
  illust: string;
  /** キャラごとの結末の絵。用意されていれば、締めの文の前まではこちらを出す */
  characterIllust?: Record<string, string>;
  /** 仲間の台詞を、結末の文より先に読ませる（絵の中で仲間が眠っている結末など） */
  linesFirst?: boolean;
}

// ---------------------------------------------------------------- 仲間NPC（GDD 12章）

/** 同行しているあいだ、いつも効くバフ */
export type CompanionBuff =
  | { type: 'healBonus'; percent: number }
  | { type: 'moveDespairHalf' }
  | { type: 'foodDouble' }
  /** 戦闘のAPが増える（合計の上限は AP_CAP） */
  | { type: 'apBonus'; value: number }
  /** 拠点の工作で、いちばん多く使う素材が1つ少なくてすむ（2つ以上使うときだけ） */
  | { type: 'craftSave' }
  /** 精神力が減るとき、減る量が少なくなる。信頼が braveTrust 以上なら braveValue（ミオの勇気の場面） */
  | { type: 'mindLossReduce'; value: number; braveTrust?: number; braveValue?: number }
  /** 能力の判定に足す */
  | { type: 'checkBonus'; stat: Stat; value: number }
  /** 解読（観察）の判定に足す */
  | { type: 'decodeBonus'; value: number };

/** 戦闘で「〇〇に頼む」ときの中身（P4、GDD 12.1） */
export type CompanionRequestEffect =
  /** 敵1体にダメージ（noise：成功・失敗とも出る騒音） */
  | { type: 'attack'; damage: number; noise?: number }
  /** 人間の敵1体を退かせる（エコーズ・主には使えない） */
  | { type: 'intimidate' }
  /** エコーズ1体の応え方を1手明かす（人間には使えない） */
  | { type: 'listen' }
  /** 敵1体を止める（騒音は成功・失敗とも） */
  | { type: 'shout'; stunRounds: number; noise: number }
  /** 自分の体力を回復する */
  | { type: 'heal'; hp: number };

export interface CompanionRequest {
  /** ボタンに出す短い説明（例「包丁で切りつける」） */
  label: string;
  /** ボタンの名前に添える一言（例「包丁」）。狭い画面でも切れないように短く */
  short: string;
  effect: CompanionRequestEffect;
  /** 頼んだときに仲間が噛まれる確率（0〜1） */
  biteChance: number;
  successText: string;
  failText: string;
}

/** 専用コマンド（信頼が skillTrust 以上で働く） */
export type CompanionSkill =
  /** 咬傷の処置：感染の確定を一度だけ防ぐ */
  | { type: 'biteCare' }
  /** 裏道：移動時間が短くなる */
  | { type: 'backstreet'; minutes: number }
  /** 炊き出し：休むときに精神力がさらに回復する */
  | { type: 'soupKitchen'; mind: number }
  /** 修羅場慣れ：不意打ちを受けない */
  | { type: 'noAmbush' }
  /** 目利き：車の修理の判定に足す */
  | { type: 'repairBonus'; value: number }
  /** 顔が利く：人間のイベントの判定に足す */
  | { type: 'humanEventBonus'; value: number }
  /** 調べもの：1依頼に1回、イベントの判定に失敗したら振り直す */
  | { type: 'reroll' }
  /** 専用の力を持たない（守る相手） */
  | { type: 'none' };

export interface TalkLine {
  id: string;
  text: string;
  /** 大きいほど先に選ばれる */
  priority: number;
  when?: Condition[];
  minTrust?: number;
  maxTrust?: number;
}

export interface CompanionDef {
  id: string;
  name: string;
  fullName: string;
  kana: string;
  /** 人物画面に出す年齢 */
  age: number;
  role: string;
  profile: string;
  buff: CompanionBuff;
  buffText: string;
  skill: CompanionSkill;
  skillText: string;
  skillTrust: number;
  /** 戦闘で頼めること（ない仲間もいる：守る相手） */
  request?: CompanionRequest;
  startTrust: number;
  startFear: number;
  /** 感染して去ったあとに現れる「呼ぶ者」 */
  callerEnemyId: string;
  /** 呼ぶ者を倒すと手に入る遺品 */
  keepsakeItemId: string;
  /** 加わったときに教えてくれる作り方 */
  teachRecipe?: string;
  talk: TalkLine[];
  /** 同じ依頼のあいだに、もう一度話したときの短い一言 */
  short: string[];
  /** 去る前の気配（恐怖が高い） */
  warning: string;
  /** 恐怖で去るとき */
  farewell: string;
  /** 噛まれて去るとき */
  bittenFarewell: string;
  /** 一緒に脱出したとき */
  escapeLine: string;
}

export interface FragmentDef {
  id: string;
  title: string;
  text: string;
  /** 記録画面に出す、見つかる場所のヒント */
  hint: string;
}

export interface EscapeText {
  partsReady: string;
  repair: { success: string; partial: string; failure: string; notReady: string };
  departure: string;
}

export interface SafehouseText {
  /** 拠点の部屋。名前と説明（ガレージは、部品がそろったとき・車が直ったときの説明もある） */
  rooms: {
    living: { name: string; text: string };
    back: { name: string; text: string };
    garage: { name: string; text: string; ready: string; repaired: string };
  };
  /** 作業台・車の改造・物置の画面の説明 */
  screens: { workbench: string; kitchen: string; modify: string; storage: string };
  cook: { fear: string };
  bath: { done: string; noWater: string };
  news: { tv: string; radio: string; silent: string; hints: Record<string, string>; noHint: string };
  barricade: { done: string; max: string; levels: string[] };
  /** bleeding・infected：休めない時に、ボタンに出すわけ */
  rest: { done: string; raided: string; barricaded: string; bleeding: string; infected: string };
  /** 傷口を縛る（布がある時・ない時） */
  tend: { cloth: string; bare: string };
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
  vehicles: VehicleDef[];
  escapeRoutes: EscapeRouteDef[];
  raid: RaidDef;
  companions: CompanionDef[];
  fragments: FragmentDef[];
  levelTraits: LevelTraitDef[];
  shop: ShopDef;
  combatText: CombatText;
  text: {
    prologue: PrologueText;
    broadcasts: { id: string; maxDespair: number; text: string }[];
    safehouse: SafehouseText;
    /** 探索で物を見つけた時の文（after：出来事が片づいたあと、fled：逃げたあと、moved：ほかの場所へ移っていた時、full：持ちきれない時） */
    explore: { found: string; none: string; after: string; fled: string; moved: string; full: string };
    /** 拠点で最初に見せる手帳の、書き出しの文 */
    notebook: { title: string; text: string };
    /** レベルアップの演出の文。上がったあとのレベルが小さい順（最後の文は、それより上のレベルでも使う） */
    levelUp: { level: number; text: string }[];
    escape: EscapeText;
    /** 戦闘の結果画面。倒さずに終わったときの見出しと描写（{name} は敵の名前） */
    combatEnd: Record<Exclude<CombatEnd, 'felled'>, { title: string; text: string }>;
    /** 感染したとき・段階が進んだときの知らせ */
    infection: { infected: string; fever: string; late: string };
  };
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
  /** 結果を読むあいだの挿絵 */
  illust?: string;
}

export type CheckResult = 'success' | 'partial' | 'failure';

/** 直前の操作で振ったサイコロ（イベントの選択肢と車の修理）。画面のサイコロの演出に使うだけで、ルールには効かない */
export interface RollView {
  stat: Stat;
  /** 出目に足した値 */
  mod: number;
  target: number;
  /** 振った順の出目。律の助言で振り直したときだけ2つになる */
  dice: { roll: number; result: CheckResult }[];
  /** 振り直しを助けた仲間の名前 */
  helper?: string;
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
  intent: IntentKind | 'stunned' | 'left';
  stun: number;
  answered: number;
  /** 応えられて戦闘から離れていった（倒したことにはならない） */
  gone?: boolean;
  /** 次の噛みつき・殴りが、力をためた大きな一撃になる（前のターンに前ぶれを出す。古いセーブにはない） */
  heavy?: boolean;
  /** 応え方を間違えて激昂した分の攻撃力上昇 */
  rage: number;
  /** 最後の応え方が正しかった（台詞を選ぶためだけに使う） */
  calm?: boolean;
  /** この1体の正しい応え方（options の番号） */
  answer: number[];
  /** この1体について分かっている手数 */
  known: number;
  decoded: boolean;
  dead: boolean;
  /** 狙った攻撃で喉を打たれ、叫べなくなった */
  silenced?: boolean;
}

export interface CombatAction {
  action: CombatActionId;
  target?: number;
  /** 料理を食べる：どの料理か */
  itemId?: string;
  /** 残響に応える：選んだ応え方の順番（options の番号） */
  sequence?: number[];
  /** 仲間に頼む：頼む相手 */
  companionId?: string;
}

export type CombatActionId =
  | 'attack'
  | 'strong'
  | 'push'
  | 'guard'
  | 'decoy'
  | 'aim'
  | 'heal'
  | 'eat'
  | 'shake'
  | 'observe'
  | 'answer'
  | 'flee'
  | 'ask'
  | 'talk'
  | 'throw';

/**
 * その戦闘だけの、始まりの有利・不利（影の場面の結果）。
 * heard＝声を聞いた、braced＝身構えた、sprained＝足をくじいた、loud＝響いた音、struck＝先に殴った
 */
export type CombatEdge = 'heard' | 'braced' | 'sprained' | 'loud' | 'struck';

/** その戦闘だけの登場文（始まり方ごと）。不意打ちには、不意打ちを防いだときの normal も書く */
export type CombatOpen = Partial<Record<'first' | 'normal' | 'ambush', string>>;

export interface CombatState {
  round: number;
  /** その戦闘だけの、始まりの有利・不利（古いセーブにはない） */
  edge?: CombatEdge;
  /** 最初のターンに、敵の欄に出す台詞（影の場面で聞いた声の続き） */
  voice?: string;
  /** 屋内の戦闘（火炎瓶を投げられない） */
  indoor?: boolean;
  enemies: EnemyState[];
  noise: number;
  reinforcements: number;
  nextUid: number;
  restrained: boolean;
  /** 掴んでいる敵の uid（この敵がいなくなれば腕が離れる。古いセーブにはない） */
  grabber?: number;
  offBalance: boolean;
  guard: boolean;
  aim: number;
  /** 直前のラウンドの出来事 */
  roundLog: string[];
  onWin: string | null;
  bossFight: boolean;
  /** 拠点襲撃の戦闘（撃退すると絶望値が下がる） */
  raid?: boolean;
  /** 先制・不意打ち */
  opening: 'first' | 'normal' | 'ambush';
  over: null | 'win' | 'fled' | 'lose';
  summary: string[];
  /** この戦闘で、もう頼んだ仲間（1人につき1戦闘1回。古いセーブにはない） */
  asked?: string[];
  /** これまでのターンの出来事（直前のターンは roundLog。古いセーブにはない） */
  history?: CombatTurn[];
  /** 戦闘が始まったときの自分のようす（結果画面で比べる。古いセーブにはない） */
  before?: CombatBefore;
  /** 語りの文で、それぞれ最後に使った番号（続けて同じ文を出さないため） */
  said?: Record<string, number>;
  /** 直前の文の始まり方（「葵は」が続かないように） */
  saidHead?: string;
  /** 倒した敵の uid（倒した順） */
  felled?: number[];
  /** 戦闘が終わったときの結果（結果画面に出す） */
  result?: CombatResult;
}

/** 1ターンの出来事。round 0 は戦闘の始まり */
export interface CombatTurn {
  round: number;
  lines: string[];
}

export interface CombatBefore {
  hp: number;
  mind: number;
  despair: number;
  infection: number | null;
  conditions: string[];
  weapon: string | null;
  armor: string | null;
  /** 同行していた仲間 */
  mates: string[];
}

/** 戦闘の結末：倒した・応えて去らせた・人間が引き下がった・自分が逃げた */
export type CombatEnd = 'felled' | 'left' | 'human' | 'fled';

export interface CombatResult {
  end: CombatEnd;
  /** 見出しと絵に使う敵（主がいれば主、いなければ最後の1体） */
  enemyId: string;
  /** enemyId のほかに、同じ結末になった敵の数 */
  others: number;
  turns: number;
  hp: [number, number];
  mind: [number, number];
  despair: [number, number];
  infection: [number | null, number | null];
  /** 新しくついた状態（id） */
  conditions: string[];
  xp: number;
  /** 上がったレベルの数 */
  levels: number;
  /** 拾った物（「布 +1」など） */
  loot: string[];
  /** 壊れた武器・防具（アイテムのid） */
  broken: string[];
  /** 噛まれた仲間（id） */
  bitten: string[];
  /** そのほかの出来事 */
  notes: string[];
}

export interface QuestState {
  questId: string;
  /** 本編の今の段階（終わったら null） */
  stageId: string | null;
  sub: 'hidden' | 'active' | 'done' | 'expired';
  subStageId: string | null;
  done: boolean;
  endingId: QuestEndingId | null;
  /** まだ見つけていないクエストだけが持つ。見つけたら消す（前の版のセーブにはないので、見つけたあととして読む） */
  lead?: QuestLead;
}

/** 街で見つけるまでの数え方。周の始めに、シードから決める */
export interface QuestLead {
  /** そのエリアを何回探索したら見つかるか（1〜3） */
  at: number;
  /** これまでに数えた回数 */
  count: number;
  /** 同じエリアに2本あるときの順番（小さいほうから1本ずつ数える） */
  order: number;
}

export interface Notice {
  title: string;
  text: string;
  changes: string[];
  /** 手帳：文の下に、まだ見つけていない活路の一覧を出す */
  view?: 'notebook';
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
  level: number;
  xp: number;
  /** まだ選んでいないレベルアップの数 */
  pendingLevelUps: number;
  /** レベルアップで取った特性のid（候補はシードとレベルから決まるので、保存しない） */
  levelTraits: string[];
  /** 感染度（GDD 6.3）。感染していなければ null */
  infection: number | null;
  /** 感染が進む時間のたまり（分）。60分ごとに+5 */
  infectionBank: number;
  /** 抑制薬で進行が止まっている時刻（この時刻まで止まる） */
  suppressedUntil: number;
  /** 手製のランタン：この時刻まで夜の不利がない */
  lightUntil?: number;
  /** いま効いている料理（1つだけ）と、効き目が切れる時刻 */
  meal?: { itemId: string; until: number };
  /** 七海［処置の手順］の判定を使ったか（1ランに1回） */
  biteCareUsed: boolean;
}

export interface CompanionState {
  id: string;
  /** with：同行中、bitten：噛まれた（数時間後に去る）、left：恐怖で去った、lost：感染して去った（呼ぶ者になりうる） */
  status: 'with' | 'bitten' | 'left' | 'lost';
  trust: number;
  fear: number;
  /** 去る前の気配の会話を出したか */
  warned: boolean;
  /** この依頼のあいだに、もう話したか */
  talked: boolean;
  /** 話した台詞（同じ台詞は繰り返さない） */
  spoken: string[];
  shortCount: number;
  /** 噛まれた時刻 */
  bittenAt: number | null;
  /** 専用コマンドを使った回数（咬傷の処置は1回まで、源さんは移動の回数） */
  uses: number;
  /** この依頼のあいだに専用の力を使ったか（律の調べもの） */
  usedThisQuest?: boolean;
  /** 呼ぶ者として、もう現れない（倒した） */
  callerDone: boolean;
}

/**
 * リザルト画面に出す、このランの記録。
 * 「?」の項目は、リザルト画面を作り直したとき（GDD C71）に足した。前の版のセーブにはないので、
 * 途中から数えはじめず（少ない数を本当の記録に見せない）、画面には「記録なし」と出す。
 */
export interface RunStats {
  explores: number;
  battles: number;
  /** 戦闘で倒した数（感染者と人間の合計） */
  kills: number;
  fled: number;
  crafted: number;
  /** いちばん高かった絶望値 */
  despairMax?: number;
  /** 倒した感染者 */
  echoes?: number;
  /** 手にかけた人間（戦闘で殺した人と、影の場面で殴ってしまった人） */
  humans?: number;
  /** 食べた料理（捨てた分は入れない） */
  dishes?: number;
  /** 出会った影と、そのうち戦わずに済んだ数 */
  shades?: number;
  shadesPassed?: number;
}

export interface RunState {
  runId: string;
  contentVersion: number;
  seed: number;
  rng: { algorithm: 'mulberry32'; state: number };
  phase: Phase;
  /** 1日目0:00からの経過分 */
  clock: number;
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
  /** 完全に解読した敵（応え方がすべて分かっている） */
  decoded: string[];
  /** 種類ごとに、分かっている「決まった手」の数（1体ごとに違う手は含まない） */
  echoKnown: Record<string, number>;
  /** セーフハウス：今のクエストで使った設備、バリケードの段階、物置 */
  /** 襲撃（どれも前の版のセーブにはない）：lastRaid 最後に襲われた時刻、forcedRaid 必ず起きる襲撃がもう起きたか、followed あとをつけられているか（new はまだ知らせていない） */
  base: { used: string[]; barricade: number; storage: InvEntry[]; installed?: string[]; lastRaid?: number; forcedRaid?: true; followed?: 'new' | 'told' };
  parts: string[];
  /** このランで選ばれたクエスト（部品1種につき1本、計5本） */
  quests: QuestState[];
  /** いま場面を進めているクエスト（クエストの効果はこれに効く） */
  currentQuestId: string | null;
  /** 脱出車両：修理済みか、取り付けた強化 */
  vehicle: { repaired: boolean; upgrades: string[]; repairTries: number };
  worldChanges: string[];
  /** 次のクエスト解決で起きる崩壊（ニュースのヒントと一致させるため、先に決めておく） */
  nextWorldChange: string | null;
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
  /** 着いた時の場面：いま読んでいる場面のid（なければ null）と、このランで読んだ場面のid。前の版のセーブにはない */
  arriving?: string | null;
  arrivals?: string[];
  /** 直前の操作でサイコロを振ったときだけ入る（次の操作で消える） */
  lastRoll?: RollView;
  /** tags：選ばれた結末以外に達成した結末（GDD 14.3）。routeId：通った脱出ルート（脱出の途中で倒れたときも入る） */
  outcome: null | { kind: 'clear' | 'defeat'; endingId: string; routeId?: string; tags?: string[] };
  /** 拠点から依頼に出発し、途中で遭遇したときに、戦闘のあとで始める場面 */
  pendingQuestStage: { questId: string; stageId: string } | null;
  /** 探索が出来事や戦闘になったので、片づいてから出す「前ぶれ」 */
  pendingOmen?: { questId: string; index: 0 | 1 };
  /** 場所ごとの探索の回数。見つかる物は、シードとこの回数で決まる */
  areaExplores?: Record<string, number>;
  /** 出来事や戦いが片づいたあとに拾う物。fled：逃げて終わった */
  pendingFinds?: { area: string; finds: Find[]; fled?: boolean };
  stats: RunStats;
  revision: number;
  /** 仲間（加わった順） */
  companions: CompanionState[];
  /** 物々交換の店（P4） */
  shop: ShopState;
  /** このランで見つけた真相の断片 */
  fragments: string[];
  /** 前のランから引き継いだもの（周回の記録、GDD 14.2）。ランの開始時に決まる */
  carry: { fragments: string[]; decoded: string[] };
  /** このランで出会ったエコーズ（図鑑用） */
  seenEnemies: string[];
}

export type Command =
  | { type: 'begin' }
  | { type: 'travel'; to: string }
  /** 着いた時の場面を読み終わった */
  | { type: 'arrive' }
  | { type: 'explore' }
  | { type: 'questDepart'; questId: string; stageId: string }
  | { type: 'repair' }
  | { type: 'escape'; routeId: string }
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
  | { type: 'ackNotice' }
  | { type: 'levelUp'; choice: Stat | 'hp' | 'mind' | 'trait'; traitId?: string }
  | { type: 'baseAction'; action: BaseActionId }
  | { type: 'deposit'; index: number }
  | { type: 'withdraw'; index: number }
  | { type: 'talk'; companionId: string }
  | { type: 'shop'; action: 'enter' | 'leave' }
  | { type: 'shopSell'; kind: 'item'; index: number }
  | { type: 'shopSell'; kind: 'material'; id: string }
  | { type: 'shopBuy'; slot: number };

export type BaseActionId = 'tend' | 'bath' | 'news' | 'barricade';

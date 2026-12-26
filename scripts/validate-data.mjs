// data/ 以下のJSONを検証する（GDD 16.1、テストT13・T19）。
// - JSONとして読めること、idの重複がないこと
// - 参照先（アイテム、素材、敵、状態、イベント、場面）が存在すること
// - イベントの形式：選択肢2〜3個、判定なしが最低1つ、効果は2つまで、数値が基準内
// - 場面がすべて入口からたどり着けること
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 戦闘の語り：1文は26字まで・3行まで。使えない {…} がないか、感染者を「冷たい」と書いていないか */
function checkNarration(o, where, vars, errors) {
  if (o === undefined) return;
  if (typeof o === 'string') {
    if (where.endsWith('.who')) return;
    if (!o) errors.push(`${where}: 文が空`);
    if (o.split('\n').length > 3) errors.push(`${where}: 3行まで（${o}）`);
    for (const l of o.split('\n')) if (l.replace(/\{\w+\}/g, '〇〇').length > 26) errors.push(`${where}: 1行は26字まで（${l}）`);
    for (const m of o.matchAll(/\{(\w+)\}/g)) if (!vars.includes(m[1])) errors.push(`${where}: 使えない印 {${m[1]}}`);
    if (o.includes('雨') && !where.includes('flee.rain')) errors.push(`${where}: 雨は長雨の回だけなので書かない（${o}）`);
    if (o.includes('冷た')) errors.push(`${where}: 感染者は熱があるので「冷たい」と書かない（${o}）`);
  } else if (Array.isArray(o)) {
    if (!o.length) errors.push(`${where}: 文が1つもない`);
    for (const x of o) checkNarration(x, where, vars, errors);
  } else for (const [k, v] of Object.entries(o)) checkNarration(v, `${where}.${k}`, vars, errors);
}

/**
 * エコーズの台詞（GDD 13.3）：漢字とカタカナだけ。正しく応えられたとき（right）だけ、ひらがなに戻る。
 * 記号・文字化けは1つに3文字まで、長さは22文字まで（スマホで2行）。{player} は2文字と数える
 */
const SPEECH_KINDS = { meet: 1, murmur: 2, rage: 1, fall: 1, fallCalm: 1, right: 1 };
const SPEECH_OPTIONAL = ['hurt', 'wrong'];
function checkSpeech(e, errors) {
  const sp = e.echo?.speech;
  if (!sp) return void errors.push(`enemy ${e.id}: 残響の台詞（echo.speech）がありません`);
  for (const [k, min] of Object.entries(SPEECH_KINDS)) if (!(sp[k]?.length >= min)) errors.push(`enemy ${e.id}: 台詞 ${k} は${min}つ以上`);
  const seen = new Set();
  for (const [k, lines] of Object.entries(sp)) {
    if (!(k in SPEECH_KINDS) && !SPEECH_OPTIONAL.includes(k)) errors.push(`enemy ${e.id}: 知らない台詞の種類 "${k}"`);
    for (const line of lines) {
      const where = `enemy ${e.id}: 台詞「${line}」`;
      const text = line.replaceAll('{player}', '名前');
      if (/[ぁ-ゖ]/.test(text) !== (k === 'right')) errors.push(`${where}は、${k === 'right' ? 'ひらがなに戻す' : 'ひらがなを使わない'}`);
      if ((text.match(/[■□※〒×#縺繧譁謇]/g) ?? []).length > 3) errors.push(`${where}の記号が多い（3文字まで）`);
      if (text.length > 22) errors.push(`${where}が長い（22文字まで）`);
      if (seen.has(line)) errors.push(`${where}が重なっている`);
      seen.add(line);
    }
  }
}

/** 舞台は1989年（GDD 13.1）。この年にまだない・当時は使わない言葉を、画面に出る文章に入れない */
const TOO_NEW = ['スマホ', 'スマートフォン', '携帯電話', 'メール', 'インターネット', 'SNS', '動画', '配信', 'カーナビ', 'ドライブレコーダー', 'LED', 'ペットボトル', 'ポイントカード', '看護師', '保育士'];
function checkEra(value, file, errors) {
  if (typeof value === 'string') {
    for (const w of TOO_NEW) if (value.includes(w)) errors.push(`${file}: 1989年に合わない言葉「${w}」：${value.slice(0, 40)}`);
  } else if (value && typeof value === 'object') for (const v of Object.values(value)) checkEra(v, file, errors);
}

const STATS = ['STR', 'AGI', 'INT', 'PER', 'WIL', 'CHA'];

export function validate(root) {
  const errors = [];
  const ids = new Map();
  const files = {};
  let count = 0;

  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith('.json')) {
        count++;
        const rel = relative(root, path).replaceAll('\\', '/');
        try {
          files[rel] = JSON.parse(readFileSync(path, 'utf8'));
        } catch (e) {
          errors.push(`${rel}: JSONとして読めません (${e.message})`);
        }
      }
    }
  };
  walk(root);
  if (errors.length) return { errors, count, idCount: 0 };
  for (const [file, data] of Object.entries(files)) checkEra(data, file, errors);

  const get = (rel) => {
    if (!(rel in files)) {
      errors.push(`${rel} がありません`);
      return undefined;
    }
    return files[rel];
  };

  const characters = get('characters/characters.json') ?? [];
  const items = get('items/items.json') ?? [];
  const materials = get('materials/materials.json') ?? [];
  const recipes = get('recipes/recipes.json') ?? [];
  const conditions = get('conditions/conditions.json') ?? [];
  const enemies = get('enemies/enemies.json') ?? [];
  const locFile = get('locations/locations.json') ?? { locations: [], lootPools: [] };
  const world = get('world_changes/world_changes.json') ?? { worldChanges: [], calamities: [], parts: [] };
  const endings = get('endings/endings.json') ?? [];
  const escape = get('escape/escape.json') ?? { vehicles: [], routes: [], raid: null, events: [] };
  const companions = get('companions/companions.json') ?? [];
  const fragments = get('fragments/fragments.json') ?? [];
  const levelTraits = get('traits/level_traits.json') ?? [];
  const shop = get('shop/shop.json');
  const questFiles = Object.keys(files).filter((k) => k.startsWith('quests/')).map((k) => files[k]);
  const questEventsOf = new Map(questFiles.map((q) => [q.quest?.id, q.events ?? []]));
  const events = [
    ...Object.keys(files).filter((k) => k.startsWith('events/')).flatMap((k) => files[k]),
    ...questFiles.flatMap((q) => q.events ?? []),
    ...(escape.events ?? []),
  ];
  const quests = questFiles.map((q) => q.quest);

  const register = (list, where) => {
    for (const x of list) {
      if (!x || typeof x.id !== 'string') {
        errors.push(`${where}: idのない項目があります`);
        continue;
      }
      const key = `${where}:${x.id}`;
      if (ids.has(key)) errors.push(`${where}: id "${x.id}" が重複しています`);
      ids.set(key, true);
    }
  };
  register(characters, 'character');
  register(items, 'item');
  register(materials, 'material');
  register(recipes, 'recipe');
  register(conditions, 'condition');
  register(enemies, 'enemy');
  register(locFile.locations, 'location');
  register(locFile.lootPools, 'lootPool');
  register(world.worldChanges, 'worldChange');
  register(world.calamities, 'calamity');
  register(world.parts, 'part');
  register(endings, 'ending');
  register(events, 'event');
  register(quests, 'quest');
  register(escape.vehicles ?? [], 'vehicle');
  register(escape.routes ?? [], 'route');
  register(companions, 'companion');
  register(fragments, 'fragment');
  register(levelTraits, 'levelTrait');

  // 武器の重さ（P4）：攻撃のAPが決まるので、付け忘れ・書き間違いを止める
  const WEIGHTS = ['light', 'normal', 'heavy'];
  for (const it of items) {
    if (it.category === 'weapon' && !it.weapon) errors.push(`item ${it.id}: 武器なのに weapon がない`);
    if (it.weapon && !WEIGHTS.includes(it.weapon.weight)) errors.push(`item ${it.id}: 武器の重さ（weight）は ${WEIGHTS.join('/')} のどれか`);
    if (it.weapon?.strongApCut !== undefined && !(Number.isInteger(it.weapon.strongApCut) && it.weapon.strongApCut >= 1 && it.weapon.strongApCut <= 2)) errors.push(`item ${it.id}: 強攻撃のAPの減り（strongApCut）は1〜2`);
  }

  // アイテムの種類と、種類ごとの数値（P4後半⑤）
  const CATEGORIES = ['weapon', 'armor', 'accessory', 'decoy', 'throw', 'medical', 'food', 'key', 'tool', 'vehicle', 'base'];
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  for (const it of items) {
    if (!CATEGORIES.includes(it.category)) errors.push(`item ${it.id}: 知らない種類 "${it.category}"`);
    if (it.category === 'throw' && !(it.throw && int(it.throw.damage, 1, 10) && int(it.throw.noise, 0, 10))) errors.push(`item ${it.id}: 投げる物には throw（damage 1〜10、noise 0〜10）が要る`);
    if (it.category !== 'throw' && it.throw) errors.push(`item ${it.id}: throw は投げる物（throw）にだけつける`);
    // リザルトの「口にした食料・水」に足す数。付け忘れると、食べても記録に残らない（どちらにも数えない物は {}）
    if (it.dish && it.category !== 'food') errors.push(`item ${it.id}: dish は食べ物・飲み物（food）にだけつける`);
    const meal = it.use?.meal;
    if (meal && !(it.dish && meal.label && ['endure', 'ap', 'mindGuard', 'power'].includes(meal.effect) && int(meal.value, 1, 3) && (meal.smell === undefined || int(meal.smell, 1, 2)) && !it.use.hp && !it.use.mind)) errors.push(`item ${it.id}: しばらく効く料理（meal）は、dish で、名前（label）・種類（effect：endure・ap・mindGuard・power）・値1〜3・匂い（smell）1〜2。回復とはいっしょにしない`);
    if (it.use?.fear !== undefined && !(it.dish && int(it.use.fear, -5, -1))) errors.push(`item ${it.id}: 仲間の恐怖（fear）は料理だけで、-5〜-1`);
    if (it.category === 'base' && !it.base) errors.push(`item ${it.id}: 拠点のしかけには base が要る`);
    if (it.armor?.shakeBonus !== undefined && !int(it.armor.shakeBonus, 1, 3)) errors.push(`item ${it.id}: 振りほどく補正（shakeBonus）は1〜3`);
    if (it.use?.light !== undefined && !(int(it.use.light, 60, 720) && it.use.light % 60 === 0)) errors.push(`item ${it.id}: 明かりの時間（light）は60〜720分、60分単位`);
  }

  const has = (kind, id) => ids.has(`${kind}:${id}`);
  const ref = (kind, id, where) => {
    if (!has(kind, id)) errors.push(`${where}: ${kind} "${id}" が見つかりません`);
  };

  for (const ch of characters) {
    if (!Number.isInteger(ch.age) || ch.age < 1) errors.push(`character ${ch.id}: 年齢（age）は1以上の整数`);
    if (!/^[ァ-ヶー]+ [ァ-ヶー]+$/.test(ch.kana ?? '')) errors.push(`character ${ch.id}: フリガナ（kana）はカタカナで、姓と名の間に空白を1つ`);
    if (!Array.isArray(ch.quote) || !ch.quote.length || ch.quote.some((t) => typeof t !== 'string' || !t || t.length > 7 || /[「」|]/.test(t)) || ch.quote.join('').length > 30) errors.push(`character ${ch.id}: ひと言（quote）は改行してよい所で区切る（1つ7文字、全部で30文字まで。「」は付けない）`);
    if (typeof ch.profile !== 'string' || ch.profile.length < 80 || ch.profile.length > 200) errors.push(`character ${ch.id}: プロフィール（profile）は80〜200文字`);
    if (typeof ch.job !== 'string' || !ch.job) errors.push(`character ${ch.id}: 職業（job）がない`);
    for (const s of STATS) if (typeof ch.stats?.[s] !== 'number' || ch.stats[s] < 1 || ch.stats[s] > 10) errors.push(`character ${ch.id}: ${s} は1〜10`);
    if (!Array.isArray(ch.traitSets) || ch.traitSets.length !== 2) errors.push(`character ${ch.id}: 特性セットは2つ`);
    for (const set of ch.traitSets ?? []) {
      for (const it of set.startingItems ?? []) ref('item', it.itemId, `character ${ch.id}/${set.id}`);
      for (const m of set.startingMaterials ?? []) ref('material', m.materialId, `character ${ch.id}/${set.id}`);
      for (const e of set.effects ?? []) {
        if (e.type === 'predecoded') ref('enemy', e.enemyId, `character ${ch.id}/${set.id}`);
        if (e.type === 'recipes') for (const id of e.ids) ref('recipe', id, `character ${ch.id}/${set.id}`);
      }
    }
  }
  // 解放キャラ（GDD 14.1）：条件は記録画面で確かめられ、勝利以外でも満たせる。断片の数は用意した数以下
  for (const ch of characters) {
    if (!ch.unlock) continue;
    if (ch.unlock.type !== 'fragments') errors.push(`character ${ch.id}: 解放条件の種類は fragments`);
    if (!(ch.unlock.count >= 1 && ch.unlock.count <= fragments.length)) errors.push(`character ${ch.id}: 解放に必要な断片の数は1〜${fragments.length}`);
    if (!ch.unlock.text) errors.push(`character ${ch.id}: 解放条件の説明（text）がない`);
  }
  if (!characters.some((ch) => ch.available && !ch.unlock)) errors.push('character: 最初から選べるキャラがいない');
  // レベルアップの特性（P3手直し）：共通は3つ以上、キャラ専用は各キャラ1つ以上。効果は知っている種類だけ
  const TRAIT_TYPES = ['apBonus', 'showNoiseNumber', 'dangerSense', 'predecoded', 'extraEvents', 'mindLossReduce', 'craftTimeHalf', 'healBonus', 'noNightPenalty', 'repairHalf', 'fatigueInterval', 'recipes', 'upgradeSlots', 'biteCare', 'fearHalf', 'fragmentSense', 'trustBonus', 'fleeBonus', 'maxUp', 'noiseReduce', 'lootExtra', 'findExtra', 'decodeBonus', 'accuracyBonus', 'pushBonus', 'restBonus', 'restCure', 'talkBonus', 'moveMinutes', 'firstStrike', 'cookSave', 'repairBonus', 'apCost', 'infectionSlow', 'newsPrecise', 'checkBonus'];
  const ACTIONS = ['attack', 'strong', 'push', 'guard', 'decoy', 'aim', 'heal', 'shake', 'observe', 'answer', 'flee', 'talk'];
  for (const set of characters.flatMap((ch) => ch.traitSets ?? [])) for (const e of set.effects ?? []) if (!TRAIT_TYPES.includes(e.type)) errors.push(`traitSet ${set.id}: 知らない特性の効果 "${e.type}"`);
  if (levelTraits.filter((x) => !x.characterId).length < 3) errors.push('levelTrait: 共通の特性は3つ以上');
  for (const ch of characters) if (!levelTraits.some((x) => x.characterId === ch.id)) errors.push(`levelTrait: ${ch.id} の専用の特性がない`);
  for (const lt of levelTraits) {
    const w = `levelTrait ${lt.id}`;
    if (!lt.name || !lt.description) errors.push(`${w}: name と description が必要`);
    if (lt.characterId) ref('character', lt.characterId, w);
    if (!Array.isArray(lt.effects) || lt.effects.length === 0) errors.push(`${w}: 効果がない`);
    for (const e of lt.effects ?? []) {
      if (!TRAIT_TYPES.includes(e.type)) errors.push(`${w}: 知らない特性の効果 "${e.type}"`);
      if ('chance' in e && !(e.chance > 0 && e.chance <= 1)) errors.push(`${w}: chance は0より大きく1以下`);
      if (e.type === 'findExtra') {
        ref(e.kind === 'item' ? 'item' : 'material', e.id, w);
        if (e.area) ref('location', e.area, w);
      }
      if (e.type === 'accuracyBonus') for (const id of e.weaponIds ?? []) ref('item', id, w);
      if (e.type === 'apCost' && !ACTIONS.includes(e.action)) errors.push(`${w}: 知らない行動 "${e.action}"`);
      if (e.type === 'checkBonus' && !STATS.includes(e.stat)) errors.push(`${w}: 知らない能力値 "${e.stat}"`);
      if (e.type === 'maxUp' && !(e.hp >= 0 && e.mind >= 0 && e.hp + e.mind > 0)) errors.push(`${w}: maxUp の値`);
    }
  }
  for (const r of recipes) {
    for (const m of r.materials) ref('material', m.materialId, `recipe ${r.id}`);
    if (![30, 60].includes(r.minutes)) errors.push(`recipe ${r.id}: 作る時間は30分か60分`);
    if (r.kitchen ? !r.cookText || !items.find((i) => i.id === r.resultItemId)?.dish : items.find((i) => i.id === r.resultItemId)?.dish) errors.push(`recipe ${r.id}: 料理（dish）は台所のレシピ（kitchen）で、作ったときの文（cookText）が要る`);
    ref('item', r.resultItemId, `recipe ${r.id}`);
  }
  const combatText = get('text/combat.json') ?? {};
  for (const [id, style] of Object.entries(combatText.styles ?? {})) {
    ref('item', id, 'combat.json styles');
    if (!combatText.hit?.[style] || !combatText.strong?.[style]) errors.push(`combat.json: 武器の種類 ${style} の文（hit・strong）がない`);
  }
  for (const i of items) if (i.category === 'weapon' && !combatText.styles?.[i.id]) errors.push(`combat.json: 武器 ${i.id} の種類（styles）がない`);
  if (!combatText.endure?.length) errors.push('combat.json: 雑炊でこらえた時の文（endure）がない');
  checkNarration({ ...combatText, styles: undefined }, 'combat.json', ['me', 'who', 'weapon', 'item', 'enemy'], errors);
  for (const e of enemies) {
    if (e.groupChance !== undefined && !(e.groupChance > 0 && e.groupChance <= 1)) errors.push(`enemy ${e.id}: いっしょに現れる確率（groupChance）は0より大きく1以下`);
    if (e.groupChance !== undefined && e.isBoss) errors.push(`enemy ${e.id}: ボスに groupChance は使わない`);
    if (e.screamNoise !== undefined && !(Number.isInteger(e.screamNoise) && e.screamNoise >= 1 && e.screamNoise <= 3)) errors.push(`enemy ${e.id}: 叫びの騒音（screamNoise）は1〜3の整数`);
    if (typeof e.fallText !== 'string' || !e.fallText || e.fallText.length > 70) errors.push(`enemy ${e.id}: 倒れたときの描写（fallText）は1〜70字`);
    else if (e.fallText.includes('雨')) errors.push(`enemy ${e.id}: 倒れたときの描写に雨を書かない（雨は長雨の回だけ）`);
    // 二つ名：感染者は必須（呼ぶ者＝元の仲間は、本人の名前のまま）。スマホの敵の欄に入る8文字まで
    if (e.echo && !e.id.startsWith('EN15_') && !e.epithet) errors.push(`enemy ${e.id}: 二つ名（epithet）がない`);
    if (e.epithet && (e.epithet.length > 8 || enemies.some((x) => x !== e && x.epithet === e.epithet))) errors.push(`enemy ${e.id}: 二つ名は8文字まで・重複なし（${e.epithet}）`);
    // 戦闘の語り：する行動のぶんの文がそろっているか
    const n = e.narration;
    if (!n) errors.push(`enemy ${e.id}: 戦闘の語り（narration）がない`);
    else {
      checkNarration({ ...n, hints: n.hints?.filter((x) => x !== null) }, `enemy ${e.id} narration`, ['me', 'who', 'item'], errors);
      for (const p of e.contactPool) if (!n.sign?.[p.intent]?.length) errors.push(`enemy ${e.id} narration: 行動 ${p.intent} の予兆（sign）がない`);
      if (e.contactPool.some((p) => p.intent === 'knock') && !n.knock?.length) errors.push(`enemy ${e.id} narration: 叩く文（knock）がない`);
      // 主だけの文：大きな一撃の前ぶれ、深く入らない時、主の動き、手がかり（人間の主は、前ぶれだけ）
      const own = e.isBoss ? ['heavySign', ...(e.echo ? ['guarded', 'known'] : []), ...(['mending', 'double', 'growing', 'noisy'].includes(e.bossMove) ? ['move'] : [])] : [];
      for (const k of own) if (!n[k]?.length) errors.push(`enemy ${e.id} narration: 主には ${k} の文がいる`);
      for (const k of ['heavySign', 'guarded', 'known', 'move']) if (n[k] && !own.includes(k)) errors.push(`enemy ${e.id} narration: ${k} は、この敵では使われない`);
      const ans = e.echo?.answer;
      if (ans) {
        if (n.hints?.length !== ans.options.length) errors.push(`enemy ${e.id} narration: hints は応え方（options）と同じ数`);
        for (const k of [...ans.fixed, ...ans.pool]) if (!n.hints?.[k]) errors.push(`enemy ${e.id} narration: ${k}番目の応え方の様子（hints）がない`);
        for (const k of ['answered', 'wrong', 'calm']) if (!n[k]?.length) errors.push(`enemy ${e.id} narration: ${k} がない`);
      }
    }
    for (const d of e.drop ?? []) ref('material', d.materialId, `enemy ${e.id}`);
    if (!Number.isInteger(e.xp) || e.xp < 0) errors.push(`enemy ${e.id}: 経験値（xp）がない`);
    if (e.isBoss && e.canFlee) errors.push(`enemy ${e.id}: クエストの主からは逃走できない設定にする`);
    // 人間の敵（P4後半③）：残響はなく、説得の設定を持つ
    if (e.lineage === 'human') {
      const h = e.human;
      if (!h) errors.push(`enemy ${e.id}: 人間の敵には human（説得の設定）が必要`);
      else {
        if (!h.lines?.length) errors.push(`enemy ${e.id}: 人間の台詞（human.lines）がありません`);
        if (![7, 8, 9, 10, 11, 12, 13, 14, 15].includes(h.talkDifficulty)) errors.push(`enemy ${e.id}: 説得の目標値は7〜15`);
        if (!h.talkText || !h.talkFailText || !h.fleeText) errors.push(`enemy ${e.id}: 説得の成功・失敗と逃げる文が必要`);
        if (!(h.fleeBelow >= 0 && h.fleeBelow < 1)) errors.push(`enemy ${e.id}: 逃げ出す体力の割合（fleeBelow）は0以上1未満`);
        if (h.armor !== undefined && !(Number.isInteger(h.armor) && h.armor >= 1 && h.armor <= 2)) errors.push(`enemy ${e.id}: 守り（armor）は1〜2`);
      }
      if (e.echo) errors.push(`enemy ${e.id}: 人間の敵に残響（echo）は持たせない`);
      if (e.groupChance !== undefined || e.screamNoise !== undefined) errors.push(`enemy ${e.id}: 人間の敵に groupChance・screamNoise は使わない`);
      continue;
    }
    if (e.human) errors.push(`enemy ${e.id}: human は人間の敵（lineage human）だけ`);
    checkSpeech(e, errors);
    if (![7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].includes(e.echo?.decodeDifficulty)) errors.push(`enemy ${e.id}: 解読の目標値は7〜17（10面サイコロ）`);
    const ans = e.echo?.answer;
    if (!ans) errors.push(`enemy ${e.id}: 応え方（echo.answer）がありません`);
    else {
      const inRange = (i) => Number.isInteger(i) && i >= 0 && i < ans.options.length;
      if (ans.options.length < 3) errors.push(`enemy ${e.id}: 応え方の選択肢は3つ以上`);
      if (ans.length < 1 || ans.length > 3) errors.push(`enemy ${e.id}: 応え方の手数は1〜3`);
      if (ans.fixed.length < 1 || ans.fixed.length > ans.length) errors.push(`enemy ${e.id}: 決まった手は1手以上、手数以下`);
      if (![...ans.fixed, ...ans.pool].every(inRange)) errors.push(`enemy ${e.id}: 応え方の番号が選択肢の範囲外`);
      if (ans.pool.length < ans.length - ans.fixed.length) errors.push(`enemy ${e.id}: 1体ごとに選ぶ手の候補が足りない`);
    }
  }
  const cells = new Set();
  for (const l of locFile.locations) {
    for (const to of l.edges) {
      ref('location', to, `location ${l.id}`);
      const other = locFile.locations.find((x) => x.id === to);
      if (other && !other.edges.includes(l.id)) errors.push(`location ${l.id}: ${to} とのつながりが片道になっている`);
    }
    if (!l.map || !Number.isInteger(l.map.x) || !Number.isInteger(l.map.y) || !l.map.icon) errors.push(`location ${l.id}: 地図の位置（map）がない`);
    else {
      const cell = `${l.map.x},${l.map.y}`;
      if (cells.has(cell)) errors.push(`location ${l.id}: 地図の位置が重なっている`);
      cells.add(cell);
    }
    for (const p of l.encounterPool) ref('enemy', p.enemyId, `location ${l.id}`);
    ref('lootPool', l.lootPool, `location ${l.id}`);
  }
  for (const p of locFile.lootPools) for (const e of p.entries) ref(e.kind === 'item' ? 'item' : 'material', e.id, `lootPool ${p.id}`);

  // ---------------------------------------------------------------- イベント
  const arrivalIds = new Set(locFile.locations.flatMap((l) => (l.arrivals ?? []).map((a) => a.id)));
  const checkCondition = (cond, where) => {
    if (!cond) return;
    if (cond.type === 'hasItem') ref('item', cond.itemId, where);
    if (cond.type === 'hasMaterial') ref('material', cond.materialId, where);
    if (cond.type === 'decoded') ref('enemy', cond.enemyId, where);
    if (cond.type === 'worldChange') ref('worldChange', cond.id, where);
    if (cond.type === 'questState') {
      ref('quest', cond.questId, where);
      if (!['open', 'normal', 'special', 'cost'].includes(cond.state)) errors.push(`${where}: クエストのようす（state）は open・normal・special・cost`);
    }
    if (cond.type === 'calamity') ref('calamity', cond.id, where);
    if (cond.type === 'period' && !(cond.is?.length && cond.is.every((x) => ['朝', '昼', '夕', '夜'].includes(x)))) errors.push(`${where}: 時間帯（is）は朝・昼・夕・夜`);
    if (cond.type === 'areaNoise' && !(cond.min >= 1 && cond.min <= 10)) errors.push(`${where}: 気配（min）は1〜10`);
    if (cond.type === 'arrived') {
      if (typeof cond.value !== 'boolean') errors.push(`${where}: arrived には value（true・false）が必要`);
      for (const id of cond.ids ?? []) if (!arrivalIds.has(id)) errors.push(`${where}: 着いた時の場面 "${id}" がありません`);
    }
    if (cond.type === 'character') ref('character', cond.id, where);
    if (cond.type === 'eventSeen') ref('event', cond.id, where);
    if (cond.type === 'barricade' && !((cond.min ?? 0) >= 0 && (cond.max ?? 3) <= 3 && (cond.min ?? 0) <= (cond.max ?? 3))) errors.push(`${where}: バリケードの段階は0〜3`);
    if (['truth', 'clue', 'clues', 'spot', 'searchLeft'].includes(cond.type)) {
      const m = quests.find((q) => q.id === cond.questId)?.mystery;
      if (!m) errors.push(`${where}: "${cond.questId}" は謎を解く依頼ではありません`);
      else if (cond.type === 'truth' && !m.truths.some((t) => t.id === cond.id)) errors.push(`${where}: 真相 "${cond.id}" がありません`);
      else if (cond.type === 'clue' && !m.clues.some((x) => x.id === cond.id)) errors.push(`${where}: 手がかり "${cond.id}" がありません`);
      else if (cond.type === 'clues' && !(cond.any?.length && cond.any.every((id) => m.clues.some((x) => x.id === id)))) errors.push(`${where}: 手がかりの並び（any）が空か、ない手がかりが入っています`);
      else if (cond.type === 'spot' && !m.clues.some((x) => x.id === cond.id && x.spot)) errors.push(`${where}: 調べる場所 "${cond.id}" がありません`);
      if (['clue', 'clues', 'searchLeft'].includes(cond.type) && typeof cond.value !== 'boolean') errors.push(`${where}: ${cond.type} には value（true・false）が必要`);
    }
    if (cond.type === 'companionWith' && cond.id !== undefined) ref('companion', cond.id, where);
    if (cond.type === 'hasVehicleUpgrade') {
      ref('item', cond.id, where);
      if (items.find((i) => i.id === cond.id)?.category !== 'vehicle') errors.push(`${where}: "${cond.id}" は車両強化ではありません`);
    }
  };
  // クエストの段階は、そのクエストの中で一意（setStage はイベントの属するクエストの段階を指す）
  const stageOwner = new Map();
  for (const q of quests) for (const ev of questEventsOf.get(q.id) ?? []) stageOwner.set(ev.id, q);
  const KNOWN_EFFECTS = ['despair', 'hp', 'mind', 'time', 'noise', 'item', 'material', 'loot', 'addCondition', 'removeCondition', 'decode', 'flag', 'revealHidden', 'combat', 'quest', 'loseMaterials', 'escape', 'fragment', 'recruit', 'companionBitten', 'infect', 'trust', 'fear', 'learnRecipe', 'clue', 'loseStored', 'breakBarricade', 'followed', 'farewell'];
  const KNOWN_CONDS = ['despairRange', 'flag', 'hasItem', 'hasMaterial', 'decoded', 'trait', 'night', 'period', 'areaNoise', 'arrived', 'worldChange', 'calamity', 'hasVehicleUpgrade', 'companionWith', 'seatFree', 'infected', 'barricade', 'hidden', 'eventSeen', 'questState', 'character', 'truth', 'clue', 'clues', 'spot', 'searchLeft'];
  const PAGE_FX = ['flash', 'noise', 'shake', 'dark', 'warp', 'blood', 'jump'];
  /** 本文の枠に、スクロールせずに入るか（スマホで幅320のスマホで1行19文字・4行まで） */
  const rowsOf = (text) => text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 19)), 0);
  const checkRows = (text, where) => {
    if (rowsOf(text) > 4) errors.push(`${where}: 長すぎる（19文字×4行まで。今は${rowsOf(text)}行）：${text.slice(0, 20)}`);
  };
  /** 場面のページ（読むだけの1枚）。絵・曲・効果音のidは tests/unit/story.test.ts で確かめる */
  const checkPages = (pages, where) => {
    if (pages === undefined) return;
    if (!Array.isArray(pages) || !pages.length) return void errors.push(`${where}: ページ（pages）は1枚以上`);
    pages.forEach((p, i) => {
      const w = `${where} ${i + 1}枚目`;
      for (const k of Object.keys(p)) if (!['text', 'if', 'art', 'illust', 'music', 'sfx', 'fx', 'next', 'thought'].includes(k)) errors.push(`${w}: ページに書けない項目 "${k}"`);
      if (typeof p.text !== 'string' || !p.text.trim()) errors.push(`${w}: 文章がない`);
      else {
        checkRows(p.text, w);
        // 心の声は（　）、書いてある字は『　』。人ごとの文は、必ず心の声にする（C74）
        const mine = (p.if ?? []).some((x) => x.type === 'character');
        if (p.thought !== undefined && p.thought !== true) errors.push(`${w}: thought は true だけ`);
        if (p.thought && !mine) errors.push(`${w}: 心の声（thought）には、だれの声か（条件 character）が必要`);
        if (mine !== !!p.thought || mine !== /^（[^（）『』]*）$/.test(p.text)) errors.push(`${w}: 主人公の心の声は、文の全体を（　）で囲み、thought: true を付ける：${p.text.slice(0, 20)}`);
      }
      for (const cond of p.if ?? []) {
        if (!KNOWN_CONDS.includes(cond.type)) errors.push(`${w}: 知らない条件 "${cond.type}"`);
        checkCondition(cond, w);
      }
      if (p.next !== undefined && (typeof p.next !== 'string' || !p.next.trim() || p.next.length > 10)) errors.push(`${w}: めくるボタン（next）は1〜10文字`);
      if (p.fx !== undefined && !PAGE_FX.includes(p.fx)) errors.push(`${w}: 知らない演出 "${p.fx}"`);
    });
  };
  // レベルアップの演出の文（GDD C76）：Lv2から、上がったあとのレベル順。19文字×2行まで
  const ups = get('text/story.json')?.levelUp ?? [];
  if (ups[0]?.level !== 2) errors.push('levelUp: 最初の文は Lv2');
  ups.forEach((x, i) => {
    if (i > 0 && !(x.level > ups[i - 1].level)) errors.push(`levelUp: レベルの順に並べる（${x.level}）`);
    const lines = String(x.text ?? '').split('\n');
    if (!x.text || lines.length > 2 || lines.some((l) => l.length > 19)) errors.push(`levelUp Lv${x.level}: 文は19文字×2行まで`);
  });
  // 導入：場面ごとに、読むページと時間帯。続けて読むのは9ページまで
  const pro = get('text/prologue.json') ?? {};
  const scenes = [['car', pro.car], ['short', pro.short], ...Object.entries(pro.why ?? {}).map(([k, x]) => [`why/${k}`, x])];
  for (const [k, list] of [...Object.entries(pro.stories ?? {}), ['omen', pro.omen], ['other', pro.other], ['night', pro.night]]) (list ?? []).forEach((x, i) => scenes.push([`${k}/${i}`, x]));
  for (const id of [...Object.keys(pro.stories ?? {}), ...Object.keys(pro.why ?? {})]) if (!characters.some((x) => x.id === id)) errors.push(`prologue: 知らないキャラ "${id}"`);
  for (const [k, x] of scenes) {
    const w = `prologue ${k}`;
    if (!x?.title || !['朝', '昼', '夕', '夜'].includes(x.period)) errors.push(`${w}: title と period（朝・昼・夕・夜）がいる`);
    if (!x?.pages) errors.push(`${w}: ページ（pages）がない`);
    if (x?.pages?.length > 9) errors.push(`${w}: 続けて読むのは9ページまで`);
    checkPages(x?.pages, w);
    if (x?.ask) {
      checkRows(x.ask.text, `${w} ask`);
      if (!(x.ask.choices?.length >= 2)) errors.push(`${w}: 選択肢は2つ以上`);
      for (const ch of x.ask.choices ?? []) {
        if (!ch.label || ch.label.length > 15) errors.push(`${w}: 選択肢は15文字まで（${ch.label}）`);
        checkPages(ch.pages, `${w}/${ch.label}`);
      }
    }
  }
  const usedFragments = new Set();
  const checkEffectRefs = (e, ew) => {
    if (e.type === 'fragment') {
      ref('fragment', e.id, ew);
      usedFragments.add(e.id);
    }
    if (e.type === 'recruit') ref('companion', e.companionId, ew);
    if (e.type === 'learnRecipe') ref('recipe', e.recipeId, ew);
    if (e.type === 'infect' && !(e.chance > 0 && e.chance <= 1)) errors.push(`${ew}: 感染の確率（chance）は0より大きく1以下`);
    if ((e.type === 'trust' || e.type === 'fear') && Math.abs(e.value) > 20) errors.push(`${ew}: 信頼・恐怖の変化は±20まで`);
  };

  const PART_WORDS = { battery: 'バッテリー', belt: 'ベルト', plug: 'プラグ', tire: 'タイヤ', fuel: '燃料' };
  for (const ev of events) {
    const where = `event ${ev.id}`;
    if (!ev.nodes?.[ev.entryNode]) errors.push(`${where}: 入口の場面 "${ev.entryNode}" がありません`);
    for (const c of ev.conditions ?? []) checkCondition(c, where);
    if (ev.boost !== undefined) {
      checkCondition(ev.boost.condition, `${where}/boost`);
      if (!(ev.boost.factor > 1 && ev.boost.factor <= 3)) errors.push(`${where}: 出やすさの倍率（boost.factor）は1より大きく3以下`);
      if (ev.kind !== 'random') errors.push(`${where}: boost はランダムイベントだけ`);
    }
    if (!['random', 'quest', 'escape', 'shade', 'call', 'raid'].includes(ev.kind)) errors.push(`${where}: 種類（kind）は random・quest・escape・shade・call・raid`);
    const isRaid = ev.kind === 'raid';
    if (isRaid !== !!ev.raid) errors.push(`${where}: 拠点の襲撃（kind: raid）には、相手と形（raid）が要る。ほかの種類には書かない`);
    if (ev.raid) {
      if (!['echo', 'human', 'owner', 'caller'].includes(ev.raid.who) || !['back', 'rest'].includes(ev.raid.when)) errors.push(`${where}: 襲撃の相手（who）は echo・human・owner・caller、形（when）は back・rest`);
      if (ev.raid.enemyId !== undefined) ref('enemy', ev.raid.enemyId, where);
      if (ev.raid.quiet !== undefined && !(ev.hiddenStateRoll?.table ?? []).some((t) => t.value === ev.raid.quiet)) errors.push(`${where}: 戦いにならない形（quiet）が、隠し状態にない`);
    }
    // 隠し状態の条件（hidden）は、その場面で抽選されるものだけ
    for (const n of Object.values(ev.nodes ?? {}))
      for (const x of [...(n.pages ?? []).flatMap((p) => p.if ?? []), ...n.choices.flatMap((ch) => ch.visibleIf ?? [])])
        if (x.type === 'hidden' && !(ev.hiddenStateRoll?.key === x.key && ev.hiddenStateRoll.table.some((t) => t.value === x.is))) errors.push(`${where}: 隠し状態 "${x.key}＝${x.is}" が抽選されません`);
    // 遭遇の前置き「影」：正体は出た時に決まり、1ランに1度。絵で正体が分からないように、ずっと同じ影の絵を出す
    if (ev.kind === 'shade') {
      if (!(ev.hiddenStateRoll?.table?.length >= 2)) errors.push(`${where}: 影には、正体（hiddenStateRoll）が2つ以上要る`);
      if (ev.repeatPolicy?.maxPerRun !== 1) errors.push(`${where}: 同じ影は1ランに1度だけ（maxPerRun: 1）`);
      if (!ev.illust?.startsWith('shade_')) errors.push(`${where}: 影の絵（illust）は shade_○○`);
      if (!has('location', ev.area)) errors.push(`${where}: 影の場所（area）は1つに決める`);
      if (ev.nodes?.[ev.entryNode]?.pages?.length !== 1) errors.push(`${where}: 影の最初の文は、ページ1枚（正体がだれでも同じ文）`);
    } else if (ev.kind === 'call') {
      // 発生の場面：活路が見つかる時に、ふだんの探索の代わりに出る。前ぶれは、見つかる前の探索で1つずつ足す
      const q = quests.find((x) => x.id === ev.questId);
      if (!q) errors.push(`${where}: 見つかるクエスト（questId）がない`);
      else if (q.area !== ev.area || q.title !== ev.title) errors.push(`${where}: 場所（area）と題名（title）は、クエスト ${q.id} と同じにする`);
      if (!/^call_[a-z]+$/.test(ev.illust ?? '')) errors.push(`${where}: 発生の絵（illust）は call_○○`);
      if (!Array.isArray(ev.omens) || ev.omens.length !== 2) errors.push(`${where}: 前ぶれ（omens）は2つ`);
      for (const [i, x] of (ev.omens ?? []).entries()) {
        checkRows(x, `${where} 前ぶれ${i + 1}`);
        if (q && [PART_WORDS[q.partId], q.title].some((w) => x.includes(w))) errors.push(`${where} 前ぶれ${i + 1}: 見つける前に出る文に、題名か部品の名前がある`);
      }
      const n = ev.nodes?.[ev.entryNode];
      if (Object.keys(ev.nodes ?? {}).length !== 1 || !n?.pages?.length || n.choices.map((ch) => ch.success?.next ?? '').join() !== '@quest,') errors.push(`${where}: 場面は1つ。選ぶのは「このまま向かう」（next: "@quest"）と「場所だけ覚えておく」`);
      // どちらを選んでも、時間と絶望値はかからない
      if (n?.choices.some((ch) => ch.kind !== 'auto' || ch.success?.effects?.length)) errors.push(`${where}: 発生の場面の選択肢に、判定と効果は付けない`);
    } else if (ev.illust !== undefined) errors.push(`${where}: ずっと出しておく挿絵（illust）は影と発生の場面だけ`);
    if (ev.kind !== 'call' && (ev.omens !== undefined || ev.questId !== undefined)) errors.push(`${where}: 前ぶれ（omens）と questId は、発生の場面だけ`);
    /** 隠し状態の値ごとの表に、過不足がないか */
    const hiddenValues = (ev.hiddenStateRoll?.table ?? []).map((x) => x.value);
    const checkHidden = (key, map, at) => {
      if (!key || key !== ev.hiddenStateRoll?.key) errors.push(`${at}: 隠し状態 "${key}" が抽選されません`);
      for (const v of hiddenValues) if (!(v in (map ?? {}))) errors.push(`${at}: 隠し状態 "${v}" のときの中身がない`);
      for (const k of Object.keys(map ?? {})) if (!hiddenValues.includes(k)) errors.push(`${at}: 知らない隠し状態 "${k}"`);
    };
    // 人を殴ってしまった結果（精神力−2・絶望値+2、GDD 11.7）には、リザルトに数えるための印（struck）が要る
    for (const n of Object.values(ev.nodes ?? {}))
      for (const ch of n.choices)
        for (const o of [ch.success, ch.failure])
          for (const [who, x] of Object.entries(o?.byHidden?.map ?? (o ? { '': o } : {}))) {
            const got = (type, value) => (x.effects ?? []).some((e) => e.type === type && e.value === value);
            const hit = ev.kind === 'shade' && who !== 'echo' && got('mind', -2) && got('despair', 2);
            if (hit !== (x.struck === true)) errors.push(`${where}/${ch.id}${who ? `・${who}` : ''}: 印（struck）は、影の場面で人を殴ってしまった結果にだけ、必ずつける`);
          }
    /** 選択の結果を、隠し状態で分かれるものは1つずつに開く */
    const spread = (label, out) => (out?.byHidden ? Object.entries(out.byHidden.map ?? {}).map(([k, x]) => [`${label}・${k}`, x]) : out ? [[label, out]] : []);
    if (ev.kind === 'quest' && !stageOwner.has(ev.id)) errors.push(`${where}: クエストのイベントがクエストのファイルにありません`);
    if (ev.kind === 'escape' && !(escape.events ?? []).includes(ev)) errors.push(`${where}: 脱出のイベントは escape/escape.json に置く`);
    if (ev.fragment !== undefined) {
      ref('fragment', ev.fragment, where);
      if (ev.kind !== 'random') errors.push(`${where}: 断片のイベント（fragment）はランダムイベントにする`);
    }
    if (ev.companion !== undefined) {
      ref('companion', ev.companion, where);
      if (ev.kind !== 'random') errors.push(`${where}: 仲間の加入イベント（companion）はランダムイベントにする`);
    }
    const evEffects = Object.values(ev.nodes ?? {}).flatMap((n) => n.choices.flatMap((ch) => [ch.success, ch.failure].flatMap((o) => spread('', o).flatMap(([, x]) => x.effects ?? []))));
    if (ev.fragment !== undefined && !evEffects.some((e) => e.type === 'fragment' && e.id === ev.fragment)) errors.push(`${where}: 断片 ${ev.fragment} を見つける選択肢がない`);
    if (ev.companion !== undefined && !evEffects.some((e) => e.type === 'recruit' && e.companionId === ev.companion)) errors.push(`${where}: 仲間 ${ev.companion} が加わる選択肢がない`);
    for (const e of evEffects) if (e.type === 'recruit' && ev.companion !== e.companionId) errors.push(`${where}: 仲間が加わる効果は、その仲間の加入イベント（companion）でだけ使う`);
    const mystery = stageOwner.get(ev.id)?.mystery;
    let hasEscape = false;
    const allConds = [];
    const reach = new Set([ev.entryNode]);
    const edges = new Map();
    for (const [nodeId, node] of Object.entries(ev.nodes ?? {})) {
      const w = `${where}/${nodeId}`;
      const outs = [];
      checkPages(node.pages, w);
      if (node.illust !== undefined && (typeof node.illust !== 'string' || ev.illust !== undefined)) errors.push(`${w}: 選ぶあいだの挿絵（illust）は、ずっと出しておく挿絵のないイベントだけ`);
      const texts = typeof node.text === 'string' ? [node.text] : Object.values(node.text?.byHidden ? node.text.map : {});
      if (typeof node.text !== 'string') checkHidden(node.text?.byHidden, node.text?.map, w);
      if (node.pages || ev.kind === 'shade' || isRaid) for (const x of texts) checkRows(x, w);
      // 選択肢は2〜3個。謎を解く依頼だけは5個まで（真相で出し分ける選択肢は、真相ごとに数える）。分かったことの整理（recap）は、出るだけなので1個でよい
      if (mystery) {
        for (const t of mystery.truths) {
          const shown = node.choices.filter((ch) => (ch.visibleIf ?? []).every((x) => x.type !== 'truth' || x.id === t.id));
          const spots = shown.filter((ch) => (ch.visibleIf ?? []).some((x) => x.type === 'spot')).length;
          const n = shown.length - spots + Math.min(spots, mystery.offerSpots);
          if (n < (nodeId === 'recap' ? 1 : 2) || n > 5) errors.push(`${w}: 選択肢は2〜5個（真相 ${t.id} のとき${n}個）`);
        }
      } else if (isRaid) {
        // 襲撃：バリケードと隠し状態で出る選択肢が変わる。どの組み合わせでも1〜5個（1個でよいのは、読み終わりのボタンだけ）
        const values = ev.hiddenStateRoll ? ev.hiddenStateRoll.table.map((t) => t.value) : [null];
        for (const v of values)
          for (let b = 0; b <= 3; b++) {
            const shown = node.choices.filter((ch) => (ch.visibleIf ?? []).every((x) => (x.type === 'hidden' ? x.is === v : x.type === 'barricade' ? b >= (x.min ?? 0) && b <= (x.max ?? 3) : x.type !== 'decoded')));
            const solo = shown.length === 1 && shown[0].kind === 'auto' && !(shown[0].success?.effects ?? []).some((e) => e.type === 'combat');
            if (!solo && shown.length < 2) errors.push(`${w}: 選択肢が足りない（隠し状態 ${v}・バリケード${b}）`);
            // 戦わずにすむ選択肢には、必ず能力判定を付ける（GDD C96）
            if (!solo) for (const ch of shown) if (ch.kind === 'auto' && !(ch.success?.effects ?? []).some((e) => e.type === 'combat')) errors.push(`${w}/${ch.id}: 戦わない選択肢には、能力判定が要る`);
          }
        if (node.choices.length > 6) errors.push(`${w}: 選択肢は6個まで`);
      } else if (node.choices.length < 2 || node.choices.length > 3) errors.push(`${w}: 選択肢は2〜3個（今は${node.choices.length}個）`);
      if (!node.choices.some((c) => c.kind === 'auto')) errors.push(`${w}: 判定なしの選択肢が最低1つ必要`);
      for (const ch of node.choices) {
        const cw = `${w}/${ch.id}`;
        if (ch.kind === 'check') {
          if (!ch.check || !STATS.includes(ch.check.stat)) errors.push(`${cw}: 判定の能力がありません`);
          if (!ch.failure) errors.push(`${cw}: 判定ありの選択肢には失敗の結果が必要`);
          if (ch.check && (ch.check.difficulty < 7 || ch.check.difficulty > 17)) errors.push(`${cw}: 目標値は7〜17（10面サイコロ）`);
        }
        if (ch.kind === 'locked') {
          if (!ch.lock?.label) errors.push(`${cw}: 鍵付きの選択肢には「［要：〇〇］」の表示が必要`);
          checkCondition(ch.lock?.condition, cw);
        }
        for (const c of ch.visibleIf ?? []) checkCondition(c, cw);
        for (const c of [...(ch.visibleIf ?? []), ...(ch.lock ? [ch.lock.condition] : [])]) allConds.push([c, cw]);
        for (const o of [ch.success, ch.failure]) if (o?.byHidden) checkHidden(o.byHidden.key, o.byHidden.map, cw);
        for (const [label, out] of [...spread('成功', ch.success), ...spread('失敗', ch.failure)]) {
          const effects = out.effects ?? [];
          // メモに残すだけの「手がかり（clue）」は数えない
          if (effects.filter((e) => e.type !== 'clue').length > (isRaid ? 3 : 2)) errors.push(`${cw}(${label}): 効果は${isRaid ? 3 : 2}つまで`);
          if (out.illust !== undefined && (typeof out.illust !== 'string' || !out.text || ev.illust !== undefined)) errors.push(`${cw}(${label}): 結果の挿絵（illust）は、文のある結果と、ずっと出しておく挿絵のないイベントだけ`);
          if (ev.kind === 'shade' && !out.text) errors.push(`${cw}(${label}): 影の結果には文が要る`);
          if ((mystery || ev.kind === 'shade' || isRaid) && out.text) checkRows(out.text, `${cw}(${label})`);
          for (const e of effects) {
            const ew = `${cw}(${label})`;
            if (!KNOWN_EFFECTS.includes(e.type)) errors.push(`${ew}: 知らない効果 "${e.type}"`);
            if (e.type === 'escape') {
              hasEscape = true;
              if (ev.kind !== 'escape') errors.push(`${ew}: 脱出（escape）は脱出のイベントでだけ使える`);
            }
            if (e.type === 'quest' && ev.kind !== 'quest') errors.push(`${ew}: クエストの効果はクエストのイベントでだけ使える`);
            if (e.type === 'quest' && e.action === 'complete') {
              const q = stageOwner.get(ev.id);
              if (!['normal', 'special', 'cost'].includes(e.ending)) errors.push(`${ew}: クエスト完了には結末（ending：normal・special・cost）が必要`);
              else if (q && !q.endings.some((x) => x.id === e.ending)) errors.push(`${ew}: クエスト ${q.id} に結末 ${e.ending} がありません`);
              if (q) (q.__usedEndings ??= new Set()).add(e.ending);
            }
            checkEffectRefs(e, ew);
            if (e.type === 'clue') {
              if (!mystery?.clues.some((x) => x.id === e.id)) errors.push(`${ew}: 手がかり "${e.id}" がありません`);
              else (mystery.__found ??= new Set()).add(e.id);
            }
            if (e.type === 'item') ref('item', e.itemId, ew);
            if (e.type === 'material') ref('material', e.materialId, ew);
            if (e.type === 'loot') ref('lootPool', e.pool, ew);
            if (e.type === 'addCondition' || e.type === 'removeCondition') ref('condition', e.conditionId, ew);
            if (e.type === 'decode') {
              ref('enemy', e.enemyId, ew);
              if (enemies.find((x) => x.id === e.enemyId)?.lineage === 'human') errors.push(`${ew}: 人間の敵は解読できない`);
            }
            if (e.type === 'combat') {
              // 'caller' は、去った仲間（呼ぶ者）。だれかは、場面を始めた時に決まる
              for (const id of e.enemies) if (!(id === 'caller' && ev.raid?.who === 'caller')) ref('enemy', id, ew);
              if (!['first', 'normal', 'ambush', 'random'].includes(e.start)) errors.push(`${ew}: 戦闘の始まり方（start）は first・normal・ambush・random`);
              if (e.edge !== undefined && !['heard', 'braced', 'sprained', 'loud', 'struck'].includes(e.edge)) errors.push(`${ew}: 知らない始まりの効果（edge） "${e.edge}"`);
              if (e.edge === 'heard' && !enemies.find((x) => x.id === e.enemies[0])?.echo) errors.push(`${ew}: 「声を聞いた」（heard）は、残響のある相手だけ`);
              // 襲撃は、バリケードと鳴子で始まり方が変わるので、3通りとも要る
              if (isRaid) for (const k of ['first', 'normal', 'ambush']) if (!e.open?.[k]) errors.push(`${ew}: 襲撃の戦闘には、登場文（open.${k}）が要る`);
              if (ev.kind === 'shade') {
                // いつもの登場文は、はじめて姿を見る文なので、影のあとでは話が食い違う。不意打ちは、防いだとき（normal）の文も要る
                for (const k of e.start === 'ambush' ? ['ambush', 'normal'] : [e.start]) if (!e.open?.[k]) errors.push(`${ew}: 影のあとの戦闘には、登場文（open.${k}）が要る`);
                if (e.enemies.length !== 1) errors.push(`${ew}: 影の相手は1体だけ`);
                if (e.enemies.some((id) => enemies.find((x) => x.id === id)?.isBoss)) errors.push(`${ew}: 影に主は出さない`);
              }
              if (e.open !== undefined) {
                for (const k of Object.keys(e.open)) if (!['first', 'normal', 'ambush'].includes(k)) errors.push(`${ew}: 知らない始まり方 "${k}"`);
                checkNarration(e.open, `${ew}.open`, ['me', 'who'], errors);
              }
              if (e.onWin) {
                if (!ev.nodes[e.onWin]) errors.push(`${ew}: 勝利後の場面 "${e.onWin}" がありません`);
                outs.push(e.onWin);
              }
            }
            if (e.type === 'quest' && e.action === 'setStage') {
              const q = stageOwner.get(ev.id);
              if (!q || !q.stages.some((st) => st.id === e.stageId)) errors.push(`${ew}: クエストの段階 "${e.stageId}" がありません`);
            }
            // 進む時間は30分か60分だけ。小さな動作では、時間を進めない（GDD C81）
            if (['loseStored', 'breakBarricade', 'farewell'].includes(e.type) && !isRaid) errors.push(`${ew}: ${e.type} は、拠点の襲撃でだけ使える`);
            if (e.type === 'time' && ![30, 60].includes(e.minutes)) errors.push(`${ew}: 進む時間は30分か60分だけ（今は${e.minutes}分）`);
            if (ev.kind === 'random' || ev.kind === 'shade' || isRaid) {
              if (e.type === 'despair' && Math.abs(e.value) > 4) errors.push(`${ew}: ランダムイベントの絶望値は±4まで`);
              if ((e.type === 'hp' || e.type === 'mind') && Math.abs(e.value) > 3) errors.push(`${ew}: 体力・精神力は±3まで`);
            }
          }
          const nexts = [];
          if (typeof out.next === 'string') nexts.push(out.next);
          else if (out.next?.cases) {
            nexts.push(...out.next.cases.map((x) => x.next), out.next.else);
            for (const x of out.next.cases) for (const cond of x.if) {
              checkCondition(cond, cw);
              allConds.push([cond, cw]);
            }
          } else if (out.next) nexts.push(...Object.values(out.next.map));
          for (const n of nexts) {
            if (n === '@quest') continue;
            if (!ev.nodes[n]) errors.push(`${cw}(${label}): 次の場面 "${n}" がありません`);
            outs.push(n);
          }
          if (out.next && typeof out.next === 'object' && !out.next.cases && ev.hiddenStateRoll?.key !== out.next.byHidden)
            errors.push(`${cw}(${label}): 隠し状態 "${out.next.byHidden}" が抽選されません`);
        }
      }
      edges.set(nodeId, outs);
    }
    // 到達可能性
    const stack = [ev.entryNode];
    while (stack.length) {
      const n = stack.pop();
      for (const m of edges.get(n) ?? []) if (!reach.has(m)) {
        reach.add(m);
        stack.push(m);
      }
    }
    for (const nodeId of Object.keys(ev.nodes ?? {})) if (!reach.has(nodeId)) errors.push(`${where}/${nodeId}: どこからもたどり着けない場面です`);
    if (ev.area !== '*' && !has('location', ev.area)) errors.push(`${where}: エリア "${ev.area}" がありません`);
    if (ev.kind === 'escape' && !hasEscape) errors.push(`${where}: 脱出のイベントに「脱出（escape）」の効果がありません`);
    for (const [c, cw] of allConds) if (c && !KNOWN_CONDS.includes(c.type)) errors.push(`${cw}: 知らない条件 "${c.type}"`);
  }

  const arrivalSeen = new Set();
  for (const l of locFile.locations) {
    for (const x of l.lines ?? []) {
      const w = `location ${l.id} の描写「${x.text}」`;
      if (!x.slot || !x.text) errors.push(`${w}: 枠（slot）と文章が必要`);
      for (const cond of x.if ?? []) {
        if (!KNOWN_CONDS.includes(cond.type)) errors.push(`${w}: 知らない条件 "${cond.type}"`);
        checkCondition(cond, w);
      }
    }
    for (const a of l.arrivals ?? []) {
      const w = `location ${l.id} の着いた時の場面 ${a.id}`;
      if (!a.id || arrivalSeen.has(a.id)) errors.push(`${w}: idがないか、重なっている`);
      arrivalSeen.add(a.id);
      checkPages(a.pages ?? [], w);
      if (!a.text) errors.push(`${w}: 結びの文（text）が必要`);
      else checkRows(a.text, w);
      for (const cond of a.if ?? []) {
        if (!KNOWN_CONDS.includes(cond.type)) errors.push(`${w}: 知らない条件 "${cond.type}"`);
        checkCondition(cond, w);
      }
    }
  }

  /** 謎を解く依頼：どの真相でも、手がかりがそろい、届けるものが手に入り、答えの選択肢がある */
  const checkMystery = (q) => {
    const m = q.mystery;
    const w = `quest ${q.id} の謎`;
    const evs = questEventsOf.get(q.id) ?? [];
    const sideIds = new Set(q.stages.flatMap((st) => st.side ?? []));
    const spots = m.clues.filter((x) => x.spot).map((x) => x.id);
    if (!(m.truths.length >= 2)) errors.push(`${w}: 真相は2つ以上`);
    if (!(m.searchLimit >= 1 && m.searchLimit < m.offerSpots && m.offerSpots <= spots.length)) errors.push(`${w}: 調べられる回数＜出す場所の数≦場所の数 にする`);
    for (const id of m.alwaysSpots) if (!spots.includes(id)) errors.push(`${w}: 必ず出す場所 "${id}" がありません`);
    if (!(m.keyDespair >= -5 && m.keyDespair <= 0)) errors.push(`${w}: 決め手の絶望値（keyDespair）は−5〜0`);
    for (const t of m.truths) {
      const tw = `${w}/${t.id}`;
      if (!(t.weight > 0)) errors.push(`${tw}: weight は0より大きく`);
      ref('item', t.itemId, tw);
      if (items.find((x) => x.id === t.itemId)?.category !== 'key') errors.push(`${tw}: 届けるものは大事な物（key）にする`);
      const st = q.stages.find((x) => x.id === t.stageId);
      if (!st || !sideIds.has(t.stageId)) errors.push(`${tw}: 届けるものの場所（stageId）は寄り道の段階にする`);
      const effectsIn = (list) => list.flatMap((e) => Object.values(e.nodes).flatMap((n) => n.choices.flatMap((ch) => [...(ch.success.effects ?? []), ...(ch.failure?.effects ?? [])])));
      if (!effectsIn(evs.filter((e) => e.id === st?.eventId)).some((e) => e.type === 'item' && e.itemId === t.itemId && e.qty > 0)) errors.push(`${tw}: 寄り道で ${t.itemId} が手に入らない`);
      if (!evs.some((e) => Object.values(e.nodes).some((n) => n.choices.some((ch) => ch.id === t.answer)))) errors.push(`${tw}: 答えの選択肢 "${t.answer}" がありません`);
      if (!m.clues.some((x) => (x.keyFor ?? []).includes(t.id))) errors.push(`${tw}: 決め手になる手がかりがない`);
    }
    for (const x of m.clues) {
      for (const t of m.truths) if (!x.texts?.[t.id]) errors.push(`${w}/${x.id}: 真相 ${t.id} のときの文がない`);
      for (const id of x.keyFor ?? []) if (!m.truths.some((t) => t.id === id)) errors.push(`${w}/${x.id}: 真相 "${id}" がありません`);
      if (!m.__found?.has(x.id)) errors.push(`${w}/${x.id}: 見つける場面がない`);
    }
  };
  for (const p of world.parts) {
    const own = quests.filter((q) => q.partId === p.id && !q.calamity);
    if (!own.some((q) => q.mystery) || !own.some((q) => !q.mystery)) errors.push(`part ${p.id}: 大きな依頼（mystery）と小さな依頼が、1本ずつは要る`);
  }

  // まだ見つけていない活路には、題名を出さない。手帳の文で、どんな部品がなぜそこにありそうかを知らせる（C75）
  for (const q of quests) {
    ref('part', q.partId, `quest ${q.id}`);
    if (!q.note) errors.push(`quest ${q.id}: 手帳の文（note）が必要です`);
    const word = PART_WORDS[q.partId];
    if (word && !(q.partId === 'fuel' ? ['燃料', 'ガソリン'] : [word]).some((x) => q.note?.includes(x))) errors.push(`quest ${q.id}: 手帳の文に、部品の名前「${word}」がない：${q.note}`);
    if (q.note?.includes(q.title)) errors.push(`quest ${q.id}: 手帳の文に、題名を書かない：${q.note}`);
    if (!/^『[^『』]*』$/.test(q.note ?? '') || q.note.split('\n').length > 2 || q.note.split('\n').some((l) => l.length > 18)) errors.push(`quest ${q.id}: 手帳の文は『　』で囲み、18文字×2行まで：${q.note}`);
    if (events.filter((e) => e.kind === 'call' && e.questId === q.id).length !== 1) errors.push(`quest ${q.id}: 発生の場面（data/events/calls.json）は1つ`);
    // 絶望値は、部品を手に入れた時の−5・−3・−1だけ（engine.ts の QUEST_DESPAIR）
    if (q.endings.some((e) => e.effects?.some((x) => x.type === 'despair'))) errors.push(`quest ${q.id}: 結末に絶望値の効果は付けない`);
    const subStages = q.sub?.stages ?? [];
    const stageIds = [...q.stages, ...subStages].map((s) => s.id);
    if (new Set(stageIds).size !== stageIds.length) errors.push(`quest ${q.id}: 段階のidが重なっている`);
    for (const id of ['normal', 'special', 'cost']) {
      if (q.endings.some((e) => e.id === id) && !(q.__usedEndings ?? new Set()).has(id)) errors.push(`quest ${q.id}: 結末 ${id} にたどり着くイベントがない`);
    }
    if (q.calamity) ref('calamity', q.calamity, `quest ${q.id}`);
    for (const st of [...q.stages, ...subStages]) {
      for (const id of st.side ?? []) if (!q.stages.some((x) => x.id === id)) errors.push(`quest ${q.id}/${st.id}: 寄り道の段階 "${id}" がありません`);
      for (const cond of st.if ?? []) checkCondition(cond, `quest ${q.id}/${st.id}`);
      ref('event', st.eventId, `quest ${q.id}/${st.id}`);
      ref('location', st.area, `quest ${q.id}/${st.id}`);
    }
    // 謎を解く依頼では、寄り道がサブの代わりになる
    if (!q.mystery && !subStages.length) errors.push(`quest ${q.id}: サブクエストが必要です`);
    if (q.mystery) checkMystery(q);
    for (const id of ['normal', 'special', 'cost']) if (!q.endings.some((e) => e.id === id)) errors.push(`quest ${q.id}: 結末 ${id} がありません`);
    // ルートと経験値：A（special）50・B（normal）30・C（cost）20
    const ROUTE_XP = { special: ['A', 50], normal: ['B', 30], cost: ['C', 20] };
    for (const e of q.endings) {
      const want = ROUTE_XP[e.id];
      if (want && (e.route !== want[0] || e.xp !== want[1])) errors.push(`quest ${q.id}: 結末 ${e.id} は ${want[0]}ルート・経験値${want[1]} にしてください`);
    }
    if (q.sub?.rewardItemId) ref('item', q.sub.rewardItemId, `quest ${q.id}`);
    for (const e of q.endings) {
      checkPages(e.epilogue, `quest ${q.id}/${e.id} の後日談`);
      if (e.epilogue) checkRows(e.text, `quest ${q.id}/${e.id}`);
      for (const x of e.effects ?? []) {
        checkEffectRefs(x, `quest ${q.id}/${e.id}`);
        if (!KNOWN_EFFECTS.includes(x.type)) errors.push(`quest ${q.id}/${e.id}: 知らない効果 "${x.type}"`);
      }
    }
  }
  // 部品の抽選の保証（GDD 9.2）：どの部品にも、災厄の型によらないクエストが1本以上
  for (const p of world.parts) {
    if (!quests.some((q) => q.partId === p.id && !q.calamity)) errors.push(`part ${p.id}: この部品を手に入れるクエストがない`);
  }

  // ---------------------------------------------------------------- 車両・脱出・拠点襲撃
  if (!(escape.vehicles ?? []).length) errors.push('escape: 脱出車両がない');
  for (const v of escape.vehicles ?? []) {
    if (!(v.repairTarget >= 7 && v.repairTarget <= 17)) errors.push(`vehicle ${v.id}: 修理の目標値は7〜17`);
    if (![30, 60].includes(v.repairMinutes)) errors.push(`vehicle ${v.id}: 修理の時間は30分か60分`);
  }
  for (const r of escape.routes ?? []) {
    ref('event', r.eventId, `route ${r.id}`);
    const ev = events.find((e) => e.id === r.eventId);
    if (ev && ev.kind !== 'escape') errors.push(`route ${r.id}: 最後の危機のイベントは kind "escape"`);
    for (const id of [...r.blockedBy, ...r.dangerBy]) ref('worldChange', id, `route ${r.id}`);
    ref('enemy', r.dangerEnemy, `route ${r.id}`);
  }
  // 絶望値100未満なら、最低1つの通行可能なルートを保証する（GDD 9.7）：どの崩壊が起きても通れるルートが1本以上
  if (!(escape.routes ?? []).some((r) => r.blockedBy.length === 0)) errors.push('escape: どの崩壊でも通れる脱出ルートが1本もない');
  if (escape.raid) {
    for (const id of escape.raid.followers) ref('enemy', id, 'raid');
    for (const m of escape.raid.more) ref('enemy', m.enemyId, 'raid');
    for (const m of [...escape.raid.more, ...escape.raid.weightMods]) ref('worldChange', m.worldChange, 'raid');
    for (const k of ['back', 'day', 'night']) if (escape.raid.despair[k]?.length !== 4 || !(escape.raid.max[k] <= 100)) errors.push(`raid: ${k} の確率は、絶望値の4段階ぶん`);
  }
  for (const r of recipes) {
    const it = items.find((i) => i.id === r.resultItemId);
    if (it?.category === 'vehicle' && r.basic) errors.push(`recipe ${r.id}: 車両強化は基本レシピにしない`);
  }

  // 崩壊で見つかりにくくなる物（lootScarce）は、素材かアイテム
  for (const w of world.worldChanges) {
    if (w.despairDelta !== undefined) errors.push(`${w.id}: 街の崩壊では絶望値を動かさない`);
    for (const id of w.effects?.lootScarce ?? []) if (!has('material', id) && !has('item', id)) errors.push(`worldChange ${w.id}: lootScarce "${id}" が見つかりません`);
  }

  // ---------------------------------------------------------------- 物々交換の店（P4）
  // 交換できる物には、すべて価値が要る（付け忘れを止める）
  for (const it of items) {
    const tradeable = !it.noTrade && it.category !== 'key' && it.category !== 'vehicle' && it.category !== 'base';
    if (tradeable && !(Number.isInteger(it.value) && it.value >= 5 && it.value <= 100)) errors.push(`item ${it.id}: 交換の価値（value、5〜100の整数）がない`);
    if (!tradeable && it.value !== undefined) errors.push(`item ${it.id}: 交換できない物に価値がついている`);
  }
  for (const m of materials) if (!(Number.isInteger(m.value) && m.value >= 5 && m.value <= 100)) errors.push(`material ${m.id}: 交換の価値（value、5〜100の整数）がない`);
  if (!shop) errors.push('shop/shop.json がない');
  else {
    const w = 'shop';
    ref('location', shop.location, w);
    if (!(shop.buyRate > 0 && shop.buyRate < 1)) errors.push(`${w}: 引き取りの割合（buyRate）は0より大きく1より小さく`);
    if (!(shop.stockSize >= 1 && shop.stockSize <= shop.stock.length)) errors.push(`${w}: 品ぞろえの数（stockSize）が候補より多い`);
    for (const k of ['enter', 'again', 'trade', 'leave', 'sell', 'sellWanted', 'buy']) if (!shop.texts?.[k]) errors.push(`${w}: texts.${k} がない`);
    const goods = (g, where) => {
      ref(g.kind === 'item' ? 'item' : 'material', g.id, where);
      const it = g.kind === 'item' ? items.find((x) => x.id === g.id) : null;
      if (it && it.value === undefined) errors.push(`${where}: 価値のない物 "${g.id}" は品物にできない`);
    };
    for (const g of shop.stock) {
      goods(g, `${w}/stock`);
      if (!(g.weight > 0)) errors.push(`${w}/stock ${g.id}: weight`);
    }
    if (!(shop.wanted?.length >= 1)) errors.push(`${w}: 欲しがる種類（wanted）がない`);
    for (const x of shop.wanted ?? []) {
      for (const id of x.items) ref('item', id, `${w}/wanted ${x.id}`);
      for (const id of x.materials) ref('material', id, `${w}/wanted ${x.id}`);
      if (!x.line || !x.label) errors.push(`${w}/wanted ${x.id}: 台詞・名前がない`);
    }
    for (const pm of shop.priceMods ?? []) {
      ref('worldChange', pm.worldChange, `${w}/priceMods`);
      if (!(pm.mult > 1 && pm.mult <= 3)) errors.push(`${w}/priceMods ${pm.worldChange}: 倍率は1より大きく3以下`);
      for (const id of pm.items ?? []) ref('item', id, `${w}/priceMods`);
      for (const id of pm.materials ?? []) ref('material', id, `${w}/priceMods`);
    }
  }

  // ---------------------------------------------------------------- 仲間・真相の断片・結末
  for (const cp of companions) {
    if (!Number.isInteger(cp.age) || cp.age < 1) errors.push(`companion ${cp.id}: 年齢（age）は1以上の整数`);
    if (cp.teachRecipe !== undefined) ref('recipe', cp.teachRecipe, `companion ${cp.id}`);
    const w = `companion ${cp.id}`;
    ref('enemy', cp.callerEnemyId, w);
    ref('item', cp.keepsakeItemId, w);
    const bf = cp.buff ?? {};
    if (!['healBonus', 'moveDespairHalf', 'foodDouble', 'apBonus', 'craftSave', 'mindLossReduce', 'checkBonus', 'decodeBonus'].includes(bf.type)) errors.push(`${w}: 知らないバフ "${bf.type}"`);
    if (bf.type === 'apBonus' && !(bf.value >= 1 && bf.value <= 2)) errors.push(`${w}: APのバフは1〜2`);
    if (bf.type === 'mindLossReduce' && !(bf.value >= 1 && bf.value <= 2 && (bf.braveValue ?? 1) <= 3)) errors.push(`${w}: 精神力のバフは1〜2（勇気の場面のあとは3まで）`);
    if (bf.type === 'checkBonus' && !(STATS.includes(bf.stat) && bf.value >= 1 && bf.value <= 2)) errors.push(`${w}: 判定のバフは能力の名前と1〜2`);
    if (bf.type === 'decodeBonus' && !(bf.value >= 1 && bf.value <= 2)) errors.push(`${w}: 解読のバフは1〜2`);
    if (!['biteCare', 'backstreet', 'soupKitchen', 'noAmbush', 'repairBonus', 'humanEventBonus', 'reroll', 'none'].includes(cp.skill?.type)) errors.push(`${w}: 知らない専用コマンド "${cp.skill?.type}"`);
    if (['repairBonus', 'humanEventBonus'].includes(cp.skill?.type) && !(cp.skill.value >= 1 && cp.skill.value <= 3)) errors.push(`${w}: 専用の力の上乗せは1〜3`);
    for (const k of ['startTrust', 'startFear', 'skillTrust']) if (!(cp[k] >= 0 && cp[k] <= 100)) errors.push(`${w}: ${k} は0〜100`);
    for (const k of ['warning', 'farewell', 'bittenFarewell', 'escapeLine']) if (!cp[k]) errors.push(`${w}: ${k} の台詞がない`);
    if (!(cp.short?.length >= 1)) errors.push(`${w}: 短い一言（short）がない`);
    // 戦闘で頼めること（P4）
    const rq = cp.request;
    if (!rq) {
      if (cp.skill?.type !== 'none') errors.push(`${w}: 戦闘で頼めること（request）がない（頼めないのは、専用の力のない「守る相手」だけ）`);
    } else {
      const ef = rq.effect ?? {};
      if (ef.type === 'attack' && !(ef.damage >= 1 && ef.damage <= 12)) errors.push(`${w}: 頼む攻撃のダメージは1〜12`);
      else if (ef.type === 'shout' && !(ef.stunRounds >= 1 && ef.stunRounds <= 2 && ef.noise >= 0)) errors.push(`${w}: 大声は1〜2ターン、騒音0以上`);
      else if (ef.type === 'heal' && !(ef.hp >= 1 && ef.hp <= 8)) errors.push(`${w}: 頼む手当ての回復は1〜8`);
      else if (ef.type === 'attack' && ef.noise !== undefined && !(ef.noise >= 0 && ef.noise <= 3)) errors.push(`${w}: 頼む攻撃の騒音は0〜3`);
      else if (!['attack', 'shout', 'heal', 'intimidate', 'listen'].includes(ef.type)) errors.push(`${w}: 知らない頼みごと "${ef.type}"`);
      if (!(rq.biteChance >= 0 && rq.biteChance <= 0.3)) errors.push(`${w}: 頼んだときに噛まれる確率は0〜0.3`);
      for (const k of ['label', 'short', 'successText', 'failText']) if (!rq[k]) errors.push(`${w}: request.${k} がない`);
      if (rq.short && rq.short.length > 3) errors.push(`${w}: request.short は3文字まで（ボタンで切れないように）`);
    }
    if (!(cp.talk?.length >= 5)) errors.push(`${w}: 会話は5行以上`);
    const lineIds = new Set();
    for (const l of cp.talk ?? []) {
      if (lineIds.has(l.id)) errors.push(`${w}: 会話のid "${l.id}" が重複`);
      lineIds.add(l.id);
      for (const cond of l.when ?? []) {
        checkCondition(cond, `${w}/${l.id}`);
        if (!KNOWN_CONDS.includes(cond.type)) errors.push(`${w}/${l.id}: 知らない条件 "${cond.type}"`);
      }
    }
    if (!(cp.talk ?? []).some((l) => !l.when && l.minTrust === undefined)) errors.push(`${w}: 条件のない会話が1行以上必要（最初の会話）`);
    if (!events.some((e) => e.companion === cp.id)) errors.push(`${w}: 加入イベントがない`);
  }
  for (const f of fragments) {
    if (!f.title || !f.text || !f.hint) errors.push(`fragment ${f.id}: 題・本文・ヒントが必要`);
    if (!usedFragments.has(f.id)) errors.push(`fragment ${f.id}: 見つけられる場所（イベントかクエストの結末）がない`);
  }
  for (const id of ['ED01', 'ED02', 'ED03', 'ED04', 'ED05', 'ED06', 'ED07', 'ED08', 'ED08M']) if (!has('ending', id)) errors.push(`ending ${id} がない`);

  // 結末の絵（リザルト画面）：絵がまだなくても、題だけは決めておく
  for (const e of endings) {
    const w = `ending ${e.id}`;
    if (!/^ed_[a-z_]+$/.test(e.illust ?? '')) errors.push(`${w}: 結末の絵（illust）は ed_○○`);
    for (const [id, x] of Object.entries(e.characterIllust ?? {})) {
      ref('character', id, w);
      if (!e.characterText?.[id]) errors.push(`${w}: ${id} だけの絵には、${id} だけの文（characterText）が要る`);
      if (!/^ed_[a-z_]+$/.test(x)) errors.push(`${w}: キャラごとの絵（characterIllust）は ed_○○`);
    }
    if (e.characterIllust && !e.closing) errors.push(`${w}: キャラごとの絵のあとで切りかえる、締めの文（closing）が要る`);
  }

  return { errors, count, idCount: ids.size };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = fileURLToPath(new URL('../data/', import.meta.url));
  const { errors, count, idCount } = validate(root);
  if (errors.length) {
    console.error(`データ検証に失敗しました（${errors.length}件）`);
    for (const e of errors) console.error(' - ' + e);
    process.exit(1);
  }
  console.log(`データ検証OK：${count}ファイル、${idCount}件のid`);
}

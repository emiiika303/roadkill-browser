// data/ 以下のJSONを検証する（GDD 16.1、テストT13・T19）。
// - JSONとして読めること、idの重複がないこと
// - 参照先（アイテム、素材、敵、状態、イベント、場面）が存在すること
// - イベントの形式：選択肢2〜3個、判定なしが最低1つ、効果は2つまで、数値が基準内
// - 場面がすべて入口からたどり着けること
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  const questFiles = Object.keys(files).filter((k) => k.startsWith('quests/')).map((k) => files[k]);
  const events = [
    ...Object.keys(files).filter((k) => k.startsWith('events/')).flatMap((k) => files[k]),
    ...questFiles.flatMap((q) => q.events ?? []),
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

  const has = (kind, id) => ids.has(`${kind}:${id}`);
  const ref = (kind, id, where) => {
    if (!has(kind, id)) errors.push(`${where}: ${kind} "${id}" が見つかりません`);
  };

  for (const ch of characters) {
    for (const s of STATS) if (typeof ch.stats?.[s] !== 'number' || ch.stats[s] < 1 || ch.stats[s] > 10) errors.push(`character ${ch.id}: ${s} は1〜10`);
    if (!Array.isArray(ch.traitSets) || ch.traitSets.length !== 2) errors.push(`character ${ch.id}: 特性セットは2つ`);
    for (const set of ch.traitSets ?? []) {
      for (const it of set.startingItems ?? []) ref('item', it.itemId, `character ${ch.id}/${set.id}`);
      for (const m of set.startingMaterials ?? []) ref('material', m.materialId, `character ${ch.id}/${set.id}`);
      for (const e of set.effects ?? []) if (e.type === 'predecoded') ref('enemy', e.enemyId, `character ${ch.id}/${set.id}`);
    }
  }
  for (const r of recipes) {
    for (const m of r.materials) ref('material', m.materialId, `recipe ${r.id}`);
    ref('item', r.resultItemId, `recipe ${r.id}`);
  }
  for (const e of enemies) {
    if (!Array.isArray(e.hitTexts) || e.hitTexts.length !== 3) errors.push(`enemy ${e.id}: 攻撃文は3種`);
    for (const d of e.drop ?? []) ref('material', d.materialId, `enemy ${e.id}`);
    if (!e.echo?.lines?.length) errors.push(`enemy ${e.id}: 残響の台詞がありません`);
    if (!Number.isInteger(e.xp) || e.xp < 0) errors.push(`enemy ${e.id}: 経験値（xp）がない`);
    if (![7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].includes(e.echo?.decodeDifficulty)) errors.push(`enemy ${e.id}: 解読の目標値は7〜17（10面サイコロ）`);
    if (e.isBoss && e.canFlee) errors.push(`enemy ${e.id}: クエストの主からは逃走できない設定にする`);
    const ans = e.echo?.answer;
    if (!ans) errors.push(`enemy ${e.id}: 応え方（echo.answer）がありません`);
    else {
      const inRange = (i) => Number.isInteger(i) && i >= 0 && i < ans.options.length;
      if (ans.options.length < 3) errors.push(`enemy ${e.id}: 応え方の選択肢は3つ以上`);
      if (ans.length < 1 || ans.length > 3) errors.push(`enemy ${e.id}: 応え方の手数は1〜3`);
      if (ans.fixed.length < 1 || ans.fixed.length > ans.length) errors.push(`enemy ${e.id}: 決まった手は1手以上、手数以下`);
      if (![...ans.fixed, ...ans.pool].every(inRange)) errors.push(`enemy ${e.id}: 応え方の番号が選択肢の範囲外`);
      if (ans.pool.length < ans.length - ans.fixed.length) errors.push(`enemy ${e.id}: 1体ごとに選ぶ手の候補が足りない`);
      if (ans.hints.length !== ans.options.length) errors.push(`enemy ${e.id}: ヒントは選択肢と同じ数にする`);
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
  const checkCondition = (cond, where) => {
    if (!cond) return;
    if (cond.type === 'hasItem') ref('item', cond.itemId, where);
    if (cond.type === 'decoded') ref('enemy', cond.enemyId, where);
    if (cond.type === 'worldChange') ref('worldChange', cond.id, where);
  };
  const questStageIds = new Set(quests.flatMap((q) => [...q.stages, ...q.sub.stages].map((s) => s.id)));

  for (const ev of events) {
    const where = `event ${ev.id}`;
    if (!ev.nodes?.[ev.entryNode]) errors.push(`${where}: 入口の場面 "${ev.entryNode}" がありません`);
    for (const c of ev.conditions ?? []) checkCondition(c, where);
    const reach = new Set([ev.entryNode]);
    const edges = new Map();
    for (const [nodeId, node] of Object.entries(ev.nodes ?? {})) {
      const w = `${where}/${nodeId}`;
      const outs = [];
      if (node.choices.length < 2 || node.choices.length > 3) errors.push(`${w}: 選択肢は2〜3個（今は${node.choices.length}個）`);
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
        for (const [label, out] of [['成功', ch.success], ['失敗', ch.failure]]) {
          if (!out) continue;
          const effects = out.effects ?? [];
          if (effects.length > 2) errors.push(`${cw}(${label}): 効果は2つまで`);
          for (const e of effects) {
            const ew = `${cw}(${label})`;
            if (e.type === 'item') ref('item', e.itemId, ew);
            if (e.type === 'material') ref('material', e.materialId, ew);
            if (e.type === 'loot') ref('lootPool', e.pool, ew);
            if (e.type === 'addCondition' || e.type === 'removeCondition') ref('condition', e.conditionId, ew);
            if (e.type === 'decode') ref('enemy', e.enemyId, ew);
            if (e.type === 'combat') {
              for (const id of e.enemies) ref('enemy', id, ew);
              if (!['first', 'normal', 'ambush', 'random'].includes(e.start)) errors.push(`${ew}: 戦闘の始まり方（start）は first・normal・ambush・random`);
              if (e.onWin) {
                if (!ev.nodes[e.onWin]) errors.push(`${ew}: 勝利後の場面 "${e.onWin}" がありません`);
                outs.push(e.onWin);
              }
            }
            if (e.type === 'quest' && e.action === 'setStage' && !questStageIds.has(e.stageId)) errors.push(`${ew}: クエストの段階 "${e.stageId}" がありません`);
            if (ev.kind === 'random') {
              if (e.type === 'despair' && Math.abs(e.value) > 4) errors.push(`${ew}: ランダムイベントの絶望値は±4まで`);
              if ((e.type === 'hp' || e.type === 'mind') && Math.abs(e.value) > 3) errors.push(`${ew}: 体力・精神力は±3まで`);
              if (e.type === 'time' && e.minutes > 40) errors.push(`${ew}: 時間は+40分まで`);
            }
          }
          const nexts = [];
          if (typeof out.next === 'string') nexts.push(out.next);
          else if (out.next) nexts.push(...Object.values(out.next.map));
          for (const n of nexts) {
            if (n === '@quest') continue;
            if (!ev.nodes[n]) errors.push(`${cw}(${label}): 次の場面 "${n}" がありません`);
            outs.push(n);
          }
          if (out.next && typeof out.next === 'object' && ev.hiddenStateRoll?.key !== out.next.byHidden)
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
    if (!has('location', ev.area)) errors.push(`${where}: エリア "${ev.area}" がありません`);
  }

  for (const q of quests) {
    ref('part', q.partId, `quest ${q.id}`);
    for (const st of [...q.stages, ...q.sub.stages]) {
      ref('event', st.eventId, `quest ${q.id}/${st.id}`);
      ref('location', st.area, `quest ${q.id}/${st.id}`);
    }
    if (!q.sub?.stages?.length) errors.push(`quest ${q.id}: サブクエストが必要です`);
    for (const id of ['normal', 'special', 'cost']) if (!q.endings.some((e) => e.id === id)) errors.push(`quest ${q.id}: 結末 ${id} がありません`);
    // ルートと経験値：A（special）50・B（normal）30・C（cost）20
    const ROUTE_XP = { special: ['A', 50], normal: ['B', 30], cost: ['C', 20] };
    for (const e of q.endings) {
      const want = ROUTE_XP[e.id];
      if (want && (e.route !== want[0] || e.xp !== want[1])) errors.push(`quest ${q.id}: 結末 ${e.id} は ${want[0]}ルート・経験値${want[1]} にしてください`);
    }
    if (q.sub.rewardItemId) ref('item', q.sub.rewardItemId, `quest ${q.id}`);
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

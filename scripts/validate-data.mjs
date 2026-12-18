// data/ 以下のJSONを検証する（GDD 16.1）。
// P0では「JSONとして読めること」と「idの重複がないこと」だけを確認する。
// 型ごとのスキーマ検証はP1でデータを追加するときに拡張する。
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('../data/', import.meta.url).pathname;
const errors = [];
const ids = new Map();
let count = 0;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith('.json')) check(path);
  }
}

function check(path) {
  count++;
  const rel = relative(root, path);
  let json;
  try {
    json = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    errors.push(`${rel}: JSONとして読めません (${e.message})`);
    return;
  }
  const entries = Array.isArray(json) ? json : [json];
  for (const entry of entries) {
    if (!entry || typeof entry.id !== 'string') continue;
    if (ids.has(entry.id)) errors.push(`${rel}: id "${entry.id}" が ${ids.get(entry.id)} と重複しています`);
    else ids.set(entry.id, rel);
  }
}

walk(root);

if (errors.length) {
  console.error(`データ検証に失敗しました（${errors.length}件）`);
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}
console.log(`データ検証OK：${count}ファイル、${ids.size}件のid`);

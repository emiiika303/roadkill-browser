/**
 * ランの保存（IndexedDB、GDD 16.3）。
 * - 保存するたびに、それまでの保存を「1つ前の予備」に移す。
 * - 読み込みは検証してから。今の保存が壊れていたら、予備を使う。
 * - 書き出し（JSONファイル）と読み込みにも対応する。
 */
import { CONTENT } from '../core/content';
import { emptyMeta, type MetaState, parseMeta } from '../core/meta';
import { parseSave, type SaveFile, wrapRun } from '../core/save';
import type { RunState } from '../core/types';

const DB_NAME = 'roadkill';
const STORE = 'runs';
const KEY_CURRENT = 'current';
const KEY_BACKUP = 'backup';
/** 周回の記録（図鑑・断片・解放）。ランの保存とは別に置き、ランを消しても残す */
const KEY_META = 'meta';
/** P1の簡易セーブ（localStorage）。P2では引き継がないので消す */
const OLD_P1_KEY = 'roadkill.p1.run.v1';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('このブラウザでは保存が使えません'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('保存先を開けません'));
    req.onblocked = () => reject(new Error('保存先が使用中です'));
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('保存に失敗しました'));
    tx.onabort = () => reject(tx.error ?? new Error('保存に失敗しました'));
  });
}

function getKey(db: IDBDatabase, key: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('読み込みに失敗しました'));
  });
}

export function forgetOldSave(): void {
  try {
    window.localStorage.removeItem(OLD_P1_KEY);
  } catch {
    // 何もしない
  }
}

/** 保存は順番に1つずつ行う（前の保存が終わる前に次を書かない） */
let chain: Promise<unknown> = Promise.resolve();

/** 保存する。今の保存を1つ前の予備に移してから、新しい保存を書く。失敗したら false */
export function saveRun(run: RunState): Promise<boolean> {
  const job = chain.then(async () => {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    const st = tx.objectStore(STORE);
    const prev = st.get(KEY_CURRENT);
    prev.onsuccess = () => {
      const old = prev.result as SaveFile | undefined;
      // 同じランの進んだ版だけを上書きする。予備は「1つ前」
      if (old && old.run.runId === run.runId && old.revision !== run.revision) st.put(old, KEY_BACKUP);
      if (old && old.run.runId !== run.runId) st.delete(KEY_BACKUP);
      st.put(wrapRun(run), KEY_CURRENT);
    };
    await done(tx);
    return true;
  });
  chain = job.catch(() => false);
  return job.catch(() => false);
}

export async function clearRun(): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(KEY_CURRENT);
    tx.objectStore(STORE).delete(KEY_BACKUP);
    await done(tx);
  } catch {
    // 消せなくても続けられる
  }
}

export interface LoadResult {
  run: RunState | null;
  /** 今の保存が壊れていて、予備から戻したとき */
  fromBackup: boolean;
  /** 読めなかった理由（あれば） */
  problem?: string;
}

/** 続きのランを読み込む（終わったランは続きにしない） */
export async function loadRun(): Promise<LoadResult> {
  let db: IDBDatabase;
  try {
    db = await openDb();
  } catch (e) {
    return { run: null, fromBackup: false, problem: (e as Error).message };
  }
  const tryKey = async (key: string): Promise<{ run: RunState | null; problem?: string }> => {
    try {
      const raw = await getKey(db, key);
      if (raw === undefined) return { run: null };
      const r = parseSave(raw, CONTENT);
      if (!r.ok) return { run: null, problem: r.reason };
      return { run: r.save.run.phase === 'result' ? null : r.save.run };
    } catch (e) {
      return { run: null, problem: (e as Error).message };
    }
  };
  const cur = await tryKey(KEY_CURRENT);
  if (cur.run || !cur.problem) return { run: cur.run, fromBackup: false };
  const bak = await tryKey(KEY_BACKUP);
  if (bak.run) return { run: bak.run, fromBackup: true, problem: cur.problem };
  return { run: null, fromBackup: false, problem: cur.problem };
}

/** JSONファイルとして書き出す */
export function exportRun(run: RunState): void {
  const blob = new Blob([JSON.stringify(wrapRun(run))], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `roadkill-save-${run.runId.slice(0, 8)}-r${run.revision}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** ファイルを選んで読み込む。検証できたランだけを返す（保存はまだしない） */
export function pickImportFile(): Promise<{ run: RunState } | { error: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      if (file.size > 5_000_000) {
        resolve({ error: 'ファイルが大きすぎます' });
        return;
      }
      file
        .text()
        .then((text) => {
          let data: unknown;
          try {
            data = JSON.parse(text);
          } catch {
            resolve({ error: 'JSONとして読めません' });
            return;
          }
          const r = parseSave(data, CONTENT);
          if (!r.ok) resolve({ error: r.reason });
          else if (r.save.run.phase === 'result') resolve({ error: 'もう終わったランです' });
          else resolve({ run: r.save.run });
        })
        .catch(() => resolve({ error: 'ファイルを読めません' }));
    });
    input.click();
  });
}

// ---------------------------------------------------------------- 周回の記録（GDD 14.2）

/** 周回の記録を読む。なければ・壊れていれば空の記録 */
export async function loadMeta(): Promise<MetaState> {
  try {
    const db = await openDb();
    return parseMeta(await getKey(db, KEY_META), CONTENT);
  } catch {
    return emptyMeta();
  }
}

/** 周回の記録を保存する（ランの保存と同じ順番待ちに並べる）。失敗したら false */
export function saveMeta(meta: MetaState): Promise<boolean> {
  const job = chain.then(async () => {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(meta, KEY_META);
    await done(tx);
    return true;
  });
  chain = job.catch(() => false);
  return job.catch(() => false);
}

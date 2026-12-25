/**
 * ディレクターが用意した絵（assets/ のPNG）の読み込み（P4後半⑥の先取り）。
 * - 顔：assets/faces/face_（人物のid）.png（96×96。48×48の2倍）
 * - 敵：assets/enemies/enemy_（絵のid）.png（1枚。256×384、2:3）
 *   倒れた絵は enemy_down_（絵のid）.png（512×288、16:9。戦闘の結果の画面。読めなければ場所の絵を暗くして代わりにする）
 * - アイテム：assets/items/item_（アイテムのid）.png・material_（素材のid）.png（64×64、正方形）
 * - タイトル画面：assets/title/title.png（256×144。題字も絵に入っている）
 * - 場面：assets/scenes/scene_（場面のid）.png（512×288、16:9）と、重ね絵 overlay_（名前）.png
 *   夜の絵 scene_○○_night.png があれば、夜はそちらを使う
 *   拠点のコマンドの画面は scene_act_○○.png（なければ部屋の絵で代わりにする）
 *   組み立ては sceneArt.ts（場面の絵だけは網点に変えず、白黒の線のまま使う）
 * - 胸から上：assets/busts/bust_（人物のid）.png（256×288、背景は透明。なければ顔の絵で代わりにする）
 *   仲間と話す画面・キャラ選択・八木質店で使う。上の欄と人物画面の顔のアップも、ここから切り出す（faceCrop.ts）
 * 絵がない人物・敵・アイテムは、これまでのコードで描いた絵（アイテムは種類ごとの仮の絵）を使う。
 * どの絵も緑の4段階（ink.ts）に変えてから出す。
 */
import type { ItemCategory } from '../../core/types';
import { itemIconMap, materialIconMap } from './icons';
import { FACE_CROP } from './faceCrop';
import { ENEMY_STANDIN, SCENE_STANDIN } from './standin';
import { drawMap, drawPortrait, faceMap, INK, inkLineArt, scale2x } from './ink';

const FACE_URLS = import.meta.glob<string>('../../../assets/faces/*.png', { eager: true, query: '?url', import: 'default' });
const ENEMY_URLS = import.meta.glob<string>('../../../assets/enemies/*.png', { eager: true, query: '?url', import: 'default' });
const ITEM_URLS = import.meta.glob<string>('../../../assets/items/*.png', { eager: true, query: '?url', import: 'default' });
const TITLE_URLS = import.meta.glob<string>('../../../assets/title/*.png', { eager: true, query: '?url', import: 'default' });

const BUST_URLS = import.meta.glob<string>('../../../assets/busts/*.png', { eager: true, query: '?url', import: 'default' });
const SCENE_URLS = import.meta.glob<string>('../../../assets/scenes/*.png', { eager: true, query: '?url', import: 'default' });

/** 「…/face_aoi.png」→「aoi」のように、ファイル名からidを取り出す */
function byName(urls: Record<string, string>, prefix: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const [path, url] of Object.entries(urls)) {
    const name = path.split('/').pop()?.replace(/\.png$/, '') ?? '';
    if (name.startsWith(prefix)) m.set(name.slice(prefix.length), url);
  }
  return m;
}
const faceUrls = byName(FACE_URLS, 'face_');
const enemyUrls = byName(ENEMY_URLS, 'enemy_');
const DOWN = 'down_';
/** 立っている敵の絵（倒れた絵は急がないので、あとで読む） */
const standingUrls = [...enemyUrls].filter(([id]) => !id.startsWith(DOWN)).map(([, url]) => url);
const fallenUrls = [...enemyUrls].filter(([id]) => id.startsWith(DOWN)).map(([, url]) => url);
const itemUrls = byName(ITEM_URLS, 'item_');
const materialUrls = byName(ITEM_URLS, 'material_');
const sceneUrls = byName(SCENE_URLS, 'scene_');
const overlayUrls = byName(SCENE_URLS, 'overlay_');
const bustUrls = byName(BUST_URLS, 'bust_');
const titleUrl = byName(TITLE_URLS, '').get('title');

/** タイトル画面の絵が用意されているか（あれば、題字は絵のほうを使う） */
export const HAS_TITLE_IMAGE = titleUrl !== undefined;

/** 顔の絵の大きさ（画面に出す大きさと同じ。ぼかさずに1倍で出す） */
export const FACE_SIZE = 96;

const images = new Map<string, HTMLImageElement>();
function load(url: string): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  const hit = images.get(url);
  if (hit?.complete) return Promise.resolve(hit.naturalWidth > 0 ? hit : null);
  const img = hit ?? new Image();
  images.set(url, img);
  return new Promise((resolve) => {
    img.addEventListener('load', () => resolve(img), { once: true });
    img.addEventListener('error', () => resolve(null), { once: true });
    if (!img.src) img.src = url;
  });
}
const ready = (url: string | undefined): HTMLImageElement | null => {
  if (!url) return null;
  const img = images.get(url);
  return img?.complete && img.naturalWidth > 0 ? img : null;
};

/** 顔と敵の絵をすべて読み込む。読み終わったら画面を描き直す */
export const artReady: Promise<void> = Promise.all(
  [...faceUrls.values(), ...Object.keys(FACE_CROP).flatMap((id) => bustUrls.get(id) ?? []), ...standingUrls, ...itemUrls.values(), ...materialUrls.values(), ...(titleUrl ? [titleUrl] : [])].map(load),
).then(() => undefined);

// 場面の絵は数が多いので、顔や敵のあとで裏で読んでおく（いま要る場面は sceneImage がすぐに読み始める）
void artReady.then(() => Promise.all([...fallenUrls, ...sceneUrls.values(), ...overlayUrls.values(), ...bustUrls.values()].map(load)));

function loadNow(url: string | undefined): HTMLImageElement | null {
  if (url && !images.has(url)) void load(url);
  return ready(url);
}
/** 専用の画面の絵（act_○○）など、用意されているかどうか */
export function hasScene(sceneId: string): boolean {
  return sceneUrls.has(SCENE_FILE[sceneId] ?? sceneId);
}
/** 実際に描く場面のid。新しい場面の絵が届くまでは、今の絵のid */
export function sceneToDraw(sceneId: string): string {
  return hasScene(sceneId) ? sceneId : (SCENE_STANDIN[sceneId] ?? sceneId);
}
const bustCache = new Map<string, string>();
/** 胸から上の絵が読めるのを待つ（用意されていなければ、すぐ終わる） */
export async function bustReady(id: string): Promise<void> {
  const url = bustUrls.get(id);
  if (url) await load(url);
}
/** 胸から上の絵（256×288、背景は透明）を緑の4段階にしたdata URL。用意されていない・まだ読めていなければ空文字 */
export function bustUrl(id: string): string {
  const hit = bustCache.get(id);
  if (hit !== undefined) return hit;
  const img = loadNow(bustUrls.get(id));
  if (!img || typeof document === 'undefined') return '';
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth;
  cv.height = img.naturalHeight;
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return '';
  g.drawImage(img, 0, 0);
  // 絵の下に透明なすき間があれば、体が浮いて見えないように下の端までおろす
  const px = g.getImageData(0, 0, cv.width, cv.height).data;
  let last = px.length - 1;
  while (last > 0 && (px[last] ?? 0) < 128) last -= 4;
  const gap = cv.height - 1 - Math.floor(last / 4 / cv.width);
  if (last > 0 && gap > 0) {
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(img, 0, gap);
  }
  inkLineArt(g, cv.width, cv.height);
  const url = cv.toDataURL();
  bustCache.set(id, url);
  return url;
}

/** セーフハウスは1番の部屋（居間）の絵を使う */
const SCENE_FILE: Record<string, string> = { safehouse: 'safehouse_01', safehouse_night: 'safehouse_01_night' };
/** 場面の絵（まだ読めていない・用意されていなければ null。そのときはコードで描いた場面を使う） */
export function sceneImage(sceneId: string): HTMLImageElement | null {
  return loadNow(sceneUrls.get(SCENE_FILE[sceneId] ?? sceneId));
}
/** 場面に重ねる絵（fire＝遠くの火災、blockade＝道の封鎖） */
export function overlayImage(name: 'fire' | 'blockade'): HTMLImageElement | null {
  return loadNow(overlayUrls.get(name));
}

/** タイトル画面の絵（読めていなければ null。そのときはコードで描いた背景を使う） */
export function titleImage(): HTMLImageElement | null {
  return ready(titleUrl);
}

const faceCache = new Map<string, string>();
/**
 * 顔の絵（4段階にした96×96のdata URL）。用意された絵がまだ読めていなければ、
 * コードで描いた48×48の顔を2倍にして使う。どちらもなければ空文字。
 */
export function faceUrl(id: string): string {
  const img = ready(faceUrls.get(id));
  const key = `${id}:${img ? 'png' : 'code'}`;
  const hit = faceCache.get(key);
  if (hit !== undefined) return hit;
  if (typeof document === 'undefined' || (!img && !faceMap(id))) return '';
  const cv = document.createElement('canvas');
  cv.width = FACE_SIZE;
  cv.height = FACE_SIZE;
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return '';
  g.imageSmoothingEnabled = false;
  if (img) {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, FACE_SIZE, FACE_SIZE);
    g.drawImage(img, 0, 0, FACE_SIZE, FACE_SIZE);
    inkLineArt(g, FACE_SIZE, FACE_SIZE);
  } else {
    const small = document.createElement('canvas');
    small.width = 48;
    small.height = 48;
    const sg = small.getContext('2d', { willReadFrequently: true });
    if (!sg) return '';
    drawPortrait(sg, id);
    g.drawImage(small, 0, 0, FACE_SIZE, FACE_SIZE);
  }
  const url = cv.toDataURL();
  faceCache.set(key, url);
  return url;
}

const closeFaceCache = new Map<string, string>();
/** 上の欄と人物画面に出す、顔のアップ（4段階にして2倍にしたdata URL）。胸から上の絵がまだ読めていなければ、ふつうの顔の絵 */
export function closeFaceUrl(id: string): string {
  const hit = closeFaceCache.get(id);
  if (hit !== undefined) return hit;
  const at = FACE_CROP[id];
  const img = ready(bustUrls.get(id));
  if (!at || !img || typeof document === 'undefined') return faceUrl(id);
  const src = document.createElement('canvas');
  src.width = at.size;
  src.height = at.size;
  const sg = src.getContext('2d', { willReadFrequently: true });
  const cv = document.createElement('canvas');
  cv.width = at.size * 2;
  cv.height = at.size * 2;
  const g = cv.getContext('2d');
  if (!sg || !g) return faceUrl(id);
  sg.drawImage(img, -at.x, -at.y);
  inkLineArt(sg, at.size, at.size);
  g.fillStyle = INK.paper;
  g.fillRect(0, 0, cv.width, cv.height);
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0, cv.width, cv.height);
  const url = cv.toDataURL();
  closeFaceCache.set(id, url);
  return url;
}

const spriteCache = new Map<string, HTMLCanvasElement>();
/**
 * 敵の絵（1枚）を緑の4段階にしたもの（元の大きさのまま）。hot は激昂したときの、赤が混ざった絵。
 * まだ読めていない・用意されていなければ null。
 */
export function enemySprite(spriteId: string, hot = false): HTMLCanvasElement | null {
  if (!enemyUrls.has(spriteId) && ENEMY_STANDIN[spriteId]) return enemySprite(ENEMY_STANDIN[spriteId], hot);
  const key = hot ? `${spriteId}:hot` : spriteId;
  const hit = spriteCache.get(key);
  if (hit) return hit;
  const img = ready(enemyUrls.get(spriteId));
  if (!img || typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth;
  cv.height = img.naturalHeight;
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(img, 0, 0);
  // 倒れた絵の血は赤のまま残す
  inkLineArt(g, cv.width, cv.height, { red: spriteId.startsWith(DOWN) ? 'red' : 'shade', hot });
  spriteCache.set(key, cv);
  return cv;
}

/** 倒れた敵の絵（512×288）。用意されていない・まだ読めていなければ null */
export function fallenSprite(spriteId: string): HTMLCanvasElement | null {
  if (!enemyUrls.has(DOWN + spriteId) && ENEMY_STANDIN[spriteId]) return fallenSprite(ENEMY_STANDIN[spriteId]);
  loadNow(enemyUrls.get(DOWN + spriteId));
  return enemySprite(DOWN + spriteId);
}

/** アイテムの絵の大きさ（仮の絵は16×16をScale2xで32×32にし、画面では2倍で出す） */
export const ICON_SIZE = 64;
const iconCache = new Map<string, string>();
/** 用意された絵（64×64）か、仮の絵（32×32）を、緑の4段階にしたdata URL。背景は透明 */
function iconUrl(key: string, img: HTMLImageElement | null, fallback: () => string[]): string {
  const hit = iconCache.get(key);
  if (hit !== undefined) return hit;
  if (typeof document === 'undefined') return '';
  const cv = document.createElement('canvas');
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return '';
  if (img) {
    cv.width = ICON_SIZE;
    cv.height = ICON_SIZE;
    g.drawImage(img, 0, 0, ICON_SIZE, ICON_SIZE);
    inkLineArt(g, ICON_SIZE, ICON_SIZE);
  } else {
    cv.width = 32;
    cv.height = 32;
    drawMap(g, scale2x(fallback()), { k: INK.ink, w: INK.paper }, 0, 0, 1);
  }
  const url = cv.toDataURL();
  iconCache.set(key, url);
  return url;
}
export function itemIconUrl(itemId: string, category: ItemCategory): string {
  const img = ready(itemUrls.get(itemId));
  return iconUrl(`item:${itemId}:${img ? 'png' : category}`, img, () => itemIconMap(itemId, category));
}
export function materialIconUrl(materialId: string): string {
  const img = ready(materialUrls.get(materialId));
  return iconUrl(img ? `mat:${materialId}:png` : `mat:${materialId}:code`, img, () => materialIconMap(materialId));
}

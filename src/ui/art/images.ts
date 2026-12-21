/**
 * ディレクターが用意した絵（assets/ のPNG）の読み込み（P4後半⑥の先取り）。
 * - 顔：assets/faces/face_（人物のid）.png（96×96。48×48の2倍）
 * - 敵：assets/enemies/enemy_（絵のid）_1.png（立つ）・_2.png（襲いかかる）（64×96の比、2:3）
 * - アイテム：assets/items/item_（アイテムのid）.png・material_（素材のid）.png（64×64、正方形）
 * - タイトル画面：assets/title/title.png（256×144。題字も絵に入っている）
 * 絵がない人物・敵・アイテムは、これまでのコードで描いた絵（アイテムは種類ごとの仮の絵）を使う。
 * どの絵も紙とインクの網点（inkify）に変えてから出す。
 */
import type { ItemCategory } from '../../core/types';
import { itemIconMap, materialIconMap } from './icons';
import { drawMap, drawPortrait, faceMap, INK, inkify, inkLineArt, scale2x } from './ink';

const FACE_URLS = import.meta.glob<string>('../../../assets/faces/*.png', { eager: true, query: '?url', import: 'default' });
const ENEMY_URLS = import.meta.glob<string>('../../../assets/enemies/*.png', { eager: true, query: '?url', import: 'default' });
const ITEM_URLS = import.meta.glob<string>('../../../assets/items/*.png', { eager: true, query: '?url', import: 'default' });
const TITLE_URLS = import.meta.glob<string>('../../../assets/title/*.png', { eager: true, query: '?url', import: 'default' });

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
const itemUrls = byName(ITEM_URLS, 'item_');
const materialUrls = byName(ITEM_URLS, 'material_');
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
  [...faceUrls.values(), ...enemyUrls.values(), ...itemUrls.values(), ...materialUrls.values(), ...(titleUrl ? [titleUrl] : [])].map(load),
).then(() => undefined);

/** タイトル画面の絵（読めていなければ null。そのときはコードで描いた背景を使う） */
export function titleImage(): HTMLImageElement | null {
  return ready(titleUrl);
}

const faceCache = new Map<string, string>();
/**
 * 顔の絵（網点にした96×96のdata URL）。用意された絵がまだ読めていなければ、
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
    inkify(g, FACE_SIZE, FACE_SIZE, { lo: 0.2, hi: 0.7 });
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

const spriteCache = new Map<string, HTMLCanvasElement>();
/**
 * 敵の絵（frame 0＝立つ、1＝襲いかかる）を紙・インク・差し色にしたもの（元の大きさのまま）。
 * まだ読めていない・用意されていなければ null。
 */
export function enemySprite(spriteId: string, frame: 0 | 1): HTMLCanvasElement | null {
  const key = `${spriteId}_${frame + 1}`;
  const hit = spriteCache.get(key);
  if (hit) return hit;
  const img = ready(enemyUrls.get(key));
  if (!img || typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth;
  cv.height = img.naturalHeight;
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(img, 0, 0);
  inkLineArt(g, cv.width, cv.height);
  spriteCache.set(key, cv);
  return cv;
}

/** アイテムの絵の大きさ（仮の絵は16×16をScale2xで32×32にし、画面では2倍で出す） */
export const ICON_SIZE = 64;
const iconCache = new Map<string, string>();
/** 用意された絵（64×64）か、仮の絵（32×32）を、紙・インクの色にしたdata URL。背景は透明 */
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
  return iconUrl(img ? `mat:${materialId}:png` : 'mat:code', img, materialIconMap);
}

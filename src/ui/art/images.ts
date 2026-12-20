/**
 * ディレクターが用意した絵（assets/ のPNG）の読み込み（P4後半⑥の先取り）。
 * - 顔：assets/faces/face_（人物のid）.png（96×96。48×48の2倍）
 * - 敵：assets/enemies/enemy_（絵のid）_1.png（立つ）・_2.png（襲いかかる）（64×96の比、2:3）
 * 絵がない人物・敵は、これまでのコードで描いた絵を使う。
 * どの絵も紙とインクの網点（inkify）に変えてから出す。
 */
import { drawPortrait, faceMap, inkify, inkLineArt } from './ink';

const FACE_URLS = import.meta.glob<string>('../../../assets/faces/*.png', { eager: true, query: '?url', import: 'default' });
const ENEMY_URLS = import.meta.glob<string>('../../../assets/enemies/*.png', { eager: true, query: '?url', import: 'default' });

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
export const artReady: Promise<void> = Promise.all([...faceUrls.values(), ...enemyUrls.values()].map(load)).then(() => undefined);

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

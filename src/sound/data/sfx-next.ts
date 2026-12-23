/**
 * 効果音の新しい案（ディレクターの試聴待ち。ゲームではまだ鳴らない）を置くところと、idから効果音を探す関数。
 * 案があるときは LIST に入れると、試聴ページに「新しい案」の組が出る。ない音は、ゲームの音のまま。
 */
import type { SfxData } from '../driver';
import { SFX } from './sfx';
import { earlierSfx } from './sfx-v1';
import { SFX_V2, V2_PREFIX } from './sfx-v2';

const LIST: readonly SfxData[] = [];

export const SFX_NEXT: Record<string, SfxData> = Object.fromEntries(LIST.map((s) => [s.id, s]));

export const NEXT_PREFIX = 'new_';

const from = (list: Record<string, SfxData>, prefix: string, id: string): SfxData | undefined => (id.startsWith(prefix) ? list[id.slice(prefix.length)] : undefined);

/** 鳴らす効果音を探す：ふつうの id はゲームの音、「v1_」「v2_」は前の音、「new_」は新しい案 */
export function findSfx(id: string): SfxData | undefined {
  return SFX[id] ?? earlierSfx(id) ?? from(SFX_V2, V2_PREFIX, id) ?? from(SFX_NEXT, NEXT_PREFIX, id);
}

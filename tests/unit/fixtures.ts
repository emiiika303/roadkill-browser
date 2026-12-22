import { CONTENT } from '../../src/core/content';
import type { Content } from '../../src/core/types';

/** P2の基本の5本（部品ごとに1本）。クエストが増えても、基本の流れを決まった依頼で確かめるため */
export const BASE_QUEST_IDS = ['q_garage', 'q_hospital', 'q_delivery', 'q_bus', 'q_gas'];

export const BASE_CONTENT: Content = { ...CONTENT, quests: CONTENT.quests.filter((q) => BASE_QUEST_IDS.includes(q.id)) };

/** 見本の依頼（sample）を特別あつかいしないデータ。依頼の抽選そのものを確かめるため */
export const NO_SAMPLE_CONTENT: Content = { ...CONTENT, quests: CONTENT.quests.map((q) => ({ ...q, sample: false })) };

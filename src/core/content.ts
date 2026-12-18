/**
 * data/ のJSONを読み込み、型付きのコンテンツとしてまとめる。
 * JSONの形が正しいことは scripts/validate-data.mjs とテストで確かめる。
 */
import characters from '../../data/characters/characters.json';
import conditions from '../../data/conditions/conditions.json';
import endings from '../../data/endings/endings.json';
import enemies from '../../data/enemies/enemies.json';
import resEvents from '../../data/events/residential.json';
import shopEvents from '../../data/events/shopping.json';
import items from '../../data/items/items.json';
import locations from '../../data/locations/locations.json';
import materials from '../../data/materials/materials.json';
import garage from '../../data/quests/q_garage.json';
import recipes from '../../data/recipes/recipes.json';
import story from '../../data/text/story.json';
import world from '../../data/world_changes/world_changes.json';
import type {
  CalamityDef,
  CharacterDef,
  ConditionDef,
  Content,
  EndingDef,
  EnemyDef,
  EventDef,
  ItemDef,
  LocationDef,
  LootPoolDef,
  MaterialDef,
  PartDef,
  QuestDef,
  RecipeDef,
  WorldChangeDef,
} from './types';

function as<T>(value: unknown): T {
  return value as T;
}

export const CONTENT: Content = {
  characters: as<CharacterDef[]>(characters),
  items: as<ItemDef[]>(items),
  materials: as<MaterialDef[]>(materials),
  recipes: as<RecipeDef[]>(recipes),
  conditions: as<ConditionDef[]>(conditions),
  enemies: as<EnemyDef[]>(enemies),
  events: [...as<EventDef[]>(resEvents), ...as<EventDef[]>(shopEvents), ...as<EventDef[]>(garage.events)],
  quests: [as<QuestDef>(garage.quest)],
  parts: as<PartDef[]>(world.parts),
  locations: as<LocationDef[]>(locations.locations),
  lootPools: as<LootPoolDef[]>(locations.lootPools),
  worldChanges: as<WorldChangeDef[]>(world.worldChanges),
  calamities: as<CalamityDef[]>(world.calamities),
  endings: as<EndingDef[]>(endings),
  text: as<Content['text']>(story),
};

/** id から定義を引く。見つからなければ例外（データの不備はすぐ分かるように） */
export function byId<T extends { id: string }>(list: readonly T[], id: string): T {
  const found = list.find((x) => x.id === id);
  if (!found) throw new Error(`定義が見つかりません: ${id}`);
  return found;
}

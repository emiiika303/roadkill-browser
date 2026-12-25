/**
 * 場面の性質（ロジックと絵の両方で使う）。屋内の場面では雨を降らせず、火炎瓶も投げられない。
 */
export const INDOOR_SCENES: ReadonlySet<string> = new Set([
  'livingroom',
  'garage',
  'photoshop',
  'shopping',
  'safehouse',
  'ward',
  'powerroom',
  'depot',
  'concourse',
  'corridor',
  'gym',
  'factory',
  'pawnshop',
  'library',
  'building',
  'recordshop',
  'firehouse',
  'partsroom',
  'tireshop',
  'workshop',
  'convenience',
]);

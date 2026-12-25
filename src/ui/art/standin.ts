/**
 * 絵が届くまでの代わり（GDD C78）。左が新しい絵のid、右がそれまで使う今の絵のid。
 * assets/ に同じ名前のファイルを置けば、1枚ずつ新しい絵に切りかわる（ここを消す必要はない）。
 *   場面：assets/scenes/scene_（id）.png（夜は _night。夜の絵だけまだなら、昼の絵を暗くして使う）
 *   敵　：assets/enemies/enemy_（id）.png と、倒れた絵 enemy_down_（id）.png（別々に届いてよい）
 * 内容と頼み方は docs/playtest-fixes-1.md の3章。
 */
export const SCENE_STANDIN: Readonly<Record<string, string>> = {
  recordshop: 'photoshop',
  firehouse: 'depot',
  checkpoint: 'highway',
  partsroom: 'factory',
  tireshop: 'garage',
  yukiehouse: 'residential',
};

export const ENEMY_STANDIN: Readonly<Record<string, string>> = {
  mother: 'homecomer',
  manager: 'giant',
  father: 'homecomer',
  busdriver: 'driver',
  swarm_gas: 'swarm',
  swarm_platform: 'swarm',
  levee: 'swarm',
};

# data/

ゲームのコンテンツ（キャラクター、エコーズ、イベント、クエスト、アイテム、レシピなど）をJSONで置く場所。
エンジンのコードとは分離し、コードを触らずに文章や数値を追加・修正できるようにする（GDD 15.2、16章）。

P1で使っているフォルダ：

```
characters/ conditions/ endings/ enemies/ events/ items/ locations/ materials/
quests/ recipes/ text/ world_changes/
```

- イベントの選択肢は2〜3個、判定なし（auto）を最低1つ、結果の効果は2つまで（GDD 11.5）。
- 次の場面は `next`。`"@quest"` はクエストの次の段階へそのまま進む。
- 鍵付き（locked）の選択肢は、条件を満たしていなくても「［要：〇〇］」と表示される。

今後追加する予定のフォルダ：

```
characters/ enemies/ companions/ quests/ events/ items/ materials/ recipes/
locations/ world_changes/ calamities/ vehicles/ dialogue/ broadcasts/
unlocks/ endings/ schemas/
```

`npm run validate:data` で、JSONの読み込み、idの重複、参照先、イベントの形式、場面の到達可能性を検証する。

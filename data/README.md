# data/

ゲームのコンテンツ（キャラクター、エコーズ、イベント、クエスト、アイテム、レシピなど）をJSONで置く場所。
エンジンのコードとは分離し、コードを触らずに文章や数値を追加・修正できるようにする（GDD 15.2、16章）。

P1から順に追加する予定のフォルダ：

```
characters/ enemies/ companions/ quests/ events/ items/ materials/ recipes/
locations/ world_changes/ calamities/ vehicles/ dialogue/ broadcasts/
unlocks/ endings/ schemas/
```

`npm run validate:data` で、JSONの読み込みとidの重複を検証する。

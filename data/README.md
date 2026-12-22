# data/

ゲームのコンテンツ（キャラクター、エコーズ、イベント、クエスト、アイテム、レシピなど）をJSONで置く場所。
エンジンのコードとは分離し、コードを触らずに文章や数値を追加・修正できるようにする（GDD 15.2、16章）。

P3で使っているフォルダ：

```
characters/ companions/ conditions/ endings/ enemies/ escape/ events/ fragments/ items/
locations/ materials/ quests/ recipes/ text/ traits/ world_changes/
```

- `companions/`：仲間（バフ、専用コマンド、信頼・恐怖の初期値、会話、気配・別れ・脱出の台詞、「呼ぶ者」の敵と遺品）。加入は `events/companions.json` のイベントで `{"type":"recruit"}`。
- `traits/`：レベルアップで選べる特性（`characterId` があればキャラ専用、なければ共通）。効果はエンジンが用意した種類だけ（`src/core/types.ts` の TraitEffect）。
- `fragments/`：真相の断片。見つかる場所は、イベントの `fragment` 欄か効果 `{"type":"fragment"}`（病院の依頼の結末など）。

- `quests/`：1ファイル1クエスト（部品1種につき1本、P2は5本）。結末はイベントの効果 `{"type":"quest","action":"complete","ending":"normal|special|cost"}` で指定する（A=special、B=normal、C=cost）。
- `escape/`：脱出車両（修理の時間と判定）、脱出ルート（ふさぐ崩壊・危険にする崩壊・危険時に加わる敵）、拠点襲撃、最後の危機のイベント。
- `events/` の `area` と `sceneId` に `"*"` を書くと、どこでも起きるイベント（絵は今いる場所）。

- イベントの選択肢は2〜3個、判定なし（auto）を最低1つ、結果の効果は2つまで（GDD 11.5）。
- 次の場面は `next`。`"@quest"` はクエストの次の段階へそのまま進む。
- 鍵付き（locked）の選択肢は、条件を満たしていなくても「［要：〇〇］」と表示される。

今後追加する予定のフォルダ：

```
calamities/ vehicles/ dialogue/ broadcasts/ schemas/
```

`npm run validate:data` で、JSONの読み込み、idの重複、参照先、イベントの形式、場面の到達可能性を検証する。

## 場面のページ・後日談・場所の描写

- **ページ**：イベントの場面（`nodes` の中）に `pages` を書くと、`text` と選択肢の前に1枚ずつ読ませる。クエストの結末には `epilogue`（後日談）として同じ形で書く。
- 1枚に書けるもの：`text`（必ず）、`art`（絵：場面のid、`enemy:oldman` のような顔の大写し、`scene`＝もとに戻す）、`music`（曲のid、`stop`＝止める、`scene`＝もとに戻す）、`sfx`（効果音のid）、`fx`（演出：`blood` 血しぶき・`jump` 驚かせる・`shake`・`dark`・`flash`・`noise`・`warp`）。
- 絵・音楽・血しぶきは、次に変えるまで続く。`sfx` と `fx` はそのページで1回だけ。
- ページのある場面の文章は、幅320のスマホで1行19文字・4行まで（`validate:data` が確かめる）。
- `jump` の前のページでは音楽を止めておく。文章だけで何が起きたか分かるように書く（テストで確かめる）。
- **場所の描写**：`locations.json` の `lines`。枠（`slot`）ごとに、条件（`if`）に合う最初の1つを使い、並んだ順に3つまでつなげる。`lines` がなければ `description` を出す。

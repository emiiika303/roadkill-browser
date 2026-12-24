# data/

ゲームのコンテンツ（キャラクター、エコーズ、イベント、クエスト、アイテム、レシピなど）をJSONで置く場所。
エンジンのコードとは分離し、コードを触らずに文章や数値を追加・修正できるようにする（GDD 15.2、16章）。

P3で使っているフォルダ：

```
characters/ companions/ conditions/ endings/ enemies/ escape/ events/ fragments/ items/
locations/ materials/ quests/ recipes/ text/ traits/ world_changes/
```

- `companions/`：仲間（バフ、専用コマンド、信頼・恐怖の初期値、会話、気配・別れ・脱出の台詞、「呼ぶ者」の敵と遺品）。加入は `events/companions.json` のイベントで `{"type":"recruit"}`。
- `characters/`：操作キャラ。`kana` はカタカナ（名前の下の行に出す）、`quote` はひと言を改行してよい所で区切った並び（1つ7文字、全部で30文字まで。「」は画面で付ける）、`profile` は背景（80〜200文字、改行で段落）。
- `traits/`：レベルアップで選べる特性（`characterId` があればキャラ専用、なければ共通）。効果はエンジンが用意した種類だけ（`src/core/types.ts` の TraitEffect）。
- `fragments/`：真相の断片。見つかる場所は、イベントの `fragment` 欄か効果 `{"type":"fragment"}`（病院の依頼の結末など）。

- `quests/`：1ファイル1クエスト（部品1種につき1本、P2は5本）。結末はイベントの効果 `{"type":"quest","action":"complete","ending":"normal|special|cost"}` で指定する（A=special、B=normal、C=cost）。
- `endings/`：結末。`illust` は結末の絵のid（`assets/scenes/scene_ev_（id）.png`、`ed_○○`）、`characterIllust` はキャラごとの絵（あれば `closing` の前まで出し、`closing` で `illust` に切りかえる）。**絵がなければ、いまの場所の絵のまま。あとからファイルを置くだけで、1枚ずつ出る。** `linesFirst: true` は、仲間の脱出の台詞を結末の文より先に読ませる。仲間の脱出の台詞には、座っている場所を書かない（ひとりなら助手席、ふたりなら後部座席にいる）。
- `items/` の `eaten`：食べ物・飲み物（`category: "food"`）に必ず書く。使った時に、リザルトの「口にした食料・水」に足す数（`{ "food": 1, "water": 1 }`。どちらにも数えない物は `{}`）。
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
- ページにも条件（`if`）を書ける。合わないページは飛ばす。
- `illust`：挿絵のid。**そのページだけ**、場面の絵の代わりに `assets/scenes/scene_ev_（id）.png`（512×288）を出す。雨・夜の暗さは重ねない。絵がまだなければ、場面の絵のまま（あとから絵を置くだけで出る）。 続くページでも同じ絵を出すときは、そのページにも書く。
- `next`：めくるボタンの文字（10文字まで。「振り返る」「すき間をのぞく」など、主人公の動作）。書かなければ「次へ」。見たくない物の直前のページに使う。
- **場所の描写**：`locations.json` の `lines`。枠（`slot`）ごとに、条件（`if`）に合う最初の1つを使い、並んだ順に3つまでつなげる。`lines` がなければ `description` を出す。`mix: true` を付けると、同じ枠の条件に合う `mix` の文から1つを選ぶ（時間がたつと変わる）。
- **着いた時の場面**：`locations.json` の `arrivals`。上から見て、条件（`if`）に合う、まだ読んでいない最初の1つを、着いた時に1度だけ出す。`pages` はイベントと同じ形、`text` は読み終わったあと、行動を選ぶ画面に出る文。`illust` を書くと、その文を出しているあいだだけ、挿絵を出す。イベントのページと同じ長さの決まりがある。
- 描写と場面で使う条件：`period`（`is: ["朝", "夕"]`）、`areaNoise`（今いる場所の気配が `min` 以上）、`arrived`（`ids` の場面のどれかを、このランで読んだか）。

## 画面での呼び名と、手帳の文

画面には「依頼」「クエスト」「サブ」と書かない。全体は「脱出計画」、1本ごとは「活路」、サブは「寄り道」（GDD C72）。

- クエストの `note`：手帳の文。まだ見つけていないあいだ、題名の代わりに出す。2〜3文で、場所と、おかしなことを1つ書く。**部品の名前は書かない**（最初の段階の `label` にも書かない。`validate:data` が見つける）。

## 謎を解く依頼（アドベンチャー形式）

大きな依頼5本（`q_garage`・`q_hospital`・`q_school`・`q_father`・`q_river`）で使う。1周に2本出て、残りの部品は `mystery` のない小さな依頼になる。クエストに `mystery` を書くと、周回ごとに真相が1つ選ばれる（シードから決まる）。

- `truths`：真相。`itemId`＝届けるもの、`stageId`＝それが手に入る寄り道の段階、`answer`＝向き合う場面で正しい選択肢のid。
- `clues`：手がかり。`texts` に**すべての真相の文**を書く（1つだけ変えて、つじつまが合わなくなるのを防ぐ）。`spot`＝調べる場面の場所、`keyFor`＝決め手になる真相。
- `offerSpots`・`alwaysSpots`・`searchLimit`：出す場所の数、必ず出す場所、調べられる回数。`keyDespair`：はじめて決め手を見つけたときの絶望値。
- 段階の `side`：その段階のあいだ、いっしょに選べる寄り道。寄り道の段階には、選べる条件（`if`）を書く。
- 効果 `clue`：手がかりをメモに残す。条件：`truth`・`clue`・`spot`・`searchLeft`・`character`、`hasItem` の `value: false`。
- `next` に `{ "cases": [{ "if": [条件], "next": "場面" }], "else": "場面" }` と書くと、条件で次の場面が変わる。
- 選択肢は5個まで。サブクエストは、なくてもよい。

## 遭遇の前置き「影」

`events/shades.json`。探索中と移動中の遭遇の代わりに出るイベント（`kind: "shade"`）。`area` に書いた場所だけで、1ランに1度ずつ出る。1つも残っていなければ、ふつうの遭遇になる。

- `hiddenStateRoll`：影の正体と割合。影が出た時に決まり、選択では変わらない。
- `illust`：`shade_○○`。イベントのあいだ、ずっと `assets/scenes/scene_ev_shade_○○.png` を出す。絵がなければ、仮の黒い影（`src/ui/art/shade.ts`。新しい影には形を足す）。
- 読む用の文書 `docs/encounter-（場所）.md` は、`python3 scripts/encounter-doc.py` で作り直す（住宅街だけは手で直す）。絵の頼み方も、このスクリプトに書く。
- 入口の場面の `pages` は1枚で、正体がだれでも同じ文。`text` は手がかりで、`{ "byHidden": "who", "map": { "echo": "…", "person": "…" } }` と正体ごとに書く。
- 選択の結果（`success`・`failure`）は、`{ "byHidden": { "key": "who", "map": { "echo": {結果}, "person": {結果} } } }` と書くと、正体ごとに変わる。すべての正体を書く（`validate:data` が確かめる）。
- 襲ってこない人を殴ってしまった結果（精神力−2・絶望値+2）には、`struck: true` を書く。リザルトの「手にかけた人間」に数える（付け忘れは `validate:data` が見つける）。
- 効果 `combat` に足せるもの：`edge`（その戦闘だけの効果。`heard` 声を聞いた・`braced` 身構えた・`sprained` 足をくじいた・`loud` 響いた音・`struck` 先に殴った）、`open`（いつもの代わりの登場文。始まり方ごとに26字×3行まで、`{who}`・`{me}`。不意打ちには、防いだ時の `normal` も書く）、`voice`（最初のターンの敵の台詞）。影の戦闘には `open` が必ず要る。

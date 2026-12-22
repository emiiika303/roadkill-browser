# 操作キャラの見た目メモ（AIで絵を作るための資料）

操作キャラ5人の、決まっていることと見た目の案。顔の絵（48×48）を作るときに使う。

- 「決まっていること」はゲームのデータとGDDにあるもの。
- 「見た目の案」はまだ決まっていない。直したいところは直してから使う。決まったら `docs/decisions.md` に記録する。
- 今のドット絵の顔に描いてある特徴（髪型・メガネ・マスク）は、案に入れてある。

## 共通の注意

- **舞台**：灰見市。山に囲まれた盆地の地方都市（人口約8万）。3日前から雨が止まない。**1989年の日本**、秋〜冬ごろの服装。携帯電話や小さなカメラなど、新しい機械は描かない。
- **状況**：昨日、街で人々が急に「エコーズ」になった。5人とも着の身着のまま逃げてきたので、**服は少し汚れ、雨に濡れている**。
- **表示**：ゲームの中では**紙とインクの白黒**（網点）に変換して出す。**はっきりした赤だけ**が差し色で残る。
  - 服や小物に**赤を使わない**（使うと、そこだけ赤く残る）。
  - 明るいところと暗いところの差を、はっきりつける。
- **48×48に縮める**ので、細かい模様は消える。**髪型・メガネ・服の形**のような大きな特徴で見分けられるようにする。
- 胸から上、正面か少し斜め、無地の背景（あとで透明にする）。
- AIへの指示に、実在の人物・俳優・他の作品の名前は入れない。

## 早瀬 葵（はやせ あおい）

**決まっていること**
- 28歳。女性。山岳ガイド。
- 性格：落ち着いて状況を読むが、人に頼るのが苦手。
- 能力：筋力・敏捷・感覚・意志が高い（7）、魅力が低い（3）。
- 特性：「山で鍛えた体」（戦闘のAP+1）／「サバイバーの勘」（気配が数値で見える、不意打ちを受けない）。
- 持ち物：頑丈な工具（柄の長いバール）、懐中電灯。
- 台詞の例：「今は戦わなくていい。別の道を探そう」
- 今の顔の絵：短い黒髪、無表情。

**見た目の案**
- 短い黒髪（耳が出るくらい）。日焼けした肌、まっすぐな眉、静かで鋭い目。口は結んでいる。
- オリーブ色の丈夫な上着（登山用）に、黒いTシャツ。
- 胸のストラップに、小さな無線機。肩にバックパックのベルト。
- 姿勢がよく、隙のない感じ。笑っていない。

## 高梨 美穂（たかなし みほ）

**決まっていること**
- 39歳。元スーパー店員。商店街の裏道と、そこで働いていた人たちの顔をよく知っている。
- 母親（特性「母の強さ」：仲間がいると精神力が減りにくく、仲間の恐怖も上がりにくい）。
- 能力：感覚・魅力が高い（7）、筋力が低い（3）。
- 持ち物：スコップ、食料。
- 台詞の例：「ここ……前に働いてたお店。裏口の場所なら分かる」
- 今の顔の絵：髪を頭の上でお団子にまとめている。

**見た目の案**
- 黒髪を頭の上でお団子にまとめ、後れ毛が少し落ちている。
- やさしい目元だが、疲れて目の下に影がある。不安を隠して、口元だけ少し笑おうとしている。
- ベージュのカーディガンに、首にタオル。肩に大きめのエコバッグ。
- 生活感のある、近所にいそうな人。

## 久我 拓也（くが たくや）

**決まっていること**
- 34歳。自動車整備士。口数は少ないが、壊れた物を前にすると手が勝手に動く。
- 能力：知力がとても高い（9）、筋力が高い（7）、敏捷・魅力が低い（3）。
- 特性：「整備の勘」（車の修理が早い）／「機械いじり」（工作が早い、車の改造を多く付けられる）。
- 持ち物：レンチ、工具箱。
- 今の顔の絵：黒縁の四角いメガネ、無精ひげ、作業着。

**見た目の案**
- 黒縁の四角いメガネ。短めでぼさぼさの黒髪。あごに無精ひげ。
- 紺色のつなぎ（作業着）。袖と頬に油汚れ。胸ポケットからペンとドライバーがのぞく。
- 口を一文字に結んだ無口な表情。目はメガネの奥で何かを観察している。

## 白石 七海（しらいし ななみ）

**決まっていること**
- 26歳。灰見総合病院の看護婦。夜勤明けに街が壊れた。
- 性格：怖がりだが、手当ての手つきだけは迷わない。
- 能力：知力・意志・魅力が高い（7）、筋力が低い（3）。
- 特性：「処置の手順」（治療の効果+50%）／「夜勤明け」（夜の不利がない）。
- 持ち物：医療キット、包帯、懐中電灯。
- 今の顔の絵：マスク、片側に流した髪、看護婦の服の襟。

**見た目の案**
- 黒髪を後ろで1つにまとめ、前髪が片側に流れている。
- 白い不織布マスクをあごまで下げている（口元が見える）。
- 夜勤明けで、目の下にくま。おびえた目だが、まっすぐこちらを見ている。
- 白い看護服（ワンピース型、襟つき）の上に、紺色のカーディガンをはおっている。胸に無地の名札。（今の絵は紺のスクラブと灰色のパーカー、首からIDカード。1989年に合わせるなら、描き直すときにこの服にする）

## 三枝 透子（さえぐさ とうこ）

**決まっていること**
- 41歳。地方紙『灰見日報』の記者。女性。
- 二週間前に「集団異常行動」の小さな記事を書いたが、続報はデスクに止められた。
- 解放キャラ（周回で遊べるようになる）。真相の断片を集めるのが得意。
- 能力：知力・感覚・魅力が高い（7）、筋力が低い（3）。
- 特性：「取材メモ」（真相の断片のイベントが出やすい）／「聞き込み」（仲間の信頼が上がりやすい）。
- 持ち物：懐中電灯、鉄パイプ。
- 今の顔の絵：あごの長さのボブ、細いフレームのメガネ、ジャケット。

**見た目の案**
- あごの長さの黒髪のボブ。細いフレームのメガネ。
- くたびれたグレーのトレンチコートに、白いシャツ。首から記者証（無地のカード）。
- 疑い深く、相手を見すかすような鋭い目。口元は固い。
- 手帳とペンを持っている（顔の絵では、胸ポケットにペンがある程度でよい）。

## AIへの指示の例（英語）

画像を作るAIは英語の指示のほうが通じやすい。共通の部分のあとに、人物ごとの部分をつなげて使う。

**共通の部分**

```
pixel art portrait, retro 8-bit Japanese adventure game style, bust shot, facing the viewer, plain light background, high contrast, black and white with grey shades only, no red, simple shapes, rainy night survival horror mood, Japan in 1989, clothes slightly wet and dirty
```

**人物ごとの部分**

- 葵：`a 28-year-old Japanese woman, mountain guide, short black hair, tanned skin, calm sharp eyes, olive mountain jacket over a black t-shirt, small walkie-talkie on a chest strap, backpack straps, serious expression`
- 美穂：`a 39-year-old Japanese woman, black hair tied in a bun on top of her head with loose strands, kind but tired eyes, beige cardigan, towel around her neck, large tote bag on her shoulder, forcing a small smile`
- 拓也：`a 34-year-old Japanese man, black square-framed glasses, short messy black hair, stubble, navy mechanic coveralls with oil stains, pen and screwdriver in chest pocket, quiet tight-lipped expression`
- 七海：`a 26-year-old Japanese woman, nurse, black hair tied back with side-swept bangs, white surgical mask pulled down to her chin, dark circles under her eyes, white 1980s nurse uniform dress with collar under a navy cardigan, blank name tag on the chest, frightened but steady eyes`
- 透子：`a 41-year-old Japanese woman, journalist, chin-length black bob, thin-framed glasses, worn grey trench coat over a white shirt, blank press badge on a lanyard, skeptical sharp eyes, firm mouth`

**入れないほうがよい言葉の例**（使えるAIなら「除外」の欄に入れる）

```
red, blood, text, logo, watermark, blurry, realistic photo, anime idol style
```

## 作ったあと

- AIの絵は48×48ちょうどにならなくてよい。**正方形で、顔が真ん中**なら、こちらで縮めて白黒に変換する。
- 変換したときの見え方をこちらで確かめて、見本の画像をお返しする。

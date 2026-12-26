# 素材台帳

本作で使う素材の出典と権利状態を記録する（GDD 4.2）。第三者のゲーム素材は使わない。

| 素材 | 用途 | 出典 | ライセンス | 備考 |
|---|---|---|---|---|
| M+ BITMAP FONTS 12ドット（`fonts/mplus-12.woff2`） | 画面の文字 | 森下浩司（Ubuntu の xfonts-mplus から取得） | M+ のライセンス（改変の有無・商用を問わず、自由に利用・複製・再配布できる。無保証） | `scripts/mplus-to-woff2.py` で形式を変換。ドットの形は変えていない。▶ ☐ ☑ ✓ © の5つは本作で描き足した |
| DotGothic16 | 日本語・英字フォント | Fontworks（@fontsource/dotgothic16 経由） | SIL Open Font License 1.1 | npmパッケージから同梱 |
| タイトル背景 | タイトル画面のドット絵 | 本作オリジナル（`src/ui/titleScene.ts` でコード描画） | 本作 | |
| 効果音（前の音源） | カーソル・決定・文字送り・噛まれた・火炎瓶・叫び声・増援・レベルアップ・仲間・部品・脱出 | 本作オリジナル（`src/ui/sfx.ts` で生成） | 本作 | P4後半⑥で9つ追加。版0.4.2で新しい8bit音源に置きかえ、2026-12-22にファイルを消した |
| ファビコン | ブラウザのタブ | 本作オリジナル（`index.html` 内のSVG） | 本作 | |
| 場面のドット絵（拠点・住宅街・商店街・老人の家・居間・ガレージ・写真館） | 探索・イベント・戦闘の背景 | 本作オリジナル（`src/ui/art/scenes.ts` でコード描画） | 本作 | P1で追加 |
| エコーズのドット絵（帰宅者・店員・配達員・老人） | 戦闘の敵 | 本作オリジナル（`src/ui/art/sprites.ts` の文字マップ） | 本作 | P1で追加 |
| コマンドのアイコン（30個、16×16） | 拠点・エリア・選択肢・レベルアップのタイル、地図の「拠点へ帰る」、下のメニュー | 本作オリジナル（`src/ui/art/cmdIcons.ts` の文字の地図） | 本作 | GDD C84〜C86で追加 |
| 顔の絵（早瀬 葵・高梨 美穂） | 上の欄 | 本作オリジナル（`src/ui/art/ink.ts` の文字マップ） | 本作 | P1手直しで追加 |
| 場面のドット絵（病院・病棟・電源室・配送センター・横転したバス・幹線道路・ガソリンスタンド・郊外道路・北橋） | 探索・イベント・脱出の背景 | 本作オリジナル（`src/ui/art/scenes.ts` でコード描画） | 本作 | P2で追加 |
| エコーズのドット絵（通勤者・看護師・運転手・群れ・院長・所長） | 戦闘の敵 | 本作オリジナル（`src/ui/art/sprites.ts` の文字マップ） | 本作 | P2で追加 |
| 顔の絵（拓也・七海） | 上の欄・キャラ選択 | 本作オリジナル（`src/ui/art/ink.ts` の文字マップ） | 本作 | P2で追加 |
| 顔の絵（三枝 透子） | 上の欄・キャラ選択 | 本作オリジナル（`src/ui/art/ink.ts` の文字マップ） | 本作 | P3で追加 |
| 顔の絵14枚（主人公5人・仲間8人・八木 ふさえ）`assets/faces/` | 上の欄・人物・キャラ選択・八木質店 | ディレクター提供（2026-12-22に2回差し替え。今の絵は face-1bit-dither.zip。元のファイル名 char_01_hayase_aoi_face_96x96.png など） | 本作 | AI生成（ディレクターが作成） |
| 胸から上の絵14枚（同じ14人）`assets/busts/` | キャラ選択・仲間と話す画面・八木質店 | ディレクター提供（2026-12-22。元のファイル名 char_01_hayase_aoi_bust_256x288.png など） | 本作 | AI生成（ディレクターが作成） |
| 敵の絵（感染者17種・人間4種）`assets/enemies/enemy_*.png` | 戦闘の敵（全種） | ディレクター提供（2026-12-21。老人 enemy_oldman.png は2026-12-22、叫び手 enemy_screamer.png は2026-12-24に差し替え） | 本作 | AI生成（ディレクターが作成）。256×384、1bitの白黒 |
| 倒れた敵の絵 21枚 `assets/enemies/enemy_down_*.png` | 戦闘の結果の画面 | ディレクター提供（2026-12-22。叫び手 enemy_down_screamer.png は2026-12-24に差し替え） | 本作 | AI生成（ディレクターが作成）。512×288、白黒と赤 |
| 場面の絵66枚（昼33・夜33）・重ね絵2枚 `assets/scenes/` | プロローグ・探索・イベント・拠点・店・脱出の背景、崩壊の重ね絵 | ディレクター提供（2026-12-22） | 本作 | AI生成（ディレクターが作成）。512×288、1bitの白黒（重ね絵は透明つき、炎は赤）。雑居ビルの夜は、ディレクターの昼と夜の絵から組み立てた。駅のコンコース・駅前・北橋・郊外道路の夜は、端の枠線などを消した |
| 拠点のコマンドの絵10枚 `assets/scenes/scene_act_*.png` | 休む・料理・入浴・ニュース3種・作業台・物置・バリケード・車の修理の画面 | ディレクター提供（2026-12-22） | 本作 | AI生成（ディレクターが作成）。512×288、1bitの白黒 |
| 物語の挿絵18枚 `assets/scenes/scene_ev_garage_*.png`、持ち物「退院祝いの写真」 `assets/items/item_k_couple_photo.png` | 依頼「閉ざされたガレージ」 | ディレクター提供（2026-12-23）。持ち物の絵は、挿絵 photo から切り出して作った。closet の赤い目に瞳と白目を描き足した | 本作 | AI生成（ディレクターが作成）。512×288、白黒と赤 |
| 物語の挿絵16枚 `assets/scenes/scene_ev_hosp_*.png`、持ち物「さとみちゃんの薬」「革の帯の鍵」 `assets/items/item_k_dose.png`・`item_k_strap_key.png` | 依頼「23時の院内放送」 | ディレクター提供（2026-12-23） | 本作 | AI生成（ディレクターが作成）。wait（薬局）の奥さんに髪を描き足した。挿絵は512×288、白黒と赤。持ち物は64×64、透明つきの白黒 |
| 物語の挿絵13枚 `assets/scenes/scene_ev_school_*.png`、持ち物「リクエストの葉書」「交換日記」「リボンのかかったレコード」 `assets/items/item_k_request.png`・`item_k_exchange.png`・`item_k_gift.png` | 依頼「屋上からのSOS」 | ディレクター提供（2026-12-23） | 本作 | AI生成（ディレクターが作成）。yard_near（近づいた生徒たち）の目を赤く塗った。挿絵は512×288、白黒と赤。持ち物は64×64、透明つきの白黒 |
| 物語の挿絵11枚 `assets/scenes/scene_ev_father_*.png`、持ち物「黄色い帽子」「子どもの熱さまし」 `assets/items/item_k_cap.png`・`item_k_fever.png` | 依頼「帰らない父親」 | ディレクター提供（2026-12-23） | 本作 | AI生成（ディレクターが作成）。closet（押し入れの目）の目を赤く塗った。挿絵は512×288、白黒と赤。持ち物は64×64、透明つきの白黒 |
| 物語の挿絵19枚 `assets/scenes/scene_ev_pro_*.png` | 導入の話 | ディレクター提供（2026-12-24） | 本作 | AI生成（ディレクターが作成）。512×288、白黒と赤 |
| 場所の挿絵57枚 `assets/scenes/scene_ev_（shop・res・hospout・sta・schout・hwy・ind・rivout）_*.png` | 着いた時の場面 | ディレクター提供（2026-12-24） | 本作 | AI生成（ディレクターが作成）。512×288、白黒と赤。駅前の2枚（`sta_back`・`sta_side`）は、台の上の銅像を2体から1体に直した |
| 結末の絵14枚 `assets/scenes/scene_ev_ed_*.png` | リザルト画面 | ディレクター提供（2026-12-24） | 本作 | AI生成（ディレクターが作成）。512×288、白黒と赤。`dawn`・`rain` は端に残った1ドットの白い線を消した |
| 影の絵27枚 `assets/scenes/scene_ev_shade_*.png` | 全8か所の遭遇の前置き「影」 | ディレクター提供（2026-12-24） | 本作 | AI生成（ディレクターが作成）。512×288、1bitの白黒 |
| 発生の挿絵10枚 `assets/scenes/scene_ev_call_*.png` | 活路が見つかる時の場面 | ディレクター提供（2026-12-24） | 本作 | AI生成（ディレクターが作成）。512×288、1bitの白黒 |
| 小さな依頼の挿絵30枚 `assets/scenes/scene_ev_{factory,station,delivery,bus,gas}_*.png` | 小さな依頼5本とサブクエスト | ディレクター提供（2026-12-25） | 本作 | AI生成（ディレクターが作成）。512×288、白黒と赤。赤の色をほかの挿絵とそろえ、7枚は文章に合わせて一部をかき直した（ディレクター承認） |
| 場面7枚 `assets/scenes/scene_{recordshop,firehouse,checkpoint,factory,partsroom,tireshop,yukiehouse}.png`、挿絵5枚 `scene_ev_school_{room,swing,sheet,chindon}.png`・`scene_ev_levelup.png` | 組Aの新しい場面、レベルアップの演出 | ディレクター提供（2026-12-25） | 本作 | AI生成（ディレクターが作成）。512×288、白黒（ちんどん屋の列の目だけ赤）。前の `scene_factory` は `scene_workshop` に名前を変えて残した |
| 敵の絵8枚 `assets/enemies/enemy_{mother,manager,father,busdriver,swarm_gas,swarm_platform,levee,foreman}.png`、倒れた絵7枚（`foreman` のほか） `enemy_down_*.png` | 戦闘、戦闘の結果の画面 | ディレクター提供（2026-12-25） | 本作 | AI生成（ディレクターが作成）。256×384と512×288、白黒と赤 |
| 物語の挿絵12枚 `assets/scenes/scene_ev_river_*.png`、持ち物「半鐘の木槌」「水門のハンドル」「『とめ』の手ぬぐい」 `assets/items/item_k_mallet.png`・`item_k_gate_handle.png`・`item_k_tenugui.png` | 依頼「川沿いの農機具小屋」 | ディレクター提供（2026-12-23） | 本作 | AI生成（ディレクターが作成）。挿絵は512×288、白黒と赤。持ち物は64×64、透明つきの白黒 |
| 持ち物「風呂敷包み」 `assets/items/item_k_bundle.png` | 装備画面 | ディレクター提供（2026-12-23） | 本作 | AI生成（ディレクターが作成）。64×64、透明つきの白黒 |
| 料理の絵4枚 `assets/items/item_c_onigiri.png`・`item_c_tea.png`・`item_c_zosui.png`・`item_c_bento.png` | 装備画面・料理 | ディレクター提供（2026-12-25） | 本作 | AI生成（ディレクターが作成）。64×64、透明つき |
| 料理の絵2枚 `assets/items/item_c_miso.png`・`item_c_curry.png` | 装備画面・料理 | ディレクター提供（2026-12-26） | 本作 | AI生成（ディレクターが作成）。64×64、透明つき |
| アイテムの絵6枚 `assets/items/item_w_home_knife.png`・`item_x_grip.png`・`item_x_shoes.png`・`item_x_dictionary.png`・`item_x_prayer.png`・`item_x_armband.png` | 装備画面・八木質店 | ディレクター提供（2026-12-26） | 本作 | AI生成（ディレクターが作成）。64×64、透明つきの白黒 |
| 調べる場面の挿絵25枚 `assets/scenes/scene_ev_search_○○.png`、書き直した場面の挿絵3枚 `scene_ev_bus_{straps,collar}.png`・`scene_ev_school_far.png` | 物語 | ディレクター提供（2026-12-26） | 本作 | AI生成（ディレクターが作成）。`search_school_script` の赤えんぴつだけ黒に直した |
| 活路の途中の戦いの挿絵10枚 `assets/scenes/scene_ev_{bus_queue,bus_drawing,delivery_cart,school_shoes,father_back,garage_neighbor,hosp_lift,hosp_flowers,river_angler,river_creel}.png` | 物語 | ディレクター提供（2026-12-26） | 本作 | AI生成（ディレクターが作成）。`hosp_lift` はボタン盤を描き直し、`bus_drawing` は子どもの字（IPAゴシックを崩したもの）、`hosp_flowers` はカードの字を足した |
| 拠点の襲撃の挿絵22枚と、数字を足した1枚 `assets/scenes/scene_ev_raid_*.png` | 物語 | ディレクター提供（2026-12-26） | 本作 | AI生成（ディレクターが作成）。字・赤い目・窓・地図の線など7枚に、こちらで手を入れた（`docs/raid-illustrations.md`） |
| 寄り道「帰らない見張り」の挿絵5枚 `assets/scenes/scene_ev_gas_{shota,spill,bottles,smile,sleeve}.png`、場面 `scene_convenience.png`、差し替え `assets/enemies/enemy_swarm_gas.png`・`enemy_down_foreman.png` | 物語・戦闘 | ディレクター提供（2026-12-25） | 本作 | AI生成（ディレクターが作成） |
| アイテムの絵51枚・素材の絵10枚 `assets/items/` | 装備画面 | ディレクター提供（2026-12-22） | 本作 | AI生成（ディレクターが作成）。64×64、透明つきの白黒＋赤 |
| アイテムの仮の絵（種類ごと12種と素材） | 装備画面 | 本作オリジナル（`src/ui/art/icons.ts` の文字マップ） | 本作 | 装備画面の改修で追加。`assets/items/` の絵が届いたものから差し替わる |
| BGM 9曲（前の音源） | タイトル・拠点・探索・戦闘・主・最後の危機・脱出・ゲームオーバー | 本作オリジナル（`src/ui/audio/songs.ts` の楽譜を `src/ui/audio/synth.ts` でコード生成） | 本作 | P4後半⑥で追加。版0.4.2で新しい8bit音源に置きかえ、2026-12-22にファイルを消した |
| 環境音（雨音・ラジオのノイズ） | 長雨の回の雨、拠点のニュース | 本作オリジナル（`src/ui/audio/noise.ts` で固定シードの乱数から生成） | 本作 | P4後半⑥で追加 |
| 新しい8bit音源（BGM 12曲＋前の案8曲・効果音33種＋このゲームだけの7種・聴き比べ用の前の効果音50種・DPCMの録音24） | ゲームの曲と効果音（版0.4.2、2026-12-21）、サウンドテスト（`soundtest.html`） | 本作オリジナル（`src/sound/data/` の楽譜を `src/sound/` の2A03風の音源（ゲームのBGMは、`src/sound/gb/` のゲームボーイ風の音源で鳴らす）でコード生成。DPCMの録音も `src/sound/dpcm.ts` で生成） | 本作 | 2026-12-21 試作。脱出の曲・戦闘曲・主との戦いの曲はディレクターの参考音源（3つ）を解析して作りの手がかりにしたが、参考音源の音・音の並びは使っていない（リポジトリにも入れていない） |
| タイトル画面の絵（狂人街 ROADKILL、トンネルと渋滞、灰見市の標識）`assets/title/title.png` | タイトル画面の背景（題字も絵に入っている） | ディレクター提供（2026-12-21、256×144の白黒） | 本作 | AI生成（ディレクターが作成） |

# 絵の一覧（⑥ 絵と音）

ディレクターが用意する絵の、数・種類・サイズ。ゲームの中では、緑の4段階に変換して表示する（GDD 4.2、C62）。用意する絵は、今までどおり白黒（＋赤）でよい。

## 共通のきまり

- 形式は **PNG**。
- 大きさは下の表の**ちょうどの大きさ**で描く。**ちょうど2倍・4倍**（例：場面なら 512×288、1024×576）で描いてもよい。こちらで縮める。
- **AIで作った絵**は、大きさがちょうどでなくてよい。**縦横の比**（場面は16:9、顔は正方形、敵は2:3）が合っていれば、こちらで縮めて変換する。人物の特徴は `docs/characters-visual.md` を見る。
- 色は自由でよい。ゲームが紙とインクの網点に変えて表示する。
  - 明るいところは紙、暗いところはインク、中間は網点になる。**明暗の差をはっきり**つけると、変換してもよく見える。
  - **はっきりした赤が赤のまま残るのは、場面の絵と、倒れた敵の絵だけ**。血や炎にだけ使う。顔・敵・アイテムの赤は、濃い緑に置き換わる。
- 敵と顔は、**背景を透明**にする。場面は背景まで描く。
- ぼかしや、ふちのなめらか処理（アンチエイリアス）はないほうがきれいに出る。
- ファイル名は下の表の「ファイル名」にする。
- 他の作品（恐怖の世界、アイアムアヒーローなど）の絵・キャラ・ロゴは使わない。自作・AI生成・使ってよい素材は使える。出典は `assets/LICENSES.md` に記録する（こちらで書くので、出どころを教えてください）。

## 1. 場面（背景） 512×288 — 66枚（昼33・夜33。組み込み済み、2026-12-22）

- 白黒の線画（512×288）を `assets/scenes/` に置いた。網点に変えず、線のまま紙とインクの色で出す。組み立ては `src/ui/art/sceneArt.ts`。
- 差し替えるときも **512×288** で、同じファイル名にする。

- 1つの場面につき**昼の絵を1枚**用意する。夕方・夜の暗さと、屋外の雨はゲームが重ねる。
- **夜の絵** `scene_○○_night.png` は、場面33枚すべてにある（2026-12-22）。夜はそちらを使う。停電の夜は、白く塗られた明かりを描くときに消す（病院・電源室・駅ビルの窓は残す）。長雨の回は月を隠す。月・残す明かり・電灯の範囲は `src/ui/art/sceneArt.ts` に位置で書いてあるので、絵を描き直したら合わせて直す。
- 雑居ビルの夜の絵は、届いた絵がほとんど真っ黒だったので、昼の絵の線から作ったもの。描き直しが届いたら差し替える。

| ファイル名 | 場面 | 屋内 | 主に使うところ |
|---|---|---|---|
| scene_city_panorama.png | 灰見市の全景（山に囲まれた盆地） | | プロローグ・記録の画面 |
| scene_safehouse_01.png | セーフハウス1（居間。テレビ・ラジオ・ソファ・ベッド・壁の地図） | ○ | 拠点 |
| scene_safehouse_02.png | セーフハウス2（作業台・台所・シャワー室・物置） | ○ | 拠点の奥の部屋 |
| scene_safehouse_03.png | セーフハウス3（ガレージ。修理中の車と工具） | ○ | 拠点のガレージ |
| scene_residential.png | 住宅街（北町） | | 住宅街・警察署周辺・避難所・脱出地点 |
| scene_oldhouse.png | 車好きの老人の古い家 | | 依頼「閉ざされたガレージ」 |
| scene_livingroom.png | 民家の居間 | ○ | 依頼「閉ざされたガレージ」「帰らない父親」 |
| scene_garage.png | 民家のガレージ | ○ | 依頼「閉ざされたガレージ」「帰らない父親」 |
| scene_photoshop.png | 写真館の店内 | ○ | 依頼「閉ざされたガレージ」 |
| scene_shopping.png | 商店街（駅前通り） | ○ | 商店街 |
| scene_hospital.png | 総合病院の外観（昼） | | 病院地区（朝・昼・夕） |
| scene_hospital_night.png | 夜の総合病院の外観。非常灯だけがともる | | 病院地区（夜） |
| scene_ward.png | 病棟の廊下。奥まで続く床と壁際のベッド | ○ | 病院のイベント |
| scene_powerroom.png | 地下の電源室。発電機と配管 | ○ | 依頼「23時の院内放送」 |
| scene_depot.png | 配送センター。高い棚と段ボール | ○ | 依頼「配達未完了」 |
| scene_bus.png | 横倒しのバス | | 依頼「動かないバス」 |
| scene_highway.png | 幹線道路。止まった車の列と案内標識 | | 幹線道路 |
| scene_gasstation.png | ガソリンスタンド。屋根、給油機、洗車機 | | 依頼「最後の給油」 |
| scene_escape_road.png | 郊外道路。盆地を出る峠道、車列の先に空が白む | | 脱出 |
| scene_escape_bridge.png | 北橋。川を渡る長い橋 | | 脱出 |
| scene_station.png | 駅前ロータリー。駅ビル、止まったバスとタクシー | | 駅前 |
| scene_concourse.png | 駅のコンコースと改札 | ○ | 駅のイベント |
| scene_platform.png | 駅のホーム。屋根の柱、線路 | | 依頼「駅前の最後の明かり」 |
| scene_school.png | 中学校。校舎、屋上、校庭の朝礼台 | | 学校地区 |
| scene_corridor.png | 校舎の廊下。教室の引き戸、掲示物、天井のスピーカー | ○ | 学校のイベント |
| scene_gym.png | 体育館。床のライン、ステージ、積まれたマット | ○ | 依頼「屋上からのSOS」 |
| scene_industrial.png | 工業地帯。倉庫、煙突、クレーン、フォークリフト | | 工業地帯 |
| scene_factory.png | 整備工場の中。リフト、作業台、壁の工程表 | ○ | 工業地帯のイベント |
| scene_river.png | 河川。堤防の道、濁った川、雨にかすむ北橋 | | 河川・郊外 |
| scene_farm.png | 農機具小屋。トタンの小屋、トラクター、燃料のドラム缶 | | 依頼「川沿いの農機具小屋」 |
| **scene_pawnshop.png** | **新規**：八木質店の店内。裸電球、帳場、半分下りたシャッター | ○ | 八木質店 |
| **scene_koban.png** | **新規**：交番 | | 加藤の加入イベント |
| **scene_library.png** | **新規**：図書館の分館 | ○ | 律の加入イベント |
| **scene_building.png** | **新規**：雑居ビルの階段 | ○ | 大塚の加入イベント |

「屋内」の場面には雨が降らず、戦闘で火炎瓶が使えない。

### 拠点のコマンドの専用の画面 512×288 — 10枚（組み込み済み、2026-12-22）

コマンドを選ぶと、この絵と文章だけの画面になる。`assets/scenes/` に置く。同じファイル名で置けば差し替わる。場面と同じ**白黒**で、**文字は入れない**。赤は危険だけに使う。

| ファイル名 | 内容 |
|---|---|
| scene_act_rest.png | 休む：ベッドのアップ。乱れた毛布と枕、枕元の時計 |
| scene_act_cook.png | 料理：コンロのアップ。湯気の立つ鍋と開けた缶詰（火は白黒で） |
| scene_act_bath.png | 入浴：湯気の立つ浴槽のアップ |
| scene_act_news_tv.png | ニュース：テレビのアップ。画面に灰見市の地図（点滅のところだけ赤でよい） |
| scene_act_news_radio.png | ニュース（停電中）：消えたテレビの前に手回しラジオ |
| scene_act_news_static.png | ニュース（報道停止のあと）：テレビの画面が砂嵐 |
| scene_act_workbench.png | 作業台のアップ。工具と作りかけの物 |
| scene_act_storage.png | 物置の棚のアップ。箱や缶詰 |
| scene_act_barricade.png | バリケード：板を打ちつけた窓と、金づち・釘 |
| scene_act_repair.png | 車の修理・改造：開いたボンネットの中のアップ |

### 人物の胸から上の絵 256×288（背景は透明） — 14枚（組み込み済み、2026-12-22）

置き場所は `assets/busts/bust_○○.png`（○○は顔の絵と同じid）。同じファイル名で置けば差し替わる。顔の絵と、髪型・服をそろえる（特徴は `docs/characters-visual.md`・`docs/companions-visual.md`）。

- 操作キャラ5人（aoi・miho・takuya・nanami・toko）：キャラ選択
- 仲間8人（sayuri・gen・chizuru・otsuka・makoto・mio・kato・ritsu）：「仲間と話す」で部屋の絵に重ねる
- 八木 ふさえ（yagi）：八木質店の場面の絵に重ねる

### 崩壊の重ね絵 512×288 — 2枚（組み込み済み）

「大規模火災」のあいだ、屋外の場面の空に炎と煙を出す。ふさがれた道のある場所（住宅街・病院地区）には、手前に車止めを出す。


屋外の場面に重ねる、背景が透明の絵。なければゲームが簡単な描き方で代わりに出す。

| ファイル名 | 内容 |
|---|---|
| overlay_fire.png | 大規模火災：遠くの炎と煙（赤を使ってよい） |
| overlay_blockade.png | 道路の封鎖：手前の車止め・バリケード |

### 依頼の挿絵 512×288 — 18枚（組み込み済み、2026-12-23）

物語の要所で、ページに合わせて出す絵。まず「閉ざされたガレージ」の18枚。場面・絵の内容・AIへの頼み方は `docs/garage-illustrations.md`。

### 大きな依頼の挿絵 512×288 — 52枚（全部組み込み済み、2026-12-23）

場面・絵の内容・AIへの頼み方は、それぞれの一覧に書いた。

| 依頼 | 枚数 | 一覧 |
|---|---|---|
| 23時の院内放送 | 16（組み込み済み） | `docs/quest-hospital-illustrations.md` |
| 屋上からのSOS | 13（組み込み済み） | `docs/quest-school-illustrations.md` |
| 帰らない父親 | 11（組み込み済み） | `docs/quest-father-illustrations.md` |
| 川沿いの農機具小屋 | 12（組み込み済み） | `docs/quest-river-illustrations.md` |

同じ4つの一覧に、持ち物の絵10枚（64×64）もある（全部組み込み済み）。

### 小さな依頼の挿絵 512×288 — 30枚（公開済み、2026-12-25）

修理工の約束・駅前の最後の明かり・配達未完了・動かないバス・最後の給油に、本編5枚とサブクエスト1枚ずつ。場面・絵の内容・AIへの頼み方は `docs/quest-small-illustrations.md`。

### 影の絵 512×288 — 6枚（**組み込み済み**、2026-12-24）

住宅街の遭遇の前に出す、正体の分からない人影。絵の内容・AIへの頼み方は `docs/encounter-residential.md` の「3.」。

`scene_ev_shade_lace.png`（靴ひも）・`scene_ev_shade_phone.png`（電話）・`scene_ev_shade_parcel.png`（荷物）・`scene_ev_shade_wall.png`（塀）・`scene_ev_shade_lap.png`（膝の上）・`scene_ev_shade_run.png`（走る）

### 影の絵（残り7か所） 512×288 — 21枚（**組み込み済み**、2026-12-24）

これで27枚全部がそろった。新しい影を足すときは、絵が届くまで仮の黒い影が出る。

| 場所 | ファイル名 | 頼み方 |
|---|---|---|
| 商店街 | `scene_ev_shade_stall.png`（店先）・`scene_ev_shade_shutter.png`（シャッター）・`scene_ev_shade_mannequin.png`（マネキン） | `docs/encounter-shopping.md` の「3.」 |
| 駅前 | `scene_ev_shade_queue.png`（列）・`scene_ev_shade_halt.png`（止まれ）・`scene_ev_shade_shout.png`（叫ぶ人） | `docs/encounter-station.md` の「3.」 |
| 病院地区 | `scene_ev_shade_pulse.png`（手首）・`scene_ev_shade_window.png`（窓）・`scene_ev_shade_cars.png`（駐車場） | `docs/encounter-hospital.md` の「3.」 |
| 学校地区 | `scene_ev_shade_tap.png`（水飲み場）・`scene_ev_shade_ball.png`（ボール）・`scene_ev_shade_pool.png`（プール） | `docs/encounter-school.md` の「3.」 |
| 幹線道路 | `scene_ev_shade_hood.png`（故障車）・`scene_ev_shade_line.png`（白い線）・`scene_ev_shade_bridge.png`（歩道橋） | `docs/encounter-highway.md` の「3.」 |
| 工業地帯 | `scene_ev_shade_scrap.png`（鉄くずの山）・`scene_ev_shade_meal.png`（食事）・`scene_ev_shade_gate.png`（門） | `docs/encounter-industrial.md` の「3.」 |
| 河川・郊外 | `scene_ev_shade_nap.png`（寝ている人）・`scene_ev_shade_rope.png`（綱）・`scene_ev_shade_sandbag.png`（土のう） | `docs/encounter-river.md` の「3.」 |

### 結末の絵 512×288 — 14枚（組み込み済み）

リザルト画面の上に出す絵。1024×576でもよい（縮めて使う）。内容・AIへの頼み方は `docs/result-screen-plan.md` の「2.」。差し替える時は、同じ名前で `assets/scenes/` に置く。

- 結末ごとの9枚：`scene_ev_ed_rain.png`・`scene_ev_ed_together.png`・`scene_ev_ed_dawn.png`・`scene_ev_ed_infected.png`・`scene_ev_ed_record.png`・`scene_ev_ed_city.png`・`scene_ev_ed_door.png`・`scene_ev_ed_road.png`・`scene_ev_ed_voices.png`
- 都市陥落の、5人それぞれの5枚：`scene_ev_ed_city_aoi.png`・`scene_ev_ed_city_miho.png`・`scene_ev_ed_city_takuya.png`・`scene_ev_ed_city_nanami.png`・`scene_ev_ed_city_toko.png`

### 活路が見つかる時の絵 512×288 — 10枚（組み込み済み）

探索して活路が見つかる「発生の場面」のあいだ、ずっと出す絵。AIへの頼み方は `docs/quest-trigger-plan.md` の「4.」。差し替える時は、同じ名前で `assets/scenes/` に置く。

- `scene_ev_call_garage.png`：そろえた洗車道具（閉ざされたガレージ）
- `scene_ev_call_father.png`：紙飛行機の道（帰らない父親）
- `scene_ev_call_delivery.png`：どの店にも一つずつ（配達未完了）
- `scene_ev_call_hospital.png`：並んだ車いす（23時の院内放送）
- `scene_ev_call_school.png`：学校へ戻る鞄（屋上からのSOS）
- `scene_ev_call_station.png`：落ちた切符（駅前の最後の明かり）
- `scene_ev_call_bus.png`：土手へ消えた跡（動かないバス）
- `scene_ev_call_gas.png`：消された看板（最後の給油）
- `scene_ev_call_factory.png`：札のついた石（修理工の約束）
- `scene_ev_call_river.png`：鍵のついた自転車（川沿いの農機具小屋）

### 新しい場面 7枚と挿絵 5枚 512×288（組み込み済み、2026-12-25）

絵の内容・AIへの頼み方は `docs/playtest-fixes-1.md` の「3.」。

| ファイル名 | 場面 | 屋内 |
|---|---|---|
| scene_recordshop.png | レコード店 | ○ |
| scene_firehouse.png | 消防団の詰所 | ○ |
| scene_checkpoint.png | 北橋のたもとの検問所 | |
| scene_factory.png | 整備工場（差し替え） | ○ |
| scene_partsroom.png | 工場の部品倉庫 | ○ |
| scene_tireshop.png | タイヤ店の作業場 | ○ |
| scene_yukiehouse.png | ゆきえの家 | |
| scene_convenience.png | コンビニ店内（帰らない見張り） | ○ |

- **夜の絵はまだない**（8か所とも）。昼の絵を暗くして使っている。`scene_○○_night.png` を置けば切りかわる（置いたら `tests/unit/assets.test.ts` の待ちの一覧から消す）。
- 前の整備工場の絵（車のある修理場。昼と夜）は `scene_workshop.png`・`scene_workshop_night.png` に名前を変えて、拓也の導入の「仕事場」だけで使う。
- 挿絵：`scene_ev_school_room.png`（姉と弟の部屋）・`scene_ev_school_swing.png`（公園のブランコ）・`scene_ev_school_sheet.png`（人の形のシーツ）・`scene_ev_school_chindon.png`（ちんどん屋の列）・`scene_ev_levelup.png`（レベルアップ）

## 2. 敵 256×384 — 28種 × 1枚（28枚）

**専用の絵7種を足し、工場長を差し替えた（組み込み済み、2026-12-25）**。倒れた絵も7枚ある。これで敵の絵は28種。頼み方は `docs/playtest-fixes-1.md` の「3.4」「3.5」。

| ○○ | この絵を使う敵 |
|---|---|
| mother | 母親 |
| manager | 所長 |
| father | 少年の父親 |
| busdriver | 最終便の運転手 |
| swarm_gas | 給油待ちの群れ、スタンドを囲む群れ |
| swarm_platform | 終電を待つ人々 |
| levee | 堤防の列、半分になった列 |

倒れた工場長 `enemy_down_foreman.png` も、今の立ち絵に合わせて描き直した絵に差し替え済み（2026-12-25）。

- 大きさは **256×384**（2:3）。戦闘では、敵の欄に半分の128×192で出す（スマホの2倍の画面では元の画素どおり）。
- 1種につき**1枚**（2026-12-21に「立つ」「襲いかかる」の2コマをやめた）。白黒（＋赤）。背景は黒でも白でもよい。
- 用意済み：全21種（2026-12-21）
- 同じ絵を、名前の違う敵が使い回す（右の列）。
- ファイル名は `enemy_○○.png`。

| ○○ | 絵の内容 | この絵を使う敵 |
|---|---|---|
| homecomer | 帰宅者（スーツや普段着の大人） | 帰宅者、呼ぶ者（源さん・大塚） |
| commuter | 通勤者 | 通勤者、呼ぶ者（律） |
| clerk | 店員（エプロン） | 店員、呼ぶ者（千鶴） |
| courier | 配達員（帽子） | 配達員、呼ぶ者（誠） |
| nurse | 看護婦 | 看護婦、呼ぶ者（小百合） |
| driver | 運転手（制帽） | 運転手 |
| oldman | 老人 | 老人 |
| director | 院長（白衣） | 院長 |
| giant | 巨体 | 巨体 |
| foreman | 工場長（肩幅の広い作業着の男。首から白い札） | 工場長 |
| student | 生徒（制服） | 生徒、呼ぶ者（ミオ） |
| broadcaster | 放送委員（生徒、マイクやメガホン） | 放送委員 |
| guard | 警備員 | 警備員、呼ぶ者（加藤） |
| screamer | 叫び手（大きく口を開けた女の人。髪は長く、半そでのブラウス。2026-12-24に差し替え） | 叫び手 |
| fireman | 消防士 | 消防士 |
| fisher | 釣り人 | 釣り人 |
| swarm | 群れ（数人が重なった人影） | 群れ |
| looter | 略奪者（人間） | 略奪者 |
| vigilante | 自警団（人間、腕章） | 自警団 |
| survivor | 怯えた生存者（人間） | 怯えた生存者 |
| leader | 給油所のリーダー（人間） | 坂井 |

エコーズ（感染者）は目が赤く見えるように、人間の敵は肌の色と黒い目で描くと、見分けやすい（今の絵と同じ方針）。

### 倒れた敵の絵 512×288 — 21枚（組み込み済み、2026-12-22）

戦闘の結果の画面で、いちばん上に大きく出す。ファイル名は `enemy_down_（絵のid）.png`、置き場所は `assets/enemies/`。同じ名前で置けば差し替わる（コードの変更はいらない）。絵が読めないときは、戦った場所の絵を暗くして代わりに出す。

- 大きさは **512×288**（16:9）。場面と同じ**白黒の線画**で、**文字は入れない**。赤は血だけに少し。
- どこで倒しても使う絵なので、**背景は地面と暗がりだけ**にする（部屋・道路・空・雨は描かない）。
- 同じ絵を、名前の違う敵が使い回す（上の表の「この絵を使う敵」と同じ）。名札などに名前は書かない。
- **生徒・放送委員は子どもなので、倒れた体は描かない**。持ち物だけで表す。

| ファイル名 | 内容 |
|---|---|
| enemy_down_homecomer.png | うつぶせのスーツの男。伸ばした手の先に家の鍵 |
| enemy_down_commuter.png | 前のめりに倒れたスーツの男。鞄と腕時計 |
| enemy_down_clerk.png | うつぶせのエプロン姿。こぼれた小さなシール |
| enemy_down_courier.png | 荷物をかばって丸くなった配達員。脱げた帽子 |
| enemy_down_nurse.png | 座りこんで動かない白衣の人。落ちたペンライト |
| enemy_down_driver.png | 倒れた制帽の運転手。転がった帽子と白い手袋 |
| enemy_down_director.png | 座りこんだ白衣の老人。床に落ちた記録の紙 |
| enemy_down_giant.png | 横たわる巨体の背中。つぶれていない箱が1つ |
| enemy_down_oldman.png | 横向きに倒れた老人。そばに帽子 |
| enemy_down_swarm.png | 折り重なった人影（顔は見せない） |
| enemy_down_student.png | **体は描かない**。床に落ちた学生鞄と、片方だけの上履き |
| enemy_down_broadcaster.png | **体は描かない**。倒れた椅子、腕章、散らばった原稿 |
| enemy_down_guard.png | あおむけの警備員。光っている懐中電灯 |
| enemy_down_screamer.png | 横たわる女の人。何かに伸ばした手（2026-12-24に差し替え） |
| enemy_down_fireman.png | 防火服の背中。床に落ちた斧 |
| enemy_down_fisher.png | 腰から崩れた長靴の老人。折れていない竿 |
| enemy_down_foreman.png | 作業着の男。首から下げた白い札と、手から離れたレンチ |
| enemy_down_looter.png | 横向きに倒れた男。ずれた布と鉄パイプ |
| enemy_down_vigilante.png | 腕章の男の背中。転がった木刀 |
| enemy_down_survivor.png | うずくまって動かない若い女の人。落ちた包丁 |
| enemy_down_leader.png | 座りこんだ整備服の男。床の長いゲージ棒 |

## 3. 顔 48×48 — 14枚

- **用意済み：14枚すべて（96×96、2026-12-20。2026-12-22に、胸から上の絵とそろえて全部差し替え）**。画面の顔は96pxなので、96×96の絵は縮めずにそのまま出す。

- 胸から上の正面か、少し斜め。背景は透明。
- 会話・加入・キャラ選択の場面で、胸から上の絵がまだ読めていない間の代わりに出す。**画面の左上と人物画面の顔は、胸から上の絵から切り出したアップ**（場所は `src/ui/art/faceCrop.ts`。胸から上の絵を差し替えたら、ここも合わせる）。

| ファイル名 | 人物 | 新規 |
|---|---|---|
| face_aoi.png | 早瀬 葵（主人公） | |
| face_miho.png | 高梨 美穂（主人公） | |
| face_takuya.png | 久我 拓也（主人公） | |
| face_nanami.png | 白石 七海（主人公） | |
| face_toko.png | 三枝 透子（記者、解放キャラ） | |
| face_sayuri.png | 森下 小百合（32歳、薬剤師） | ○ |
| face_gen.png | 坂上 源一郎（74歳、元郵便局員） | ○ |
| face_chizuru.png | 辻 千鶴（45歳、定食屋の店主） | ○ |
| face_otsuka.png | 大塚 剛（54歳、暴力団の組員） | ○ |
| face_makoto.png | 柴田 誠（19歳、旋盤工の見習い） | ○ |
| face_mio.png | 新井 ミオ（14歳、中学2年生） | ○ |
| face_kato.png | 加藤 修一（41歳、交番の警察官） | ○ |
| face_ritsu.png | 宮下 律（21歳、大学生） | ○ |
| face_yagi.png | 八木 ふさえ（67歳、八木質店の店主） | ○ |

## 4. アイテム 64×64 — 51個 ＋ 素材 10種（組み込み済み、2026-12-22）

- 装備画面のマス（所持品・装備中・素材袋）と、下の詳しい欄に出る。全部の絵がそろった。絵がないアイテムを足したときは、種類ごとの仮の絵が出る。
- **64×64の正方形**、背景は透明。**白黒（＋赤）で描く**（敵の絵と同じく、色は紙・インク・差し色に置き換えるだけで、網点にはしない）。2倍の128×128でもよい。
- 置き場所は `assets/items/`。ファイル名は下の表のとおり。

| ファイル名 | アイテム | 種類 |
|---|---|---|
| item_w_sturdy_tool.png | 頑丈な工具 | 武器 |
| item_w_shovel.png | スコップ | 武器 |
| item_w_iron_pipe.png | 鉄パイプ | 武器 |
| item_w_nail_bat.png | 釘バット | 武器 |
| item_w_pipe_spear.png | パイプ槍 | 武器 |
| item_a_magazine.png | 雑誌アーマー | 防具 |
| item_x_flashlight.png | 懐中電灯 | 装身具 |
| item_d_can.png | 空き缶の囮 | 囮 |
| item_d_alarm.png | 目覚まし囮 | 囮 |
| item_m_bandage.png | 簡易包帯 | 薬・治療 |
| item_m_painkiller.png | 鎮痛剤 | 薬・治療 |
| item_c_onigiri.png | おにぎり | 料理 |
| item_c_tea.png | 熱いお茶（湯のみ、湯気） | 料理 |
| item_c_zosui.png | 具だくさんの雑炊（どんぶり、湯気） | 料理 |
| item_c_bento.png | 力の出る弁当 | 料理 |
| item_c_miso.png | みそ汁（未着。頼み方は `docs/dish-illustrations.md`） | 料理 |
| item_c_curry.png | 缶詰のカレー（未着。同じ） | 料理 |
| item_k_letter.png | 妻の手紙 | 大事な物 |
| item_k_bundle.png | 風呂敷包み（結び目に無地の名札） | 大事な物 |
| item_k_dose.png | さとみちゃんの薬（紙の薬袋と折り鶴） | 大事な物 |
| item_k_request.png | リクエストの葉書（音符の絵つき） | 大事な物 |
| item_k_exchange.png | 交換日記（鉛筆をひもで結んだノート） | 大事な物 |
| item_k_gift.png | リボンのかかったレコード | 大事な物 |
| item_k_cap.png | 黄色い帽子（あごのゴムひもつき） | 大事な物 |
| item_k_fever.png | 子どもの熱さまし（薬局の紙袋） | 大事な物 |
| item_k_mallet.png | 半鐘の木槌 | 大事な物 |
| item_k_gate_handle.png | 水門のハンドル（荷札つき） | 大事な物 |
| item_k_tenugui.png | 『とめ』の手ぬぐい | 大事な物 |
| item_k_strap_key.png | 革の帯の鍵（木の札つき） | 大事な物 |
| item_k_couple_photo.png | 退院祝いの写真（老人と妻が並んだ、台紙つきの写真。挿絵から作った） | 大事な物 |
| item_k_parcel.png | 宛先のない小包 | 大事な物 |
| item_w_wrench.png | レンチ | 武器 |
| item_t_toolbox.png | 工具箱 | 道具 |
| item_m_medkit.png | 医療キット | 薬・治療 |
| item_m_disinfect.png | 消毒セット | 薬・治療 |
| item_v_bumper.png | 体当たりバンパー | 車の改造 |
| item_v_mesh.png | 窓の金網 | 車の改造 |
| item_k_chart.png | 院長の回診記録 | 大事な物 |
| item_k_receipt.png | 配達票の控え | 大事な物 |
| item_k_logbook.png | 運転士の日報 | 大事な物 |
| item_k_carwash.png | 洗車機の操作キー | 大事な物 |
| item_m_suppressant.png | 抑制薬 | 道具 |
| item_x_penlight.png | 小百合のペンライト | 装身具 |
| item_x_postmap.png | 源さんの配達地図 | 装身具 |
| item_x_lighter.png | 大塚のライター | 装身具 |
| item_x_calipers.png | 誠のノギス | 装身具 |
| item_x_charm.png | ミオのお守り | 装身具 |
| item_x_whistle.png | 加藤の警笛 | 装身具 |
| item_x_notebook.png | 律の手帳 | 装身具 |
| item_w_kitchen_knife.png | 千鶴の包丁 | 武器 |
| item_k_tunnel_key.png | 地下通路の鍵 | 大事な物 |
| item_w_big_wrench.png | 特注の大型レンチ | 武器 |
| item_k_photo.png | 家族写真 | 大事な物 |
| item_w_crowbar.png | バール | 武器 |
| item_w_machete.png | 鉈 | 武器 |
| item_w_fire_axe.png | 消防斧 | 武器 |
| item_w_golf_club.png | ゴルフクラブ | 武器 |
| item_a_leather.png | 革ジャン | 防具 |
| item_a_kendo.png | 剣道の防具 | 防具 |
| item_a_glove.png | 防咬手袋 | 防具 |
| item_t_molotov.png | 火炎瓶 | 投げる物 |
| item_c_drink.png | 栄養ドリンク | 食べ物 |
| item_c_hot_meal.png | 温かい食事 | 食べ物 |
| item_t_repair_kit.png | 補修キット | 道具 |
| item_t_lantern.png | 手製のランタン | 道具 |
| item_b_chimes.png | 空き缶の鳴子 | 拠点のしかけ |

| ファイル名 | 素材 |
|---|---|
| material_cloth.png | 布 |
| material_tape.png | テープ |
| material_wood.png | 木材 |
| material_nails.png | 釘・ネジ |
| material_metal.png | 金属片 |
| material_battery.png | 電池 |
| material_medicine.png | 薬品 |
| material_rubber.png | ゴム |
| material_bottle.png | 空き瓶 |
| material_fuel.png | 燃料 |

### あとから足した絵（6枚、組み込み済み、2026-12-26）

大きさと描き方は、上のアイテムと同じ（64×64、背景は透明、白黒）。

| ファイル名 | アイテム | 絵の内容 |
|---|---|---|
| item_w_home_knife.png | 台所の包丁 | 木の柄の、使いこんだ家庭用の包丁。斜めに1本 |
| item_x_grip.png | 滑り止めの軍手 | 手のひらに、ゴムの丸い粒が並んだ軍手。1組 |
| item_x_shoes.png | 底の薄い運動靴 | ひもの付いた布の運動靴。横から見た1足 |
| item_x_dictionary.png | 小さな百科事典 | 角の丸くなった、厚くて小さい本。文字は書かない |
| item_x_prayer.png | 木の数珠 | 木の玉の数珠。輪にして置いた形。房が1つ |
| item_x_armband.png | 町内会の腕章 | 安全ピンの付いた布の腕章。文字は書かない |

## 優先順位

アイテムの絵は、すべてそろっている。

## 合計

| 種類 | 大きさ | 新規 | 差し替え | 計 |
|---|---|---:|---:|---:|
| 場面 | 512×288 | 66（用意済み） | 0 | 66 |
| 敵 | 256×384 | 21（用意済み） | 0 | 21 |
| 倒れた敵 | 512×288 | 21（用意済み） | 0 | 21 |
| 顔 | 96×96 | 14（用意済み） | 0 | 14 |
| 重ね絵 | 512×288 | 2（用意済み） | 0 | 2 |
| アイテム・素材 | 64×64 | 67（用意済み） | 0 | 67 |
| コマンドの画面 | 512×288 | 10（用意済み） | 0 | 10 |
| 人物（胸から上） | 256×288 | 14（用意済み） | 0 | 14 |
| **合計** | | **215** | **0** | **215** |

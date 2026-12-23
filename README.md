# ROADKILL : ESCAPE FROM HAIMI

盆地の街・灰見市で、原因不明の発症が同時多発した。
元の暮らしの言葉を繰り返し、人を見つけると全力で走ってくる感染者——**エコーズ**。
走行不能の車を直すため、部品を求めて壊れていく街を巡り、脱出せよ。

8bit・ファミコンADV風のサバイバルホラー／ローグライト（ブラウザゲーム）。

- **遊ぶ**：https://yoiyami-soft.github.io/roadkill-browser/
- **現在の段階**：P1 縦切り試作（クエスト「閉ざされたガレージ」を最初から最後まで遊べる）

## 操作

| 操作 | キーボード | タッチ・マウス |
|---|---|---|
| 選ぶ | ↑↓ / W・S | タップ・クリック |
| 決定 | Enter / Space / Z | タップ・クリック |
| 戻る・予約を1つ取り消す | Esc / X | — |
| 文字送りを飛ばす | Z / 本文をタップ | 本文をタップ |

## 開発

Node.js 22 以上が必要。

```
npm ci
npm run dev            # http://localhost:5173/roadkill-browser/
npm test
npm run build
```

`main` ブランチへのpushで、テスト後に GitHub Pages へ自動で公開される。

## 文書

- 仕様書（GDD）：[docs/gdd/](docs/gdd/)
- 決定ログ：[docs/decisions.md](docs/decisions.md)
- 素材台帳：[assets/LICENSES.md](assets/LICENSES.md)
- 開発AIへの指示：[CLAUDE.md](CLAUDE.md)

## 素材

- フォント：M+ BITMAP FONTS 12ドット（自由に利用・改変・再配布できる独自のライセンス）、予備に DotGothic16（SIL Open Font License 1.1）
- ドット絵（場面・エコーズ）と効果音は本作オリジナル（すべてコードで描画・生成）。

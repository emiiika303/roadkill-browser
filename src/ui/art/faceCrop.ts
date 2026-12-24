/**
 * 上の欄（HUD）と人物画面に出す、顔のアップ。
 * 胸から上の絵（assets/busts/、256×288）から、顔のまわりを正方形に切り出す。
 * 顔の絵（96×96）を引きのばすより、線がくっきり出る。
 */
export interface FaceCrop {
  /** 切り出す場所の左上（髪や帽子が枠の上に付き、あごまで入る所） */
  x: number;
  y: number;
  /** 切り出す正方形の1辺 */
  size: number;
}

export const FACE_CROP: Record<string, FaceCrop> = {
  // 操作キャラ：144なら、3倍の細かさのスマホの上の欄でちょうど2倍（96px × 3 ÷ 144）、人物画面（144px）で1ドットずつ出る
  aoi: { x: 74, y: 2, size: 144 },
  miho: { x: 37, y: 13, size: 144 },
  takuya: { x: 58, y: 18, size: 144 },
  nanami: { x: 57, y: 0, size: 144 },
  toko: { x: 55, y: 8, size: 144 },
  // 仲間：もとの絵の頭の大きさがちがうので、枠の中でそろうように広さを変える
  sayuri: { x: 42, y: 11, size: 156 },
  gen: { x: 52, y: 14, size: 172 },
  chizuru: { x: 50, y: 12, size: 144 },
  otsuka: { x: 51, y: 14, size: 168 },
  makoto: { x: 43, y: 20, size: 150 },
  mio: { x: 52, y: 18, size: 148 },
  kato: { x: 34, y: 14, size: 168 },
  ritsu: { x: 56, y: 8, size: 148 },
};

/**
 * 上の欄（HUD）に出す、操作キャラの顔のアップ。
 * 胸から上の絵（assets/busts/、256×288）から、顔のまわりを正方形に切り出す。
 * 顔の絵（96×96）を引きのばすより、線がくっきり出る。
 */

/** 切り出す大きさ。3倍の細かさのスマホで、ちょうど2倍になる（96px × 3 ÷ 144） */
export const HUD_FACE_SRC = 144;

/** 人物ごとの、切り出す場所の左上（髪が枠の上に付き、あごまで入る所） */
export const HUD_FACE_AT: Record<string, { x: number; y: number }> = {
  aoi: { x: 74, y: 2 },
  miho: { x: 37, y: 13 },
  takuya: { x: 58, y: 18 },
  nanami: { x: 57, y: 0 },
  toko: { x: 55, y: 8 },
};

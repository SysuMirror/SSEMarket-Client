import { ref } from 'vue'

/**
 * 详情弹层封面的共享元素过渡（FLIP）：
 * 卡片点击时捕获封面视口矩形，弹层挂载后封面从原位展开到弹层媒体区。
 * 模块级单例：跨路由（信息流 KeepAlive → 弹层）存续；直链打开时为空则不做动效。
 */
export interface DetailCoverSnapshot {
  /** 封面图 src；纯文字帖为空，用 pastel 色块形变 */
  src: string
  /** 纯文字帖的浅彩底色 */
  pastel?: string
  /** 纯文字帖的标题（幽灵渲染引号+标题，落定后与真实内容无缝） */
  title?: string
  x: number
  y: number
  width: number
  height: number
  radius: number
}

const snapshot = ref<DetailCoverSnapshot | null>(null)

export function useDetailCoverSnapshot() {
  return snapshot
}

export function captureDetailCover(s: DetailCoverSnapshot) {
  snapshot.value = s
}

export function consumeDetailCover() {
  const s = snapshot.value
  snapshot.value = null
  return s
}

/**
 * 纯文字帖封面底色：单一中性浅底。曾用六色 pastel 按 PostID 轮换，
 * 实测在信息流里与图片卡的有机色彩冲突、色相不断切换造成视觉噪音；
 * 中性底让文字封面退居内容层，图片卡成为视觉主角（对齐参考产品的克制基调）
 */
export const TEXT_COVER_COLOR = '#f2f3f5'

/** 兼容别名：分区列表仍按色板取模取色，收敛到同一中性值 */
export const TEXT_COVER_COLORS = [TEXT_COVER_COLOR]

export function textCoverColorFor(_postId: number) {
  return TEXT_COVER_COLOR
}

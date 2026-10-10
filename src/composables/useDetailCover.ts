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

/** 纯文字帖浅彩底色板：卡片与弹层共用，按 PostID 稳定轮换 */
export const TEXT_COVER_COLORS = ['#fde3ea', '#e3f1e0', '#fdf2d7', '#dfeefb', '#f0e7fa', '#fdeadd']

export function textCoverColorFor(postId: number) {
  return TEXT_COVER_COLORS[Math.abs(postId) % TEXT_COVER_COLORS.length]
}

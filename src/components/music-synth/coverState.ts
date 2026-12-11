import type { CoverDetail } from '@/api/music/synthesis'

export function isCoverReady(cover: Pick<CoverDetail, 'ready' | 'status'>): boolean {
  const status = cover.status.trim().toLowerCase()
  return cover.ready === true || ['success', 'succeeded', 'completed', 'complete', 'ready'].includes(status)
}

export function isCoverFailed(cover: Pick<CoverDetail, 'status'>): boolean {
  return ['failed', 'error', 'cancelled', 'canceled'].includes(cover.status.trim().toLowerCase())
}

export function isCoverPending(cover: Pick<CoverDetail, 'ready' | 'status'>): boolean {
  return !isCoverReady(cover) && !isCoverFailed(cover)
}

export function coverProgress(cover: Pick<CoverDetail, 'progress'>): number {
  const value = Number(cover.progress)
  if (!Number.isFinite(value) || value <= 0)
    return 0
  return Math.min(100, Math.round(value))
}

export function coverStatusLabel(cover: Pick<CoverDetail, 'ready' | 'status'>): string {
  if (isCoverReady(cover))
    return '已完成'
  if (isCoverFailed(cover))
    return cover.status.trim().toLowerCase() === 'failed' || cover.status.trim().toLowerCase() === 'error' ? '合成失败' : '已取消'
  switch (cover.status.trim().toLowerCase()) {
    case 'queued':
    case 'pending':
    case 'accepted':
      return '排队中'
    case 'running':
    case 'processing':
    case 'synthesizing':
      return '合成中'
    default:
      return '处理中'
  }
}

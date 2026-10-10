/**
 * 帖子预览图提取（唯一实现，信息流卡与详情弹层共用，避免两处逻辑漂移）：
 * 优先 Photos（| 分隔）；不足 max 时从 Content 的 markdown 图片语法补充提取。
 */
export function extractPostImages(post: { Photos?: string, Content?: string }, max = 9): string[] {
  const imgs: string[] = []
  if (post.Photos)
    imgs.push(...post.Photos.split('|').filter(Boolean))

  if (imgs.length < max && post.Content) {
    const re = /!\[[^\]]*?\]\(\s*([^)]+?)\s*\)/gs
    let m: RegExpExecArray | null
    while (imgs.length < max && (m = re.exec(post.Content)) !== null) {
      const url = m[1].trim().replace(/\s+/g, '')
      if (url && !imgs.includes(url))
        imgs.push(url)
    }
  }
  return imgs.slice(0, max)
}

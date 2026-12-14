const IMAGE_HOST = 'image.ssemarket.cn'
const IMAGE_EXT = '(?:png|jpe?g|webp|gif)'

function imageUrlPattern() {
  return new RegExp(`https?:\\/\\/(?:${IMAGE_HOST.replaceAll('.', '\\.')}\\/[^)\\s]+|[^)\\s]+\\.${IMAGE_EXT}(?:\\?[^)\\s]*)?)`, 'gi')
}

/**
 * 帖子预览图提取：兼容 feat/note 的对象调用与 Nova 的 content/photos 调用。
 * Photos 支持 |、逗号、中文逗号和 JSON 数组；正文补充 Markdown/HTML/裸图片链接。
 */
export function extractPostImages(
  postOrContent: { Photos?: string, Content?: string } | string,
  photosOrMax: string | number = '',
): string[] {
  const post = typeof postOrContent === 'string'
    ? { Content: postOrContent, Photos: typeof photosOrMax === 'string' ? photosOrMax : '' }
    : postOrContent
  const max = typeof postOrContent === 'string'
    ? 9
    : (typeof photosOrMax === 'number' ? photosOrMax : 9)
  const urls: string[] = []
  const add = (value: string) => {
    const url = value.trim()
    if (!url || urls.length >= max || urls.includes(url))
      return
    // 列表正文会被截断，可能再次提取出完整图片 URL 的前半段；不要渲染成第二张破图。
    if (urls.some(existing => existing.startsWith(url)))
      return
    const prefixIndex = urls.findIndex(existing => url.startsWith(existing))
    if (prefixIndex >= 0) {
      urls[prefixIndex] = url
      return
    }
    urls.push(url)
  }

  const photos = post.Photos || ''
  const normalizedPhotos = photos.trim()
  if (normalizedPhotos.startsWith('[') && normalizedPhotos.endsWith(']')) {
    try {
      const parsed = JSON.parse(normalizedPhotos) as unknown
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === 'string' && /^https?:\/\//.test(item.trim()))
            add(item)
        }
      }
    }
    catch {
      // 非 JSON 数组时继续按分隔符解析。
    }
  }
  for (const raw of photos.split(/[,，|]/)) {
    if (/^https?:\/\//.test(raw.trim()))
      add(raw)
  }

  const content = post.Content || ''
  for (const pattern of [/!?\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/gi, /<img[^>]+src=["'](https?:\/\/[^"']+)["'][^>]*>/gi]) {
    for (let match = pattern.exec(content); match; match = pattern.exec(content)) {
      const imageUrl = imageUrlPattern()
      imageUrl.lastIndex = 0
      if (imageUrl.test(match[1]))
        add(match[1])
    }
  }
  for (const match of content.matchAll(imageUrlPattern()))
    add(match[0])

  return urls.slice(0, Math.max(1, max))
}

/** 清理正文中的 Markdown 图片、图片链接和裸图片地址，避免信息流出现链接文本。 */
export function stripPostImageMarkup(content: string): string {
  return (content || '')
    // 列表接口会把正文截断到 100 字，图片语法可能只剩前半段；同时兼容完整与截断形式。
    .replace(/!\[[^\]]*\]\([^)]*(?:\)|$)/g, '')
    .replace(/!\[[^\]]*$/g, '')
    .replace(/!?\[[^\]]*\]\(https?:\/\/(?:image\.ssemarket\.cn\/[^)\s]+|[^)\s]+\.(?:png|jpe?g|webp|gif)(?:\?[^)\s]+)?)\)/gi, '')
    .replace(/https?:\/\/image\.ssemarket\.cn\/[^\s<>()]+/gi, '')
}

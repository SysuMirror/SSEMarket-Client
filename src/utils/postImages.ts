const IMAGE_HOST = 'image.ssemarket.cn'
const IMAGE_EXT = '(?:png|jpe?g|webp|gif)'

function imageUrlPattern() {
  return new RegExp(`https?:\\/\\/(?:${IMAGE_HOST.replaceAll('.', '\\.')}\\/[^)\\s]+|[^)\\s]+\\.${IMAGE_EXT}(?:\\?[^)\\s]*)?)`, 'gi')
}

/** 从 Photos 字段、Markdown 图片/图片链接和 HTML img 中提取可加载图片。 */
export function extractPostImages(content: string, photos = ''): string[] {
  const urls: string[] = []
  const add = (value: string) => {
    const url = value.trim()
    if (url && !urls.includes(url))
      urls.push(url)
  }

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

  const text = content || ''
  const patterns = [
    /!?\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/gi,
    /<img[^>]+src=["'](https?:\/\/[^"']+)["'][^>]*>/gi,
  ]
  for (const pattern of patterns) {
    for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
      if (imageUrlPattern().test(match[1]))
        add(match[1])
    }
  }
  for (const match of text.matchAll(imageUrlPattern()))
    add(match[0])

  return urls.slice(0, 3)
}

/** 清理正文中的 Markdown 图片、图片链接和裸图片地址，避免信息流出现链接文本。 */
export function stripPostImageMarkup(content: string): string {
  return (content || '')
    .replace(/!?\[[^\]]*\]\(https?:\/\/(?:image\.ssemarket\.cn\/[^)\s]+|[^)\s]+\.(?:png|jpe?g|webp|gif)(?:\?[^)\s]+)?)\)/gi, '')
    .replace(/https?:\/\/image\.ssemarket\.cn\/[^\s<>()]+/gi, '')
}

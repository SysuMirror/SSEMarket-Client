import type { Plugin } from 'vite'

interface DnsPrefetchOptions {
  maxLinks?: number
  exclude?: string[]
  /**
   * 只为这些域名生成 dns-prefetch 标签（精确匹配域名或其子域）。
   * 留空则不输出任何标签：产物里能扫到的 URL 绝大多数是 SVG 命名空间、
   * 注释、文档链接之类的噪声，预解析它们没有意义。
   */
  include?: string[]
}

/** 合法主机名：至少两段、每段以字母数字开头结尾、TLD 为字母。 */
const HOSTNAME_RE = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i

export function dnsPrefetchPlugin(options: DnsPrefetchOptions = {}): Plugin {
  const { maxLinks = 10, exclude = [], include = [] } = options
  const extractedDomains = new Set<string>()

  return {
    name: 'vite-plugin-dns-prefetch',
    apply: 'build',

    generateBundle() {
      // 只输出显式列出的域名：产物里能扫到的 URL 绝大多数是 SVG 命名空间、注释、文档链接之类的噪声，
      // 逐个扫描既不可靠（曾把压缩代码里和 URL 粘连的片段当成域名输出成坏标签），也没有收益。
      for (const domain of include) {
        const host = domain.trim().toLowerCase()
        if (!HOSTNAME_RE.test(host) || exclude.some(pattern => host.includes(pattern)))
          continue
        extractedDomains.add(host)
        if (extractedDomains.size >= maxLinks)
          break
      }
    },

    transformIndexHtml: {
      order: 'post',
      handler(html: string) {
        if (extractedDomains.size === 0) {
          return html
        }

        const dnsPrefetchTags = Array.from(extractedDomains)
          .slice(0, maxLinks)
          .map(domain => `    <link rel="dns-prefetch" href="//${domain}">`)
          .join('\n')

        // 在head标签结束前插入DNS预解析标签
        const headEndIndex = html.indexOf('</head>')
        if (headEndIndex === -1) {
          return html
        }

        return `${html.slice(0, headEndIndex)}${dnsPrefetchTags}\n${html.slice(headEndIndex)}`
      },
    },
  }
}

export default dnsPrefetchPlugin

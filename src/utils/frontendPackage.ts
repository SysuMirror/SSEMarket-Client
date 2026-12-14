export type FrontendPackage = 'master' | 'nova'

/**
 * 记录用户手动选择。Cookie 对 nginx 可见，但 resolver 仍会校验 Nova 资格；
 * 普通用户即使手改 Cookie 也不能进入 Nova。写入后整页重载让 nginx 重新选包。
 */
export function switchFrontendPackage(pkg: FrontendPackage): void {
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `sse_market_frontend=${pkg}; Path=/new; Max-Age=31536000; SameSite=Lax${secure}`
  window.location.replace('/new/')
}

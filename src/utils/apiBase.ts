const configuredApiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

function deploymentPrefix(): string {
  if (typeof window === 'undefined')
    return ''
  const match = window.location.pathname.match(/^\/([^/]+)\/(?:smart-xiaoqiu|options|admin|auth|music|partitions|ranking|resume|workbench|messages|post|search|shop|person|new)(?:\/|$)/)
  const rootMatch = window.location.pathname.match(/^\/([^/]+)\/?$/)
  const prefix = match?.[1] || rootMatch?.[1] || ''
  // /new 是主站生产 base，保持历史 /api；/person 等测试部署需要 /<部署名>/api。
  return prefix === 'new' ? '' : prefix
}

/** 主站 API 根地址：兼容测试环境 /<部署名>/api 与生产 /api。 */
export function getApiBaseURL(): string {
  if (/^https?:\/\//.test(configuredApiBase))
    return configuredApiBase
  const prefix = deploymentPrefix()
  if (prefix && configuredApiBase === '/api')
    return `/${prefix}/api`
  return configuredApiBase
}

/** OpsAgent 根地址：调用方会再拼接 /api/v1/agent/*。 */
export function getOpsAgentBaseURL(): string {
  const configured = (import.meta.env.VITE_OPSAGENT_BASE_URL || '').replace(/\/$/, '')
  if (/^https?:\/\//.test(configured))
    return configured
  if (typeof window === 'undefined')
    return ''
  const apiBase = getApiBaseURL()
  if (apiBase.endsWith('/api'))
    return `${window.location.origin}${apiBase.slice(0, -4)}`
  return window.location.origin
}

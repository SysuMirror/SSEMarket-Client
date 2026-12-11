export const BOOTSTRAP_ADMIN_EMAIL = 'ssemarket@163.com'

export function isBootstrapAdminEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL
}

export function isAdminPath(path: string): boolean {
  return path === '/admin' || path.startsWith('/admin/')
}

export function safeAdminRedirect(value: unknown, fallback = '/admin'): string {
  if (typeof value !== 'string')
    return fallback
  if (value === '/admin' || value.startsWith('/admin/') || value.startsWith('/admin?'))
    return value
  return fallback
}

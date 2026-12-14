import { ref } from 'vue'

/** 显示模式：浅色 / 深色 / 跟随系统 */
export type ColorMode = 'light' | 'dark' | 'auto'

const STORAGE_KEY = 'sse-color-mode'

/** 旧版二态切换的存储 key（值为 'light-mode' / 'dark-mode'），读到后迁移到新 key */
const LEGACY_KEY = 'mode'

/** 旧值到新枚举的迁移映射；无法识别的旧值按跟随系统处理 */
const LEGACY_VALUE_MAP: Record<string, ColorMode> = {
  'light-mode': 'light',
  'dark-mode': 'dark',
}

const SYSTEM_DARK_QUERY = '(prefers-color-scheme: dark)'

/** 从 localStorage 读取初始模式，并兼容迁移旧版二态数据 */
function readStoredMode(): ColorMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'light' || stored === 'dark' || stored === 'auto')
      return stored

    // 旧数据迁移：旧 light 值映射为 light，旧 dark 值映射为 dark，迁移后移除旧 key
    const legacy = localStorage.getItem(LEGACY_KEY)
    if (legacy !== null) {
      localStorage.removeItem(LEGACY_KEY)
      return LEGACY_VALUE_MAP[legacy] ?? 'auto'
    }
  }
  catch { /* localStorage 不可用时按跟随系统处理 */ }
  return 'auto'
}

/** 模块级单例：全局共享同一份显示模式状态 */
export const colorMode = ref<ColorMode>(readStoredMode())

/** 按当前模式同步 body 的 dark class（auto 时取决于系统深色偏好） */
export function applyColorMode() {
  const dark = colorMode.value === 'dark'
    || (colorMode.value === 'auto' && window.matchMedia(SYSTEM_DARK_QUERY).matches)
  document.body.classList.toggle('dark-mode', dark)
  // 浏览器 UI（地址栏/状态栏）跟随页面底色，避免深色页配白色系统条
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta)
    meta.setAttribute('content', dark ? '#111111' : '#f8f8f9')
}

// 系统深色偏好变化时实时跟随（仅 auto 模式生效）；模块加载时注册一次，单例存续无需解绑
window.matchMedia(SYSTEM_DARK_QUERY).addEventListener('change', () => {
  if (colorMode.value === 'auto')
    applyColorMode()
})

/** 切换显示模式：更新状态、持久化并立即生效 */
export function setColorMode(mode: ColorMode) {
  colorMode.value = mode
  try {
    localStorage.setItem(STORAGE_KEY, mode)
  }
  catch { /* localStorage 不可用时仅内存内生效 */ }
  applyColorMode()
}

/** 组件内使用的聚合入口，返回单例状态与操作方法 */
export function useColorMode() {
  return {
    colorMode,
    applyColorMode,
    setColorMode,
  }
}

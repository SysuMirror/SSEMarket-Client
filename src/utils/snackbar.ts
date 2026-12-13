import type { ToastType } from './toastType'

import '@/assets/snackbar.css'

// 语义类型与关键词推断的纯逻辑在 ./toastType（无副作用，可供 Node 单测直接导入）
export { inferMsgType } from './toastType'
export type { ToastType } from './toastType'

type ToastPosition = 'top' | 'bottom'

interface SnackbarOptions {
  message: string
  actionText?: string
  duration?: number
  position?: 'top' | 'bottom'
  type?: ToastType
  onAction?: () => void
  onClose?: () => void
  id?: string
  alwaysShow?: boolean
}

interface SnackbarInstance {
  show: () => void
  hide: () => void
  destroy: () => void
  updateMessage: (message: string) => void
  id?: string
}

/* tabler 线性图标 path（24 viewBox / stroke 2，与 @iconify/vue 渲染观感一致；此处 DOM 为命令式创建，故内联 SVG） */
const ICON_PATHS: Record<ToastType, string> = {
  info: '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M9 12l2 2l4 -4"/>',
  success: '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M9 12l2 2l4 -4"/>',
  error: '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  warning:
    '<path d="M12 9v4"/><path d="M10.363 3.591l-8.106 13.834a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.836a1.914 1.914 0 0 0 -3.274 0z"/><path d="M12 15h.01"/>',
}

const CLOSE_ICON_PATH = '<path d="M18 6l-12 12"/><path d="M6 6l12 12"/>'

function createIconSvg(paths: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`
}

/** 默认自动消失时长 */
const DEFAULT_DURATION = 3000
/** 进出场动画时长，与 snackbar.css 中 transition 保持一致 */
const LEAVE_MS = 240

/** PC 判定，与 DefaultLayout 保持一致：>768px 顶部居中，移动端底部居中 */
function isPC(): boolean {
  return window.innerWidth > 768
}

class SnackbarManager {
  private instances: Map<string, SnackbarInstance> = new Map()
  private containers: Map<ToastPosition, HTMLElement> = new Map()

  /** 按侧获取（惰性创建）堆叠容器 */
  private getContainer(position: ToastPosition): HTMLElement {
    const existing = this.containers.get(position)
    if (existing)
      return existing

    const container = document.createElement('div')
    container.className = `snackbar-container snackbar-container--${position}`
    document.body.appendChild(container)
    this.containers.set(position, container)
    return container
  }

  show(options: SnackbarOptions): SnackbarInstance {
    // 指定 id 且实例仍在：原地更新文案并重新显示（常驻通知条复用场景）
    if (options.id) {
      const existing = this.instances.get(options.id)
      if (existing) {
        existing.updateMessage(options.message)
        existing.show()
        return existing
      }
    }

    return this.createSnackbar(options)
  }

  hide(id: string) {
    this.instances.get(id)?.hide()
  }

  private createSnackbar(options: SnackbarOptions): SnackbarInstance {
    const id = options.id || Math.random().toString(36).slice(2, 11)
    const position: ToastPosition = options.position ?? (isPC() ? 'top' : 'bottom')
    const type: ToastType = options.type ?? 'info'
    const container = this.getContainer(position)

    // 卡片骨架
    const snackbar = document.createElement('div')
    snackbar.className = `snackbar snackbar--${type} snackbar--${position} snackbar--hidden`

    // 左侧语义色图标
    const icon = document.createElement('span')
    icon.className = 'snackbar__icon'
    icon.innerHTML = createIconSvg(ICON_PATHS[type])
    snackbar.appendChild(icon)

    // 正文（textContent 防注入）
    const message = document.createElement('span')
    message.className = 'snackbar__message'
    message.textContent = options.message
    snackbar.appendChild(message)

    let autoHideTimer: ReturnType<typeof setTimeout> | null = null
    let removeTimer: ReturnType<typeof setTimeout> | null = null

    const clearTimers = () => {
      if (autoHideTimer) {
        clearTimeout(autoHideTimer)
        autoHideTimer = null
      }
      if (removeTimer) {
        clearTimeout(removeTimer)
        removeTimer = null
      }
    }

    const remove = () => {
      clearTimers()
      snackbar.parentNode?.removeChild(snackbar)
      this.instances.delete(id)
    }

    const instance: SnackbarInstance = {
      id,

      show: () => {
        // 若曾进入离场动画，取消移除并回到当前侧（窗口跨端时迁移容器）
        if (removeTimer) {
          clearTimeout(removeTimer)
          removeTimer = null
        }
        const target = this.getContainer(options.position ?? (isPC() ? 'top' : 'bottom'))
        if (snackbar.parentNode !== target)
          target.appendChild(snackbar)
        snackbar.classList.remove('snackbar--hidden')

        // 常驻模式忽略 duration，直到手动关闭或点击 action
        if (!options.alwaysShow) {
          if (autoHideTimer)
            clearTimeout(autoHideTimer)
          autoHideTimer = setTimeout(() => instance.hide(), options.duration ?? DEFAULT_DURATION)
        }
      },

      hide: () => {
        if (autoHideTimer) {
          clearTimeout(autoHideTimer)
          autoHideTimer = null
        }
        if (removeTimer || !snackbar.parentNode)
          return
        snackbar.classList.add('snackbar--hidden')
        // 等滑出动画播完再摘除节点
        removeTimer = setTimeout(remove, LEAVE_MS)
      },

      destroy: () => {
        remove()
      },

      updateMessage: (newMessage: string) => {
        message.textContent = newMessage
      },
    }

    // 可选 action：主色文字胶囊；常驻卡点击后销毁，普通卡收起
    if (options.actionText) {
      const actionButton = document.createElement('button')
      actionButton.type = 'button'
      actionButton.className = 'snackbar__action'
      actionButton.textContent = options.actionText
      actionButton.addEventListener('click', () => {
        options.onAction?.()
        if (options.alwaysShow)
          instance.destroy()
        else
          instance.hide()
      })
      snackbar.appendChild(actionButton)
    }

    // 右侧 × 关闭（32px 热区）
    const closeButton = document.createElement('button')
    closeButton.type = 'button'
    closeButton.className = 'snackbar__close'
    closeButton.setAttribute('aria-label', '关闭')
    closeButton.innerHTML = createIconSvg(CLOSE_ICON_PATH)
    closeButton.addEventListener('click', () => {
      options.onClose?.()
      if (options.alwaysShow)
        instance.destroy()
      else
        instance.hide()
    })
    snackbar.appendChild(closeButton)

    container.appendChild(snackbar)
    this.instances.set(id, instance)

    // 强制回流后移除隐藏类，触发 slide+fade 入场
    void snackbar.offsetHeight
    instance.show()
    return instance
  }
}

// 创建全局实例
const snackbar = new SnackbarManager()

/**
 * @description 显示snackbar
 * @param {SnackbarOptions} options snackbar配置选项
 */
export function showSnackbar(options: SnackbarOptions): SnackbarInstance {
  return snackbar.show(options)
}

export function hideSnackbar(id: string) {
  snackbar.hide(id)
}

/**
 * @description 显示成功提示
 * @param {string} message 提示消息
 * @param {string} actionText 操作按钮文字
 * @param {Function} onAction 操作回调
 */
export function showSuccess(message: string, actionText?: string, onAction?: () => void): SnackbarInstance {
  return snackbar.show({ message, actionText, type: 'success', onAction })
}

/**
 * @description 显示错误提示
 * @param {string} message 提示消息
 * @param {string} actionText 操作按钮文字
 * @param {Function} onAction 操作回调
 */
export function showError(message: string, actionText?: string, onAction?: () => void): SnackbarInstance {
  return snackbar.show({ message, actionText, type: 'error', onAction })
}

/**
 * @description 显示信息提示
 * @param {string} message 提示消息
 * @param {string} actionText 操作按钮文字
 * @param {Function} onAction 操作回调
 */
export function showInfo(message: string, actionText?: string, onAction?: () => void): SnackbarInstance {
  return snackbar.show({ message, actionText, type: 'info', onAction })
}

/**
 * @description 显示警告提示
 * @param {string} message 提示消息
 * @param {string} actionText 操作按钮文字
 * @param {Function} onAction 操作回调
 */
export function showWarning(message: string, actionText?: string, onAction?: () => void): SnackbarInstance {
  return snackbar.show({ message, actionText, type: 'warning', onAction })
}

export default {
  show: showSnackbar,
  success: showSuccess,
  error: showError,
  info: showInfo,
  warning: showWarning,
}

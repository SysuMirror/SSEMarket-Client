/**
 * 软键盘遮挡处理（全局，只装一次）。
 *
 * 布局视口不随键盘收缩的浏览器（iOS Safari、多数应用内浏览器）里，底部固定的输入条和悬浮入口
 * 会被键盘盖住，发帖页甚至只剩一行正文可见。这里用 visualViewport 算出键盘占用的高度：
 *
 *   --kb-inset    键盘高度（px）。只在「可编辑元素聚焦 + 键盘确实弹起」时写入
 *   html.kb-open  键盘弹出状态，供样式让位（隐藏悬浮入口、给底部输入条让出高度）
 *
 * 两种浏览器行为都覆盖：
 *   - 视口不收缩（iOS / 应用内浏览器）：inset = innerHeight - visualViewport.height - offsetTop
 *   - 视口收缩（Android Chrome）：inset 恒为 0，布局已经自己让开；kb-open 仍会置上，
 *     靠「聚焦前见过的最大视口高度 - 当前高度」判断，悬浮入口照常让位
 */

const NON_TEXT_INPUTS = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
])

function isEditable(el: Element | null): boolean {
  if (!(el instanceof HTMLElement))
    return false
  if (el instanceof HTMLTextAreaElement)
    return true
  if (el instanceof HTMLInputElement)
    return !NON_TEXT_INPUTS.has(el.type)
  return el.isContentEditable
}

/** 判定键盘弹起所需的最小高度差：低于它的抖动（地址栏收起等）不算 */
const MIN_KEYBOARD_PX = 120

let installed = false

export function installKeyboardInset() {
  if (installed || typeof window === 'undefined')
    return
  installed = true

  const root = document.documentElement
  /** 没在输入时见过的最大视口高度，用来识别「视口被键盘压缩」的浏览器 */
  let restingHeight = window.innerHeight
  let frame = 0
  /** 只在触屏设备上生效：桌面端窗口缩放不该被当成键盘 */
  const touch = window.matchMedia('(pointer: coarse)').matches

  const update = () => {
    frame = 0
    const viewport = window.visualViewport
    const inset = viewport
      ? Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop))
      : 0
    const typing = isEditable(document.activeElement)
    // 视口变高才更新基线；变矮不更新（那正是键盘压缩视口的情形）。转屏时单独重置。
    if (!typing)
      restingHeight = Math.max(restingHeight, window.innerHeight)
    const shrunk = restingHeight - window.innerHeight > MIN_KEYBOARD_PX
    const open = touch && typing && (inset > MIN_KEYBOARD_PX || shrunk)
    if (open) {
      root.style.setProperty('--kb-inset', `${inset}px`)
      root.classList.add('kb-open')
    }
    else {
      root.style.removeProperty('--kb-inset')
      root.classList.remove('kb-open')
    }
  }

  const schedule = () => {
    if (!frame)
      frame = window.requestAnimationFrame(update)
  }

  window.visualViewport?.addEventListener('resize', schedule)
  window.visualViewport?.addEventListener('scroll', schedule)
  window.addEventListener('resize', schedule)
  window.addEventListener('orientationchange', () => {
    restingHeight = 0
    schedule()
  })
  document.addEventListener('focusin', schedule)
  // 等浏览器把焦点落到新元素上再判断，否则会把「失焦瞬间」误判成键盘收起
  document.addEventListener('focusout', () => window.setTimeout(schedule, 150))
}

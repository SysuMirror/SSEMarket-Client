import type { Directive } from 'vue'

/**
 * v-scroll-fade：横向滑动行的方向感知渐隐。
 *
 * 元素获得 .xfade 类与两个锚点 CSS 变量（--xfade-x / --xfade-rx，随滚动更新），
 * 伪元素按变量钉在可视区左/右缘：该方向还有未滑入内容时渐隐可见
 * （.xfade--start / .xfade--end），滚到头或放不下时隐藏。
 * 渐隐基色由 --xfade-bg 控制（默认卡片底色），需按所在容器底色覆写。
 *
 * 约束：用于 flex 横滑行；内容增删由 MutationObserver 兜底触发重算。
 */

const CLEANUP = new WeakMap<HTMLElement, () => void>()

function update(el: HTMLElement) {
  const max = el.scrollWidth - el.clientWidth
  const scrollable = max > 1
  const x = el.scrollLeft
  el.classList.toggle('xfade--start', scrollable && x > 1)
  el.classList.toggle('xfade--end', scrollable && x < max - 1)
  // 伪元素锚点：绝对定位会随内容滚走，用变量钉回可视区两缘
  el.style.setProperty('--xfade-x', `${x}px`)
  el.style.setProperty('--xfade-rx', `${x + el.clientWidth}px`)
}

export const vScrollFade: Directive<HTMLElement> = {
  mounted(el) {
    el.classList.add('xfade')
    const onScroll = () => update(el)
    // 盒尺寸变化（响应式换行/收起）与子项增删（chips 数量变化）都要重算
    const ro = new ResizeObserver(() => update(el))
    ro.observe(el)
    const mo = new MutationObserver(() => update(el))
    mo.observe(el, { childList: true })
    el.addEventListener('scroll', onScroll, { passive: true })
    requestAnimationFrame(() => update(el))
    CLEANUP.set(el, () => {
      ro.disconnect()
      mo.disconnect()
      el.removeEventListener('scroll', onScroll)
      el.classList.remove('xfade', 'xfade--start', 'xfade--end')
      el.style.removeProperty('--xfade-x')
      el.style.removeProperty('--xfade-rx')
    })
  },
  // 内容渲染后兜底刷一次（挂载帧里子项可能还没铺满）
  updated(el) {
    requestAnimationFrame(() => update(el))
  },
  unmounted(el) {
    CLEANUP.get(el)?.()
    CLEANUP.delete(el)
  },
}

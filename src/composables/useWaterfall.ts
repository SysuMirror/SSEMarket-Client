import type { Ref } from 'vue'
import { onUnmounted, ref, watch } from 'vue'

/**
 * 瀑布流列数：随容器实际宽度自适应（ResizeObserver 驱动）。
 * 以容器而非视口为基准：同一组件被放进窄容器（如个人主页、详情页推荐位）时列数自动收敛。
 */
const DEFAULT_THRESHOLDS: ReadonlyArray<readonly [number, number]> = [[1500, 5], [1120, 4], [800, 3], [640, 2], [0, 1]]

export function useWaterfallColumns(
  rootRef: Ref<HTMLElement | null | undefined>,
  thresholds: ReadonlyArray<readonly [number, number]> = DEFAULT_THRESHOLDS,
) {
  const columnCount = ref(1)
  let observer: ResizeObserver | undefined

  function measure(width: number) {
    // 按容器实际宽度匹配列数阈值（从大到小排列，最后一项为兜底）
    const hit = thresholds.find(([minWidth]) => width >= minWidth) ?? thresholds[thresholds.length - 1]
    columnCount.value = hit ? hit[1] : 1
  }

  watch(
    rootRef,
    (el) => {
      observer?.disconnect()
      observer = undefined
      if (!el)
        return
      measure(el.clientWidth || el.getBoundingClientRect().width)
      observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          if (entry.contentRect.width > 0)
            measure(entry.contentRect.width)
        }
      })
      observer.observe(el)
    },
    { immediate: true },
  )

  onUnmounted(() => observer?.disconnect())

  return columnCount
}

/**
 * 按估算高度把条目依次放进当前最矮的列（顺序贪心）。
 * 纯函数、结果稳定：同样的输入永远得到同样的分布，便于 computed 缓存。
 */
export function distributeIntoColumns<T>(
  items: T[],
  columnCount: number,
  weightOf: (item: T) => number,
): T[][] {
  const cols = Math.max(1, columnCount)
  const columns: T[][] = Array.from({ length: cols }, () => [])
  const heights = Array.from({ length: cols }, () => 0)
  for (const item of items) {
    let shortest = 0
    for (let i = 1; i < cols; i++) {
      if (heights[i] < heights[shortest])
        shortest = i
    }
    columns[shortest].push(item)
    heights[shortest] += weightOf(item)
  }
  return columns
}

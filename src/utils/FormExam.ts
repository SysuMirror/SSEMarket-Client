import { computed, onBeforeUnmount, ref } from 'vue'

/**
 * 发码倒计时（纯 UI 防抖状态，仅控制按钮的禁用与文案，不参与任何请求/校验逻辑）
 * @param duration 倒计时秒数，默认 60
 */
export function useResendCountdown(duration = 60) {
  const remaining = ref(0)
  let timer: ReturnType<typeof setInterval> | null = null

  function stop() {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  function start() {
    stop()
    remaining.value = duration
    timer = setInterval(() => {
      remaining.value -= 1
      if (remaining.value <= 0)
        stop()
    }, 1000)
  }

  // 组件卸载时清理定时器，避免泄漏
  onBeforeUnmount(stop)

  const isCounting = computed(() => remaining.value > 0)

  return { remaining, isCounting, start }
}

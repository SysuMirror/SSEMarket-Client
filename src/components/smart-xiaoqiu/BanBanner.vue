<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Icon } from '@iconify/vue'
import { fetchBanStatus } from '@/api/opsagent/ban'
import { showMsg } from '@/components/MessageBox'

const POLL_MS = 60_000

const banned = ref(false)
const remaining = ref(0)
const reason = ref('')
let pollTimer: ReturnType<typeof setInterval> | null = null
let tickTimer: ReturnType<typeof setInterval> | null = null

function fmt(s: number) {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`
}

function stopTicking() {
  if (tickTimer) {
    clearInterval(tickTimer)
    tickTimer = null
  }
}

function startTicking() {
  stopTicking()
  tickTimer = setInterval(() => {
    remaining.value -= 1
    if (remaining.value <= 0)
      void poll()
  }, 1000)
}

async function poll() {
  try {
    const s = await fetchBanStatus()
    if (s && s.banned && s.remaining > 0) {
      // 以服务端剩余时间为准（纠回本地计时漂移）
      if (!banned.value || Math.abs(s.remaining - remaining.value) > 3)
        remaining.value = s.remaining
      reason.value = s.reason
      banned.value = true
      startTicking()
    }
    else {
      if (banned.value)
        showMsg('封禁已解除，欢迎回来。')
      banned.value = false
      stopTicking()
    }
  }
  catch {
    /* 状态查询失败保持静默，绝不干扰正常使用 */
  }
}

function onBanRefresh() {
  void poll()
}

onMounted(() => {
  void poll()
  pollTimer = setInterval(poll, POLL_MS)
  window.addEventListener('xq:ban-refresh', onBanRefresh)
})

onBeforeUnmount(() => {
  if (pollTimer)
    clearInterval(pollTimer)
  stopTicking()
  window.removeEventListener('xq:ban-refresh', onBanRefresh)
})
</script>

<template>
  <Transition name="ban-banner">
    <div v-if="banned" class="ban-banner" role="status">
      <Icon icon="tabler:gavel" width="16" height="16" class="ban-banner__icon" aria-hidden="true" />
      <span class="ban-banner__text">
        账号封禁中，<span class="ban-banner__count">{{ fmt(remaining) }}</span>后解封，期间无法重新登录
      </span>
      <span v-if="reason" class="ban-banner__reason">原因：{{ reason }}</span>
      <span class="sr-only">账号已封禁，期间无法重新登录，请等待解封</span>
    </div>
  </Transition>
</template>

<style scoped>
/* 封禁状态条：域内流内横幅（贴顶栏下方），不再悬浮遮挡 */
.ban-banner {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  margin: 0 20px 8px;
  padding: 8px 16px;
  border-radius: var(--radius-lg);
  border: 1px solid color-mix(in srgb, var(--color-error) 26%, transparent);
  background: var(--color-error-soft);
  color: var(--color-text-secondary);
  font-size: 12.5px;
  line-height: 1.5;
  text-align: center;
}

.ban-banner__icon {
  flex: none;
  color: var(--color-error);
}

.ban-banner__count {
  color: var(--color-error);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  margin: 0 2px;
}

.ban-banner__reason {
  color: var(--color-text-muted);
}

.ban-banner-enter-active,
.ban-banner-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.ban-banner-enter-from,
.ban-banner-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

@media (max-width: 600px) {
  .ban-banner {
    margin: 0 12px 8px;
  }

  .ban-banner__reason {
    display: none;
  }
}
</style>

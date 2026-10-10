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
  <Teleport to="body">
    <Transition name="ban-banner">
      <div v-if="banned" class="ban-banner xq-teleport" role="status">
        <span class="ban-banner__icon" aria-hidden="true">
          <Icon icon="tabler:gavel" width="15" height="15" />
        </span>
        <span class="ban-banner__text">
          账号封禁中<b class="ban-banner__count">{{ fmt(remaining) }}</b>后解封
        </span>
        <span v-if="reason" class="ban-banner__reason">{{ reason }}</span>
        <span class="sr-only">账号已封禁，期间无法重新登录，请等待解封</span>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* 封禁状态条：悬浮胶囊——钉在全站顶栏下方居中，出现/消失零布局影响 */
.ban-banner {
  position: fixed;
  top: calc(var(--layout-nav-h, 3.5rem) + 10px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 2200;   /* 高于站点顶栏(2100)/底栏(2000)，低于小秋弹窗(2600) */
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: min(92vw, 560px);
  padding: 7px 16px;
  border-radius: var(--radius-full);
  border: 1px solid color-mix(in srgb, var(--color-error) 22%, transparent);
  background: var(--color-card);
  box-shadow: var(--color-card-hover-shadow);
  color: var(--color-text-secondary);
  font-size: 12.5px;
  line-height: 1.5;
  white-space: nowrap;
}

.ban-banner__icon {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: var(--radius-full);
  background: color-mix(in srgb, var(--color-error) 12%, transparent);
  color: var(--color-error);
}

.ban-banner__count {
  margin: 0 3px;
  color: var(--color-error);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.ban-banner__reason {
  flex: none;
  padding-left: 8px;
  border-left: 1px solid var(--color-border);
  color: var(--color-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
}

.ban-banner-enter-active,
.ban-banner-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.ban-banner-enter-from,
.ban-banner-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(-8px);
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
  .ban-banner__reason {
    display: none;
  }
}
</style>

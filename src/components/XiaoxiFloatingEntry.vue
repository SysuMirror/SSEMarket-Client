<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { fetchLetterConfig } from '@/api/letter/letter'
import { useUserStore } from '@/store/userStore'

const { isLogin } = useUserStore()

const entry = ref<HTMLElement | null>(null)
const position = ref<{ x: number, y: number } | null>(null)
const dragging = ref(false)
const style = computed(() => position.value
  ? { left: `${position.value.x}px`, top: `${position.value.y}px`, right: 'auto', bottom: 'auto' }
  : {})
const base = import.meta.env.BASE_URL
const logo = `${base}badges/xiaoxi-postman-2027-1.png`
const storageKey = 'xiaoxi-floating-position-v1'
const dismissedKey = 'xiaoxi-floating-dismissed-until-v2'
const dismissedForMs = 7 * 24 * 60 * 60 * 1000

function dismissedRecently(): boolean {
  try {
    const until = Number(localStorage.getItem(dismissedKey))
    return Number.isFinite(until) && until > Date.now()
  }
  catch {
    return false
  }
}

const hidden = ref(dismissedRecently())
const activityVisible = ref(false)
let activityTimer: ReturnType<typeof setTimeout> | undefined

function clearActivityTimer() {
  if (activityTimer) {
    clearTimeout(activityTimer)
    activityTimer = undefined
  }
}

async function syncActivityVisibility() {
  clearActivityTimer()
  if (!isLogin.value) {
    activityVisible.value = false
    return
  }
  const cfg = await fetchLetterConfig()
  if (!cfg) {
    activityVisible.value = false
    return
  }
  activityVisible.value = cfg.active
  const now = Date.now()
  const startMs = cfg.startTime ? new Date(cfg.startTime).getTime() : Number.NaN
  const endMs = cfg.endTime ? new Date(cfg.endTime).getTime() : Number.NaN
  let delay = 0
  if (cfg.phase === 'upcoming' && Number.isFinite(startMs))
    delay = startMs - now + 1000
  else if (cfg.phase === 'active' && Number.isFinite(endMs))
    delay = endMs - now + 1000
  if (delay > 0 && delay <= 2147483647)
    activityTimer = setTimeout(() => { void syncActivityVisibility() }, Math.max(1000, delay))
}

function dismiss() {
  hidden.value = true
  try {
    localStorage.setItem(dismissedKey, String(Date.now() + dismissedForMs))
  }
  catch { /* Storage may be disabled. */ }
}

let gesture: { id: number, x: number, y: number, left: number, top: number } | null = null
let suppressClick = false
let clickTimer: ReturnType<typeof setTimeout> | undefined

function bounds() {
  const rect = entry.value!.getBoundingClientRect()
  const nav = window.innerWidth <= 768 ? document.querySelector('.bottom-nav')?.getBoundingClientRect() : null
  const rootStyle = getComputedStyle(document.documentElement)
  const bottom = window.innerWidth <= 768
    ? (nav?.height || parseFloat(rootStyle.getPropertyValue('--layout-bottom-nav-h')) || 52)
    : (parseFloat(rootStyle.getPropertyValue('--music-bar-h')) || 0)
  return {
    maxX: Math.max(12, window.innerWidth - rect.width - 12),
    maxY: Math.max(12, window.innerHeight - bottom - rect.height - 14),
  }
}

function clamp(x: number, y: number) {
  const b = bounds()
  return { x: Math.max(12, Math.min(x, b.maxX)), y: Math.max(12, Math.min(y, b.maxY)) }
}

function save() {
  if (!position.value)
    return
  const b = bounds()
  try {
    localStorage.setItem(storageKey, JSON.stringify({
      side: position.value.x < window.innerWidth / 2 ? 'left' : 'right',
      y: position.value.y / Math.max(1, b.maxY),
    }))
  }
  catch { /* Storage may be disabled. */ }
}

function restore() {
  if (!entry.value)
    return
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw)
      return
    const saved = JSON.parse(raw)
    if (!['left', 'right'].includes(saved.side) || !Number.isFinite(saved.y))
      return
    const b = bounds()
    position.value = clamp(saved.side === 'left' ? 12 : b.maxX, saved.y * b.maxY)
  }
  catch { /* Keep default position. */ }
}

function start(event: PointerEvent) {
  if (!event.isPrimary || gesture || (event.pointerType === 'mouse' && event.button !== 0))
    return
  const rect = entry.value!.getBoundingClientRect()
  suppressClick = false
  clearTimeout(clickTimer)
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', finish)
  window.addEventListener('pointercancel', finish)
}

function move(event: PointerEvent) {
  if (!gesture || gesture.id !== event.pointerId)
    return
  const dx = event.clientX - gesture.x
  const dy = event.clientY - gesture.y
  if (!dragging.value && Math.hypot(dx, dy) < 8)
    return
  dragging.value = true
  suppressClick = true
  position.value = clamp(gesture.left + dx, gesture.top + dy)
}

function finish(event: PointerEvent) {
  if (!gesture || gesture.id !== event.pointerId)
    return
  const moved = dragging.value
  gesture = null
  dragging.value = false
  window.removeEventListener('pointermove', move)
  window.removeEventListener('pointerup', finish)
  window.removeEventListener('pointercancel', finish)
  if (moved && position.value) {
    const b = bounds()
    position.value = clamp(position.value.x < (b.maxX + 12) / 2 ? 12 : b.maxX, position.value.y)
    save()
    clickTimer = setTimeout(() => {
      suppressClick = false
    }, 500)
  }
}

function click(event: MouseEvent) {
  if (suppressClick && event.detail !== 0) {
    event.preventDefault()
    event.stopPropagation()
  }
}

function resized() {
  if (position.value)
    restore()
}

// 首屏 userInfo 是异步拉取的，挂载时 isLogin 可能还是 false；登录态恢复后要重新判断活动入口。
watch(isLogin, () => {
  void syncActivityVisibility()
})

onMounted(() => {
  restore()
  window.addEventListener('resize', resized)
  void syncActivityVisibility()
})

onBeforeUnmount(() => {
  clearTimeout(clickTimer)
  clearActivityTimer()
  window.removeEventListener('resize', resized)
  window.removeEventListener('pointermove', move)
  window.removeEventListener('pointerup', finish)
  window.removeEventListener('pointercancel', finish)
})
</script>

<template>
  <div
    v-if="!hidden && activityVisible"
    ref="entry"
    class="xiaoxi-floating-entry"
    :class="{ 'is-dragging': dragging }"
    :style="style"
    @pointerdown="start"
  >
    <RouterLink
      to="/xiaoxi-letter"
      class="xiaoxi-floating-entry__link"
      aria-label="打开小汐有话说 · 2027 新年信箱"
      title="小汐有话说 · 2027 新年信箱"
      @click="click"
      @dragstart.prevent
    >
      <span class="xiaoxi-floating-entry__ball" aria-hidden="true">
        <img :src="logo" alt="" width="44" height="44">
      </span>
      <span class="xiaoxi-floating-entry__copy">
        <strong>小汐信箱</strong>
        <span class="xiaoxi-floating-entry__subtitle">2027 新年信使</span>
      </span>
      <svg class="xiaoxi-floating-entry__arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M7 17 17 7M7 7h10v10" />
      </svg>
    </RouterLink>
    <button
      type="button"
      class="xiaoxi-floating-entry__close"
      aria-label="隐藏小汐信箱入口"
      title="隐藏"
      @pointerdown.stop
      @click.stop="dismiss"
    >
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.xiaoxi-floating-entry {
  position: fixed;
  touch-action: none;
  user-select: none;
  cursor: grab;
  right: max(20px, env(safe-area-inset-right, 0px));
  bottom: calc(var(--music-bar-h, 0px) + 88px + env(safe-area-inset-bottom, 0px));
  z-index: 901;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  padding: 6px 12px 6px 7px;
  box-sizing: border-box;
  border: 1px solid var(--color-border-strong, rgba(71, 85, 105, 0.2));
  border-radius: 30px;
  background: var(--color-ball-bg, #fff);
  color: var(--color-ball-text, var(--accent, #2c3d56));
  box-shadow: var(--color-ball-box-shadow, 0 4px 18px rgba(44, 61, 86, 0.14));
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
  transition: box-shadow 160ms ease;
}

.xiaoxi-floating-entry:hover {
  box-shadow: 0 6px 22px rgba(44, 61, 86, 0.2);
}

.xiaoxi-floating-entry__link {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: inherit;
  text-decoration: none;
}

.xiaoxi-floating-entry__ball {
  animation: xiaoxi-float 3.2s ease-in-out infinite;
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  overflow: hidden;
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  border: 1.5px solid var(--color-border-strong, rgba(71, 85, 105, 0.2));
  flex: 0 0 auto;
}

.xiaoxi-floating-entry__ball img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.xiaoxi-floating-entry__copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  line-height: 1.2;
  text-align: left;
}

.xiaoxi-floating-entry__copy strong {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.xiaoxi-floating-entry__subtitle {
  font-size: 10px;
  opacity: 0.82;
  white-space: nowrap;
}

.xiaoxi-floating-entry__arrow {
  opacity: 0.75;
  flex: 0 0 auto;
}

.xiaoxi-floating-entry__close {
  position: absolute;
  top: -7px;
  right: -7px;
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 2px solid var(--color-ball-bg, #fff);
  border-radius: 50%;
  background: var(--color-text-muted, #94a3b8);
  color: #fff;
  cursor: pointer;
  box-sizing: border-box;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.3);
}

.xiaoxi-floating-entry__close:hover {
  background: var(--color-text-secondary, #475569);
}

.xiaoxi-floating-entry.is-dragging {
  cursor: grabbing;
  transition: none;
}
.xiaoxi-floating-entry.is-dragging .xiaoxi-floating-entry__ball {
  animation: none;
}

@keyframes xiaoxi-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-6px); }
}

@media (prefers-reduced-motion: reduce) {
  .xiaoxi-floating-entry__ball {
    animation: none;
  }
}

@media (max-width: 768px) {
  .xiaoxi-floating-entry {
    right: max(12px, env(safe-area-inset-right, 0px));
    /* 叠在「年度报告」圆形浮窗上方，避免两者在手机右下角重叠 */
    bottom: calc(var(--layout-bottom-nav-h, 56px) + 78px + env(safe-area-inset-bottom, 0px));
    min-height: 50px;
    padding: 5px 10px 5px 6px;
  }
  .xiaoxi-floating-entry__ball {
    width: 36px;
    height: 36px;
  }
  .xiaoxi-floating-entry__subtitle {
    display: none;
  }
}
</style>

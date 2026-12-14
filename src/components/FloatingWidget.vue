<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(defineProps<{
  storageKey: string
  disabled?: boolean
  zIndex?: number
}>(), { disabled: false, zIndex: 150 })

const emit = defineEmits<{ activate: [] }>()

const root = ref<HTMLElement | null>(null)
const position = ref<{ x: number, y: number } | null>(null)
const dragging = ref(false)
const style = computed(() => ({
  zIndex: String(props.zIndex),
  ...(position.value
    ? { left: `${position.value.x}px`, top: `${position.value.y}px`, right: 'auto', bottom: 'auto' }
    : {}),
}))

let gesture: { id: number, x: number, y: number, left: number, top: number } | null = null
let suppressClick = false
let clickTimer: ReturnType<typeof setTimeout> | undefined

function bounds() {
  const rect = root.value!.getBoundingClientRect()
  const nav = window.innerWidth <= 768
    ? (document.querySelector('.nova-mobile-nav') ?? document.querySelector('.bottom-nav'))?.getBoundingClientRect()
    : null
  const rootStyle = getComputedStyle(document.documentElement)
  const bottom = window.innerWidth <= 768
    ? (nav?.height || Number.parseFloat(rootStyle.getPropertyValue('--layout-bottom-nav-h')) || 52)
    : (Number.parseFloat(rootStyle.getPropertyValue('--music-bar-h')) || 0)
  return {
    maxX: Math.max(12, window.innerWidth - rect.width - 12),
    maxY: Math.max(12, window.innerHeight - bottom - rect.height - 14),
  }
}

function clamp(x: number, y: number) {
  const b = bounds()
  return {
    x: Math.max(12, Math.min(x, b.maxX)),
    y: Math.max(12, Math.min(y, b.maxY)),
  }
}

function save() {
  if (!position.value)
    return
  const b = bounds()
  try {
    localStorage.setItem(props.storageKey, JSON.stringify({
      side: position.value.x < window.innerWidth / 2 ? 'left' : 'right',
      y: position.value.y / Math.max(1, b.maxY),
    }))
  }
  catch {
    // Storage may be disabled.
  }
}

function restore() {
  if (!root.value)
    return
  try {
    const raw = localStorage.getItem(props.storageKey)
    if (!raw)
      return
    const saved = JSON.parse(raw) as { side?: string, y?: number }
    if (!['left', 'right'].includes(saved.side || '') || !Number.isFinite(saved.y))
      return
    const b = bounds()
    position.value = clamp(saved.side === 'left' ? 12 : b.maxX, Number(saved.y) * b.maxY)
  }
  catch {
    // Keep default position.
  }
}

function start(event: PointerEvent) {
  if (props.disabled || !event.isPrimary || gesture || (event.pointerType === 'mouse' && event.button !== 0))
    return
  const rect = root.value!.getBoundingClientRect()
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
    }, 350)
  }
}

function onClickCapture(event: MouseEvent) {
  if (suppressClick && event.detail !== 0) {
    event.preventDefault()
    event.stopPropagation()
    return
  }
  emit('activate')
}

function resized() {
  if (position.value)
    restore()
}

onMounted(() => {
  restore()
  window.addEventListener('resize', resized)
})

onBeforeUnmount(() => {
  clearTimeout(clickTimer)
  window.removeEventListener('resize', resized)
  window.removeEventListener('pointermove', move)
  window.removeEventListener('pointerup', finish)
  window.removeEventListener('pointercancel', finish)
})
</script>

<template>
  <div
    ref="root"
    class="floating-widget"
    :class="{ 'is-dragging': dragging }"
    :style="style"
    @pointerdown="start"
    @click.capture="onClickCapture"
  >
    <slot />
  </div>
</template>

<style scoped>
.floating-widget {
  position: fixed;
  z-index: 150;
  touch-action: none;
  user-select: none;
  cursor: grab;
}

.floating-widget.is-dragging {
  cursor: grabbing;
}
</style>

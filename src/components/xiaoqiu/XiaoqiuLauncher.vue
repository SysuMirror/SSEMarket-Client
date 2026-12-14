<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FloatingWidget from '@/components/FloatingWidget.vue'
import { useFeatureFlagStore } from '@/store/featureFlagStore'
import { useXiaoqiuLauncherStore } from '@/store/xiaoqiuLauncherStore'
import '@/assets/xiaoqiu-launcher.css'

const XiaoqiuFloatingView = defineAsyncComponent(() => import('@/views/xiaoqiu/XiaoqiuV2View.vue'))

const route = useRoute()
const router = useRouter()
const features = useFeatureFlagStore()
const launcherPrefs = useXiaoqiuLauncherStore()
const avatarUrl = `${import.meta.env.BASE_URL}xiaoqiu-avatar.webp`

const isPC = ref(window.innerWidth > 768)
const open = ref(false)
const rect = ref({ x: 0, y: 0, w: 390, h: 560 })
const RECT_KEY = 'xq_floating_rect'

const hidden = computed(() =>
  !features.isEnabled('xiaoqiu.enabled')
  || route.path.startsWith('/admin')
  || route.path === '/smart-xiaoqiu'
  // 手机端发帖页不挂入口：悬浮按钮会压住正文输入区的右下角
  || (!isPC.value && route.path === '/post')
  || (isPC.value ? !launcherPrefs.desktopEnabled.value : !launcherPrefs.mobileEnabled.value),
)

const windowStyle = computed(() => ({
  left: `${rect.value.x}px`,
  top: `${rect.value.y}px`,
  width: `${rect.value.w}px`,
  height: `${rect.value.h}px`,
}))

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

function defaultRect() {
  const maxW = Math.max(320, Math.min(520, window.innerWidth - 32, (window.innerHeight - 32) / 1.5))
  const w = Math.min(390, maxW)
  const h = Math.round(w * 1.5)
  return { x: window.innerWidth - w - 24, y: Math.max(16, window.innerHeight - h - 88), w, h }
}

function loadRect() {
  try {
    const raw = localStorage.getItem(RECT_KEY)
    if (raw) {
      const saved = JSON.parse(raw) as { x?: number, y?: number, w?: number, h?: number }
      if ([saved.x, saved.y, saved.w, saved.h].every(value => typeof value === 'number' && Number.isFinite(value))) {
        rect.value = { x: saved.x!, y: saved.y!, w: saved.w!, h: saved.h! }
      }
    }
  }
  catch {
    // ignore invalid saved rect
  }
  if (!rect.value.w || !rect.value.h)
    rect.value = defaultRect()
  normalizeRect()
}

function normalizeRect() {
  const maxW = Math.max(320, Math.min(520, window.innerWidth - 24, (window.innerHeight - 24) / 1.5))
  rect.value.w = clamp(rect.value.w, 320, maxW)
  rect.value.h = Math.round(rect.value.w * 1.5)
  rect.value.x = clamp(rect.value.x, 12, Math.max(12, window.innerWidth - rect.value.w - 12))
  rect.value.y = clamp(rect.value.y, 12, Math.max(12, window.innerHeight - rect.value.h - 12))
}

function saveRect() {
  try {
    localStorage.setItem(RECT_KEY, JSON.stringify(rect.value))
  }
  catch {
    // ignore storage failures
  }
}

function syncViewport() {
  isPC.value = window.innerWidth > 768
  if (!isPC.value)
    open.value = false
  normalizeRect()
}

function activate() {
  if (hidden.value)
    return
  if (!isPC.value) {
    void router.push('/smart-xiaoqiu')
    return
  }
  open.value = !open.value
  if (open.value) {
    normalizeRect()
    saveRect()
  }
}

interface DragState {
  mode: 'move' | 'resize'
  startX: number
  startY: number
  rect: { x: number, y: number, w: number, h: number }
}

let dragState: DragState | null = null

function startDrag(event: PointerEvent) {
  if (!isPC.value || !open.value || event.button !== 0)
    return
  const target = event.target as HTMLElement | null
  if (target?.closest('button, a, input, select, textarea, [contenteditable="true"]'))
    return
  dragState = { mode: 'move', startX: event.clientX, startY: event.clientY, rect: { ...rect.value } }
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', endDrag)
}

function startResize(event: PointerEvent) {
  event.preventDefault()
  event.stopPropagation()
  if (!isPC.value || !open.value)
    return
  dragState = { mode: 'resize', startX: event.clientX, startY: event.clientY, rect: { ...rect.value } }
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', endDrag)
}

function onPointerMove(event: PointerEvent) {
  if (!dragState)
    return
  const dx = event.clientX - dragState.startX
  const dy = event.clientY - dragState.startY
  if (dragState.mode === 'move') {
    rect.value.x = clamp(dragState.rect.x + dx, 12, Math.max(12, window.innerWidth - rect.value.w - 12))
    rect.value.y = clamp(dragState.rect.y + dy, 12, Math.max(12, window.innerHeight - rect.value.h - 12))
  }
  else {
    const maxW = Math.max(320, Math.min(520, window.innerWidth - dragState.rect.x - 12, (window.innerHeight - dragState.rect.y - 12) / 1.5))
    rect.value.w = clamp(dragState.rect.w + dx, 320, maxW)
    rect.value.h = Math.round(rect.value.w * 1.5)
  }
}

function endDrag() {
  dragState = null
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', endDrag)
  saveRect()
}

onMounted(() => {
  loadRect()
  void features.refresh()
  window.addEventListener('resize', syncViewport)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', syncViewport)
  endDrag()
})
</script>

<template>
  <FloatingWidget
    v-if="!hidden"
    storage-key="xq-launcher-position-v1"
    class="xq-launcher-wrap"
    @activate="activate"
  >
    <button class="xq-launcher" type="button" aria-label="打开小秋 AI 对话">
      <span class="xq-launcher__orb">
        <img :src="avatarUrl" alt="">
      </span>
      <span class="xq-launcher__text">
        <b>小秋</b>
        <span>随时问你</span>
      </span>
      <Icon icon="tabler:sparkles" width="14" height="14" />
    </button>
  </FloatingWidget>

  <Teleport to="body">
    <div
      v-if="open && isPC && !hidden"
      class="xq-floating-window"
      :style="windowStyle"
      @pointerdown="startDrag"
    >
      <div class="xq-floating-window__glow" aria-hidden="true" />
      <div class="xq-floating-window__content">
        <XiaoqiuFloatingView floating @close="open = false" />
      </div>
      <button
        type="button"
        class="xq-floating-window__resize"
        aria-label="调整小秋窗口大小"
        title="拖动调整大小"
        @pointerdown="startResize"
      >
        <Icon icon="tabler:arrows-diagonal" width="15" height="15" />
      </button>
    </div>
  </Teleport>
</template>

<style scoped>
.xq-floating-window {
  position: fixed;
  z-index: 2600;
  min-width: 320px;
  min-height: 480px;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, #ff8fd8 32%, #78b7ff 45%, #b49cff);
  border-radius: 18px;
  background: #fff;
  box-shadow:
    0 30px 90px rgba(76, 46, 122, 0.24),
    0 8px 28px rgba(39, 92, 158, 0.18),
    inset 0 0 0 1px rgba(255, 255, 255, 0.65);
}

.xq-floating-window__glow {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: inherit;
  background:
    radial-gradient(circle at 12% 0%, rgba(255, 154, 213, 0.2), transparent 34%),
    radial-gradient(circle at 92% 8%, rgba(125, 185, 255, 0.22), transparent 30%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.7), rgba(246, 239, 255, 0.5));
  pointer-events: none;
}

.xq-floating-window__content {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: inherit;
}

.xq-floating-window__resize {
  position: absolute;
  right: 3px;
  bottom: 3px;
  z-index: 5;
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.72);
  color: #6d5a86;
  cursor: nwse-resize;
  backdrop-filter: blur(8px);
}

.xq-floating-window__resize:hover {
  background: #fff;
  color: #8b5cf6;
}

body.dark-mode .xq-floating-window {
  background: #161b23;
  box-shadow:
    0 30px 90px rgba(0, 0, 0, 0.5),
    0 8px 28px rgba(80, 60, 130, 0.28);
}

body.dark-mode .xq-floating-window__glow {
  background:
    radial-gradient(circle at 12% 0%, rgba(255, 111, 195, 0.12), transparent 34%),
    radial-gradient(circle at 92% 8%, rgba(105, 169, 255, 0.14), transparent 30%);
}

body.dark-mode .xq-floating-window__resize {
  background: rgba(22, 27, 35, 0.8);
  color: #c4b5fd;
}
</style>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { KAOMOJI_GROUPS, KAOMOJI_RECENT_LIMIT, loadKaomojiRecent, saveKaomojiRecent } from './kaomoji'

/**
 * 颜文字插入面板：Teleport 到 body 的悬浮小面板（分组 tab + 网格 + 最近使用）。
 * 由触发按钮锚定定位，上方空间不足翻到下方；点选不关面板（可连续插入），
 * 点击面板外/Esc 关闭。选中经 select 事件交给宿主编辑器插入光标处。
 */

const props = defineProps<{
  open: boolean
  /** 触发按钮元素：锚定与「点外部关闭」的豁免目标 */
  trigger: HTMLElement | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', face: string): void
}>()

const RECENT_KEY_LABEL = '最近'

const recent = ref<string[]>(loadKaomojiRecent())
const activeKey = ref<string>(recent.value.length ? 'recent' : KAOMOJI_GROUPS[0].key)
const panelRef = ref<HTMLElement | null>(null)
const panelStyle = ref<Record<string, string>>({})

/** 打开时刻：打开后短窗内的滚动不收面板（触屏开面板会 blur 收键盘，可能引发一次微滚动） */
let openedAt = 0

const tabs = computed(() => {
  const list = KAOMOJI_GROUPS.map(g => ({ key: g.key, label: g.label }))
  return recent.value.length ? [{ key: 'recent', label: RECENT_KEY_LABEL }, ...list] : list
})

const activeFaces = computed(() => {
  if (activeKey.value === 'recent')
    return recent.value
  return KAOMOJI_GROUPS.find(g => g.key === activeKey.value)?.faces ?? []
})

/** 面板定位：默认悬在触发钮上方（右对齐），上方放不下翻到下方；横向上限内贴右 */
function place() {
  const el = panelRef.value
  const trig = props.trigger
  if (!el || !trig)
    return
  const r = trig.getBoundingClientRect()
  const pw = el.offsetWidth
  const ph = el.offsetHeight
  const vw = window.innerWidth
  const vh = window.innerHeight
  const above = r.top >= ph + 12
  const top = above ? Math.max(8, r.top - ph - 8) : Math.min(vh - ph - 8, r.bottom + 8)
  const left = Math.min(Math.max(8, r.right - pw), vw - pw - 8)
  panelStyle.value = {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
  }
}

watch(() => props.open, (open) => {
  if (!open)
    return
  openedAt = Date.now()
  void nextTick(place)
})

watch(activeKey, () => void nextTick(place))

function pick(face: string) {
  emit('select', face)
  recent.value = [face, ...recent.value.filter(f => f !== face)].slice(0, KAOMOJI_RECENT_LIMIT)
  saveKaomojiRecent(recent.value)
}

function onDocPointerDown(e: PointerEvent) {
  if (!props.open)
    return
  const t = e.target as Node
  if (panelRef.value?.contains(t) || props.trigger?.contains(t))
    return
  // 宿主编辑器（输入框/工具栏）内不算外部：允许「打几个字再点个表情」的往返
  const host = props.trigger?.closest('.md-editor')
  if (host?.contains(t))
    return
  emit('close')
}

function onDocKeydown(e: KeyboardEvent) {
  if (props.open && e.key === 'Escape')
    emit('close')
}

/** 页面滚动即收起（面板锚在流内按钮上，滚动后会悬空）；面板自身网格滚动除外 */
function onDocScroll(e: Event) {
  if (!props.open)
    return
  if (Date.now() - openedAt < 350)
    return
  const t = e.target as Node
  if (panelRef.value?.contains(t))
    return
  emit('close')
}

/** 键盘弹起/收起（视觉视口变化）时重定位，保持贴合锚点 */
function onViewportChange() {
  if (props.open)
    place()
}

watch(() => props.open, (open) => {
  if (open) {
    document.addEventListener('pointerdown', onDocPointerDown, true)
    document.addEventListener('keydown', onDocKeydown, true)
    document.addEventListener('scroll', onDocScroll, true)
    window.addEventListener('resize', onViewportChange)
    window.visualViewport?.addEventListener('resize', onViewportChange)
    window.visualViewport?.addEventListener('scroll', onViewportChange)
  }
  else {
    document.removeEventListener('pointerdown', onDocPointerDown, true)
    document.removeEventListener('keydown', onDocKeydown, true)
    document.removeEventListener('scroll', onDocScroll, true)
    window.removeEventListener('resize', onViewportChange)
    window.visualViewport?.removeEventListener('resize', onViewportChange)
    window.visualViewport?.removeEventListener('scroll', onViewportChange)
  }
}, { immediate: true })

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown, true)
  document.removeEventListener('keydown', onDocKeydown, true)
  document.removeEventListener('scroll', onDocScroll, true)
  window.removeEventListener('resize', onViewportChange)
  window.visualViewport?.removeEventListener('resize', onViewportChange)
  window.visualViewport?.removeEventListener('scroll', onViewportChange)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="kaomoji-pop">
      <div
        v-if="open"
        ref="panelRef"
        class="kaomoji-panel"
        :style="panelStyle"
        role="dialog"
        aria-label="插入颜文字"
      >
        <div class="kaomoji-panel__tabs" role="tablist">
          <button
            v-for="t in tabs"
            :key="t.key"
            type="button"
            role="tab"
            class="kaomoji-panel__tab"
            :class="{ 'kaomoji-panel__tab--active': activeKey === t.key }"
            :aria-selected="activeKey === t.key"
            @click="activeKey = t.key"
          >
            {{ t.label }}
          </button>
        </div>
        <div class="kaomoji-panel__grid">
          <button
            v-for="face in activeFaces"
            :key="face"
            type="button"
            class="kaomoji-panel__face"
            :title="face"
            @click="pick(face)"
          >
            {{ face }}
          </button>
          <p v-if="!activeFaces.length" class="kaomoji-panel__empty">
            还没有最近使用过的表情
          </p>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped lang="scss">
/* 悬浮面板：卡片底 + 描边 + 浮层阴影；z 高于详情弹窗(2600)/播放控件，低于灯箱(9999) */
.kaomoji-panel {
  position: fixed;
  z-index: 3050;
  box-sizing: border-box;
  width: min(328px, calc(100vw - 24px));
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-card);
  box-shadow: var(--shadow-float);
  overflow: hidden;
}

/* 分组 tab 行：横向滑动的小胶囊，两端渐隐提示可滑 */
.kaomoji-panel__tabs {
  position: relative;
  display: flex;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
  padding: 8px 8px 0;

  &::-webkit-scrollbar {
    display: none;
  }

  &::before,
  &::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    z-index: 1;
    width: 14px;
    pointer-events: none;
  }

  &::before {
    left: 0;
    background: linear-gradient(to right, var(--color-card), transparent);
  }

  &::after {
    right: 0;
    background: linear-gradient(to left, var(--color-card), transparent);
  }
}

.kaomoji-panel__tab {
  flex-shrink: 0;
  min-height: 28px;
  margin: 0;
  padding: 0 10px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 500;
  font-family: inherit;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &--active {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 600;
  }
}

/* 表格网格：自适应换行，触控高度 ≥34px */
.kaomoji-panel__grid {
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 2px;
  max-height: 224px;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 8px;
}

.kaomoji-panel__face {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  min-width: 72px;
  max-width: 100%;
  margin: 0;
  padding: 2px 8px;
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text);
  font-size: 15px;
  font-family: inherit;
  line-height: 1.3;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s ease;

  /* 超长颜文字兜底：不出网格，完整内容看 title */
  overflow: hidden;
  text-overflow: ellipsis;

  &:hover {
    background: var(--color-hover);
  }

  &:active {
    background: var(--color-tag-bg);
  }
}

.kaomoji-panel__empty {
  margin: 20px 12px;
  color: var(--color-text-muted);
  font-size: 12.5px;
}

/* 入场：轻上浮淡入 */
.kaomoji-pop-enter-active,
.kaomoji-pop-leave-active {
  transition:
    opacity 0.12s ease,
    transform 0.12s ease;
}

.kaomoji-pop-enter-from,
.kaomoji-pop-leave-to {
  opacity: 0;
  transform: translateY(4px);
}
</style>

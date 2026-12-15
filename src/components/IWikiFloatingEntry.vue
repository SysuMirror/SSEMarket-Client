<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import FloatingWidget from '@/components/FloatingWidget.vue'

const dismissedKey = 'iwiki-floating-dismissed-until-v1'
const dismissedForMs = 24 * 60 * 60 * 1000

function dismissedRecently(): boolean {
  try {
    const until = Number(localStorage.getItem(dismissedKey))
    return Number.isFinite(until) && until > Date.now()
  }
  catch {
    return false
  }
}

const dismissed = ref(dismissedRecently())
const route = useRoute()
/** 手机端发帖页不挂入口：悬浮球会压住正文输入区的左下角 */
const hidden = computed(() => dismissed.value || (window.innerWidth <= 768 && route.path === '/post'))

function dismiss() {
  dismissed.value = true
  try {
    localStorage.setItem(dismissedKey, String(Date.now() + dismissedForMs))
  }
  catch {
    // Storage may be disabled.
  }
}
</script>

<template>
  <FloatingWidget v-if="!hidden" storage-key="iwiki-floating-position-v1" :z-index="900" class="iwiki-floating-entry">
    <a
      class="iwiki-floating-entry__link"
      href="https://ssemarket.cn/iwiki/"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="打开 iWiki 校园知识库（新标签页）"
      title="打开 iWiki 校园知识库"
      @dragstart.prevent
    >
      <span class="iwiki-floating-entry__logo" aria-hidden="true">
        <img src="/iwiki/iwiki-logo.png" alt="" width="28" height="28">
      </span>
      <span class="iwiki-floating-entry__copy">
        <strong>iWiki</strong>
        <span class="iwiki-floating-entry__subtitle">校园知识库</span>
      </span>
      <svg class="iwiki-floating-entry__arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M7 17 17 7M7 7h10v10" />
      </svg>
    </a>
    <button
      type="button"
      class="iwiki-floating-entry__close"
      aria-label="隐藏 iWiki 入口"
      title="隐藏"
      @pointerdown.stop
      @click.stop="dismiss"
    >
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  </FloatingWidget>
</template>

<style scoped>
/* 所有端统一为 56px 图标球：桌面端原先的宽药丸会压住右下角的内容按钮 */
.iwiki-floating-entry {
  right: max(16px, env(safe-area-inset-right, 0px));
  bottom: calc(var(--music-bar-h, 0px) + 84px + env(safe-area-inset-bottom, 0px));
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  min-height: 56px;
  padding: 5px;
  box-sizing: border-box;
  border: 1px solid var(--color-border-strong, rgba(71, 85, 105, 0.2));
  border-radius: 50%;
  background: var(--color-ball-bg, #fff);
  color: var(--color-ball-text, #2c3d56);
  box-shadow: 0 4px 18px rgba(44, 61, 86, 0.14);
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
  transition: box-shadow 160ms ease;
}

.iwiki-floating-entry__link {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

.iwiki-floating-entry__copy,
.iwiki-floating-entry__arrow {
  display: none;
}

.iwiki-floating-entry:hover {
  box-shadow: 0 6px 22px rgba(44, 61, 86, 0.2);
}

.iwiki-floating-entry__link {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: inherit;
  text-decoration: none;
}

.iwiki-floating-entry__close {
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
  box-shadow: 0 1px 4px rgba(44, 61, 86, 0.3);
  -webkit-tap-highlight-color: transparent;
}

/* 透明热区：视觉上是小圆钮，实际可点范围向外扩到 40px 以上；
   只向右上扩，不往入口本体上盖（否则点入口经常变成「关闭」） */
.iwiki-floating-entry__close::after {
  content: '';
  position: absolute;
  inset: -10px -10px 0 0;
}

.iwiki-floating-entry__close:hover {
  background: var(--color-text-secondary, #475569);
}

.iwiki-floating-entry__close:focus-visible {
  outline: 3px solid #3b82f6;
  outline-offset: 2px;
}

.iwiki-floating-entry:focus-visible {
  outline: 3px solid #3b82f6;
  outline-offset: 4px;
}

.iwiki-floating-entry__logo {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex: 0 0 auto;
}

.iwiki-floating-entry__logo img {
  display: block;
  object-fit: contain;
}

.iwiki-floating-entry__copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  line-height: 1.2;
}

.iwiki-floating-entry__copy strong {
  font-size: 14px;
  font-weight: 650;
  letter-spacing: -0.2px;
}

.iwiki-floating-entry__subtitle {
  color: var(--color-text-secondary, #475569);
  font-size: 10px;
}

.iwiki-floating-entry__arrow {
  margin-left: 2px;
  opacity: 0.55;
}

@media (max-width: 768px) {
  .iwiki-floating-entry {
    right: auto;
    bottom: calc(var(--layout-bottom-nav-h, calc(52px + env(safe-area-inset-bottom, 0px))) + 14px);
    left: max(12px, env(safe-area-inset-left, 0px));
  }

  .iwiki-floating-entry {
    width: 44px;
    height: 44px;
    min-height: 44px;
  }

  /* 视觉上收小，实际点按范围仍由 ::after 向外扩到 40px 以上 */
  .iwiki-floating-entry__close {
    top: -8px;
    right: -8px;
    width: 22px;
    height: 22px;
  }

  .iwiki-floating-entry__logo {
    width: 24px;
    height: 24px;
  }

  .iwiki-floating-entry__logo img {
    width: 24px;
    height: 24px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .iwiki-floating-entry {
    transition: none;
  }

  .iwiki-floating-entry:hover {
    transform: none;
  }
}
</style>

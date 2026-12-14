<script setup lang="ts">
import { ref } from 'vue'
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

const hidden = ref(dismissedRecently())

function dismiss() {
  hidden.value = true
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
.iwiki-floating-entry {
  right: max(24px, env(safe-area-inset-right, 0px));
  bottom: calc(var(--music-bar-h, 0px) + 92px + env(safe-area-inset-bottom, 0px));
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  padding: 8px 14px 8px 10px;
  box-sizing: border-box;
  border: 1px solid var(--color-border-strong, rgba(71, 85, 105, 0.2));
  border-radius: 30px;
  background: var(--color-ball-bg, #fff);
  color: var(--color-ball-text, #2c3d56);
  box-shadow: 0 4px 18px rgba(44, 61, 86, 0.14);
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    transform 160ms ease,
    box-shadow 160ms ease;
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
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    width: 56px;
    height: 56px;
    min-height: 56px;
    padding: 5px;
    border-radius: 50%;
  }

  .iwiki-floating-entry__link {
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    width: 100%;
    height: 100%;
  }

  .iwiki-floating-entry__close {
    top: -5px;
    right: -5px;
    width: 18px;
    height: 18px;
  }

  .iwiki-floating-entry__logo {
    width: 24px;
    height: 24px;
  }

  .iwiki-floating-entry__logo img {
    width: 24px;
    height: 24px;
  }

  .iwiki-floating-entry__copy strong {
    font-size: 10px;
  }

  .iwiki-floating-entry__subtitle,
  .iwiki-floating-entry__arrow {
    display: none;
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

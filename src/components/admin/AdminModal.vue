<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps<{
  open: boolean
  title: string
  subtitle?: string
  size?: 'sm' | 'md' | 'lg'
}>()
const emit = defineEmits<{
  close: []
}>()

const panel = ref<HTMLElement | null>(null)
let previousOverflow = ''

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
  }
}

watch(() => props.open, async (open) => {
  if (open) {
    previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeydown)
    await nextTick()
    panel.value?.focus()
  }
  else {
    document.body.style.overflow = previousOverflow
    document.removeEventListener('keydown', onKeydown)
  }
}, { immediate: true })

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  if (props.open)
    document.body.style.overflow = previousOverflow
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="admin-modal-mask"
      role="presentation"
      @mousedown.self="emit('close')"
    >
      <section
        ref="panel"
        class="admin-modal"
        :class="`admin-modal--${size || 'md'}`"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        tabindex="-1"
      >
        <header class="admin-modal__header">
          <div>
            <h2>{{ title }}</h2>
            <p v-if="subtitle">
              {{ subtitle }}
            </p>
          </div>
          <button
            type="button"
            class="admin-btn admin-btn--ghost admin-btn--icon"
            aria-label="关闭"
            @click="emit('close')"
          >
            ×
          </button>
        </header>
        <div class="admin-modal__body">
          <slot />
        </div>
        <footer v-if="$slots.footer" class="admin-modal__footer">
          <slot name="footer" />
        </footer>
      </section>
    </div>
  </Teleport>
</template>

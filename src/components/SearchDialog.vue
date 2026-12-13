<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useSearchHistory } from '@/composables/useSearchHistory'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const router = useRouter()
const { items, addSearchHistory, removeSearchHistory, clearSearchHistory } = useSearchHistory()
const keyword = ref('')
const input = useTemplateRef<HTMLInputElement>('input')

const suggestions = ['软件工程实践', '线性代数', '实习招聘', '食堂测评', '期末资料', '组队']
let previousOverflow = ''

function submit(value = keyword.value) {
  const word = value.trim()
  if (!word)
    return
  addSearchHistory(word)
  emit('close')
  router.push({ path: '/search', query: { sinfo: word } })
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape')
    emit('close')
}

watch(() => props.open, async (open) => {
  if (open) {
    previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    keyword.value = ''
    await nextTick()
    input.value?.focus()
  }
  else {
    document.body.style.overflow = previousOverflow
  }
})

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = previousOverflow
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="search-dialog" role="dialog" aria-modal="true" aria-label="搜索集市" @click.self="emit('close')">
      <section class="search-dialog__panel">
        <form class="search-dialog__box" @submit.prevent="submit()">
          <Icon icon="tabler:search" width="21" height="21" />
          <input
            ref="input"
            v-model="keyword"
            type="search"
            placeholder="搜索帖子、课程、同学…"
            autocomplete="off"
            @keydown.esc="emit('close')"
          >
          <button v-if="keyword" type="button" aria-label="清空" @click="keyword = ''">
            <Icon icon="tabler:x" width="16" height="16" />
          </button>
        </form>

        <div v-if="items.length" class="search-dialog__section">
          <header>
            <span>历史记录</span>
            <button type="button" @click="clearSearchHistory">
              清空
            </button>
          </header>
          <div class="search-dialog__chips">
            <span v-for="item in items" :key="item" class="search-dialog__chip">
              <button type="button" @click="submit(item)">{{ item }}</button>
              <button type="button" aria-label="删除历史" @click="removeSearchHistory(item)">
                <Icon icon="tabler:x" width="11" height="11" />
              </button>
            </span>
          </div>
        </div>

        <div class="search-dialog__section">
          <header><span>猜你想搜</span></header>
          <div class="search-dialog__chips">
            <button
              v-for="item in suggestions"
              :key="item"
              class="search-dialog__chip"
              type="button"
              @click="submit(item)"
            >
              {{ item }}
            </button>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.search-dialog {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: grid;
  place-items: start center;
  padding: 12vh 20px 30px;
  background: rgba(15, 23, 42, 0.34);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  animation: search-dialog-fade 160ms ease both;
}

.search-dialog__panel {
  width: min(620px, 100%);
  overflow: hidden;
  border: 1px solid var(--color-border-strong);
  border-radius: 22px;
  background: var(--color-card);
  box-shadow: 0 30px 90px rgba(15, 23, 42, 0.22);
  animation: search-dialog-rise 200ms cubic-bezier(0.2, 0.7, 0.2, 1) both;
}

.search-dialog__box {
  display: flex;
  min-height: 66px;
  align-items: center;
  gap: 12px;
  padding: 0 20px;
  border-bottom: 1px solid var(--color-border);
  color: var(--color-text-muted);
}

.search-dialog__box:focus-within {
  color: var(--accent);
}

.search-dialog__box input {
  min-width: 0;
  flex: 1;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--color-text);
  font-size: 16px;
}

.search-dialog__box button {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: var(--color-button-bg-secondary);
  color: var(--color-text-muted);
  cursor: pointer;
}

.search-dialog__section {
  padding: 18px 20px 4px;
}

.search-dialog__section header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 700;
}

.search-dialog__section header button {
  border: 0;
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  font-size: 11px;
}

.search-dialog__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-bottom: 16px;
}

.search-dialog__chip {
  display: inline-flex;
  min-height: 32px;
  align-items: center;
  gap: 5px;
  padding: 0 11px;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  background: var(--color-button-bg-secondary);
  color: var(--color-text-secondary);
  font-size: 12px;
}

.search-dialog__chip button {
  display: inline-flex;
  align-items: center;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
}

@keyframes search-dialog-fade {
  from {
    opacity: 0;
  }
}

@keyframes search-dialog-rise {
  from {
    opacity: 0;
    transform: translateY(-10px) scale(0.98);
  }
}

@media (max-width: 600px) {
  .search-dialog {
    padding: 8vh 12px 20px;
  }

  .search-dialog__panel {
    border-radius: 18px;
  }
}
</style>

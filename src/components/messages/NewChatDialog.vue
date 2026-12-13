<script setup lang="ts">
import type { Contact } from '@/composables/useChat'
import type { UserSearchUser } from '@/api/search/searchUsers'
import { Icon } from '@iconify/vue'
import { nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import UserAvatar from '@/components/UserAvatar.vue'
import { searchUsers } from '@/api/search/searchUsers'

defineOptions({ name: 'NewChatDialog' })

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  select: [user: Contact]
}>()

const keyword = ref('')
const results = ref<UserSearchUser[]>([])
const loading = ref(false)
const searchInput = useTemplateRef<HTMLInputElement>('searchInput')
let searchTimer: ReturnType<typeof setTimeout> | undefined
let searchSequence = 0
let previousBodyOverflow = ''

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      previousBodyOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      window.addEventListener('keydown', onKeydown)
      void nextTick(() => searchInput.value?.focus())
      if (keyword.value.trim())
        void runSearch()
      return
    }

    document.body.style.overflow = previousBodyOverflow
    window.removeEventListener('keydown', onKeydown)
  },
)

watch(keyword, () => {
  if (searchTimer)
    clearTimeout(searchTimer)
  searchSequence += 1

  if (!keyword.value.trim()) {
    results.value = []
    loading.value = false
    return
  }

  loading.value = true
  searchTimer = setTimeout(() => {
    void runSearch()
  }, 280)
})

onBeforeUnmount(() => {
  if (searchTimer)
    clearTimeout(searchTimer)
  window.removeEventListener('keydown', onKeydown)
  if (props.modelValue)
    document.body.style.overflow = previousBodyOverflow
})

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
  }
}

function close() {
  emit('update:modelValue', false)
}

async function runSearch() {
  const query = keyword.value.trim()
  const sequence = ++searchSequence
  if (!query) {
    results.value = []
    loading.value = false
    return
  }

  loading.value = true
  const users = await searchUsers(query, 10)
  if (sequence !== searchSequence)
    return
  results.value = users
  loading.value = false
}

function selectUser(user: UserSearchUser) {
  emit('select', {
    userID: user.userID,
    email: '',
    name: user.name,
    avatarURL: user.avatarURL,
    identity: user.identity,
    score: user.score,
    unRead: 0,
    intro: user.intro,
  })
  close()
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      class="new-chat-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-chat-dialog-title"
      @click.self="close"
    >
      <section class="new-chat-dialog__panel">
        <header class="new-chat-dialog__header">
          <div>
            <h2 id="new-chat-dialog-title" class="new-chat-dialog__title">发起私信</h2>
            <p class="new-chat-dialog__subtitle">搜索同学，开始一段新对话</p>
          </div>
          <button type="button" class="new-chat-dialog__close" aria-label="关闭" @click="close">
            <Icon icon="tabler:x" width="21" height="21" aria-hidden="true" />
          </button>
        </header>

        <div class="new-chat-dialog__search">
          <Icon icon="tabler:search" width="18" height="18" aria-hidden="true" />
          <input
            ref="searchInput"
            v-model="keyword"
            type="search"
            aria-label="搜索用户"
            placeholder="搜索用户名或简介"
          >
          <button v-if="keyword" type="button" aria-label="清空搜索" @click="keyword = ''">
            <Icon icon="tabler:x" width="16" height="16" aria-hidden="true" />
          </button>
        </div>

        <div class="lite-scrollbar new-chat-dialog__results">
          <div v-if="loading" class="new-chat-dialog__status">
            <span class="new-chat-dialog__spinner" aria-hidden="true" />
            正在搜索…
          </div>

          <template v-else-if="results.length">
            <button
              v-for="user in results"
              :key="user.userID"
              type="button"
              class="new-chat-dialog__user"
              @click="selectUser(user)"
            >
              <UserAvatar
                class="new-chat-dialog__avatar"
                :src="user.avatarURL"
                :user-id="user.userID"
                no-profile-link
              />
              <span class="new-chat-dialog__user-body">
                <span class="new-chat-dialog__user-name">{{ user.name }}</span>
                <span v-if="user.intro" class="new-chat-dialog__user-intro">{{ user.intro }}</span>
                <span v-else class="new-chat-dialog__user-intro">查看并发起私信</span>
              </span>
              <Icon icon="tabler:chevron-right" class="new-chat-dialog__user-arrow" width="18" height="18" aria-hidden="true" />
            </button>
          </template>

          <div v-else-if="keyword.trim()" class="new-chat-dialog__status new-chat-dialog__status--empty">
            <Icon icon="tabler:user-search" width="32" height="32" aria-hidden="true" />
            <p>没有找到相关同学</p>
            <span>换个用户名或简介关键词试试</span>
          </div>

          <div v-else class="new-chat-dialog__status new-chat-dialog__status--empty">
            <Icon icon="tabler:user-plus" width="32" height="32" aria-hidden="true" />
            <p>搜索想要联系的同学</p>
            <span>输入用户名或简介即可查找</span>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.new-chat-dialog {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(10, 15, 25, 0.42);
  backdrop-filter: blur(3px);
}

.new-chat-dialog__panel {
  display: flex;
  width: min(440px, 100%);
  max-height: min(620px, calc(100dvh - 48px));
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--chat-border);
  border-radius: 20px;
  background: var(--color-card);
  box-shadow: 0 24px 80px rgba(10, 15, 25, 0.22);
}

.new-chat-dialog__header {
  display: flex;
  flex-shrink: 0;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 22px 22px 14px;
}

.new-chat-dialog__title {
  margin: 0;
  color: var(--chat-text);
  font-size: 19px;
  font-weight: 700;
  line-height: 1.3;
}

.new-chat-dialog__subtitle {
  margin: 5px 0 0;
  color: var(--chat-text-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.new-chat-dialog__close {
  display: grid;
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--chat-text-secondary);
  cursor: pointer;

  &:hover {
    background: var(--color-hover);
    color: var(--chat-text);
  }
}

.new-chat-dialog__search {
  display: flex;
  min-height: 44px;
  flex-shrink: 0;
  align-items: center;
  gap: 9px;
  margin: 0 22px 12px;
  padding: 0 12px;
  border: 1px solid var(--chat-border-strong);
  border-radius: var(--radius-full);
  background: var(--chat-bg-main);
  color: var(--chat-text-tips);

  &:focus-within {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }
}

.new-chat-dialog__search input {
  width: 100%;
  min-width: 0;
  flex: 1;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--chat-text);
  font: inherit;
  font-size: 14px;

  &::placeholder {
    color: var(--chat-text-tips);
  }

  &::-webkit-search-cancel-button {
    display: none;
  }
}

.new-chat-dialog__search button {
  display: grid;
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--chat-text-secondary);
  cursor: pointer;
}

.new-chat-dialog__results {
  min-height: 180px;
  overflow-y: auto;
  padding: 0 12px 14px;
}

.new-chat-dialog__user {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 12px;
  padding: 11px 10px;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: var(--chat-bg-highlight);
  }
}

.new-chat-dialog__avatar.user {
  --userImage: 44px;
  width: 44px;
  min-width: 44px;
  flex: 0 0 44px;
}

.new-chat-dialog__user-body {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 4px;
}

.new-chat-dialog__user-name {
  overflow: hidden;
  color: var(--chat-text);
  font-size: 14px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.new-chat-dialog__user-intro {
  overflow: hidden;
  color: var(--chat-text-secondary);
  font-size: 12px;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.new-chat-dialog__user-arrow {
  flex-shrink: 0;
  color: var(--chat-text-tips);
}

.new-chat-dialog__status {
  display: flex;
  min-height: 220px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 8px;
  color: var(--chat-text-tips);
  font-size: 13px;
  text-align: center;

  p {
    margin: 4px 0 0;
    color: var(--chat-text-secondary);
    font-size: 14px;
    font-weight: 600;
  }

  > span:last-child:not(.new-chat-dialog__spinner) {
    font-size: 12px;
  }
}

.new-chat-dialog__spinner {
  width: 22px;
  height: 22px;
  border: 2px solid var(--chat-border-strong);
  border-top-color: var(--accent);
  border-radius: var(--radius-full);
  animation: new-chat-spin 700ms linear infinite;
}

.lite-scrollbar {
  scrollbar-color: var(--chat-border-strong) transparent;
  scrollbar-width: thin;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-thumb {
    border-radius: var(--radius-full);
    background: var(--chat-border-strong);
  }
}

@keyframes new-chat-spin {
  to {
    transform: rotate(360deg);
  }
}

@media screen and (max-width: 768px) {
  .new-chat-dialog {
    align-items: flex-end;
    padding: 0;
  }

  .new-chat-dialog__panel {
    width: 100%;
    max-height: 82dvh;
    border-right: 0;
    border-bottom: 0;
    border-left: 0;
    border-radius: 20px 20px 0 0;
  }

  .new-chat-dialog__header {
    padding: calc(20px + env(safe-area-inset-top, 0px)) 18px 14px;
  }

  .new-chat-dialog__search {
    min-height: 46px;
    margin-right: 18px;
    margin-left: 18px;
  }

  .new-chat-dialog__search input {
    font-size: 16px;
  }

  .new-chat-dialog__results {
    padding-bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  }
}
</style>

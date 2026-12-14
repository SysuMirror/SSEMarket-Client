<script setup lang="ts">
import type { Contact } from '@/composables/useChat'
import { Icon } from '@iconify/vue'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import UserAvatar from '@/components/UserAvatar.vue'
import {
  contactDisplayAvatar,
  contactDisplayName,
  contactProfileBlocked,
} from '@/utils/chatAnonymous'

defineOptions({ name: 'ConversationList' })

const props = defineProps<{
  contacts: Contact[]
  activeConversationKey: string
  unreadChat: number
}>()

const emit = defineEmits<{
  select: [contact: Contact]
  add: []
  notices: []
}>()

const searchOpen = ref(false)
const searchQuery = ref('')
const searchInput = useTemplateRef<HTMLInputElement>('searchInput')

const filteredContacts = computed(() => {
  const keyword = searchQuery.value.trim().toLocaleLowerCase()
  if (!keyword)
    return props.contacts

  return props.contacts.filter((contact) => {
    const name = contactDisplayName(contact).toLocaleLowerCase()
    const preview = (contact.lastMessagePreview || contact.intro || '').toLocaleLowerCase()
    return name.includes(keyword) || preview.includes(keyword)
  })
})

const hasConversations = computed(() => props.contacts.length > 0)
const isSearching = computed(() => searchQuery.value.trim().length > 0)

watch(searchOpen, async (open) => {
  if (!open)
    return
  await nextTick()
  searchInput.value?.focus()
})

function toggleSearch() {
  if (searchOpen.value) {
    searchOpen.value = false
    searchQuery.value = ''
    return
  }
  searchOpen.value = true
}

function closeSearch() {
  searchOpen.value = false
  searchQuery.value = ''
}

function isActive(contact: Contact) {
  if (props.activeConversationKey && contact.conversationKey)
    return props.activeConversationKey === contact.conversationKey
  return false
}

function formatContactTime(value?: string) {
  if (!value)
    return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime()))
    return ''

  const now = new Date()
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
  }

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (date.toDateString() === yesterday.toDateString())
    return '昨天'

  if (date.getFullYear() === now.getFullYear()) {
    return `${date.getMonth() + 1}/${date.getDate()}`
  }
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`
}
</script>

<template>
  <aside class="conversation-pane" aria-label="私信会话列表">
    <header class="conversation-header">
      <div class="conversation-header__title">
        <span class="conversation-header__desktop-title">会话</span>
        <span class="conversation-header__mobile-title">消息</span>
        <span v-if="unreadChat > 0" class="conversation-header__badge">
          {{ unreadChat > 99 ? '99+' : unreadChat }}
        </span>
      </div>
      <div class="conversation-header__actions">
        <button
          type="button"
          class="conversation-header__action"
          :class="{ 'conversation-header__action--active': searchOpen }"
          aria-label="搜索会话"
          :aria-expanded="searchOpen"
          title="搜索会话"
          @click="toggleSearch"
        >
          <Icon icon="tabler:search" width="20" height="20" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="conversation-header__action"
          aria-label="发起新私信"
          title="发起新私信"
          @click="emit('add')"
        >
          <Icon icon="tabler:square-plus" width="21" height="21" aria-hidden="true" />
        </button>
      </div>
    </header>

    <div v-if="searchOpen" class="conversation-search">
      <Icon icon="tabler:search" class="conversation-search__icon" width="17" height="17" aria-hidden="true" />
      <input
        ref="searchInput"
        v-model="searchQuery"
        type="search"
        aria-label="搜索会话名称或消息"
        placeholder="搜索会话或消息"
        @keydown.esc.prevent="closeSearch"
      >
      <button
        v-if="searchQuery"
        type="button"
        class="conversation-search__clear"
        aria-label="清空搜索"
        @click="searchQuery = ''"
      >
        <Icon icon="tabler:x" width="15" height="15" aria-hidden="true" />
      </button>
    </div>

    <div class="conversation-shortcuts" aria-label="互动通知快捷入口">
      <button type="button" class="conversation-shortcut" @click="emit('notices')">
        <span class="conversation-shortcut__icon conversation-shortcut__icon--like">
          <Icon icon="tabler:heart" width="23" height="23" aria-hidden="true" />
        </span>
        <span>赞和收藏</span>
      </button>
      <button type="button" class="conversation-shortcut" @click="emit('notices')">
        <span class="conversation-shortcut__icon conversation-shortcut__icon--follow">
          <Icon icon="tabler:user-plus" width="23" height="23" aria-hidden="true" />
        </span>
        <span>新增关注</span>
      </button>
      <button type="button" class="conversation-shortcut" @click="emit('notices')">
        <span class="conversation-shortcut__icon conversation-shortcut__icon--comment">
          <Icon icon="tabler:message-circle-2" width="23" height="23" aria-hidden="true" />
        </span>
        <span>评论和@</span>
      </button>
    </div>

    <div class="lite-scrollbar conversation-list">
      <template v-if="hasConversations">
        <button
          v-for="contact in filteredContacts"
          :key="contact.conversationKey || `${contact.userID}-${Boolean(contact.threadAnonymous)}`"
          type="button"
          class="conversation-row"
          :class="{
            'conversation-row--active': isActive(contact),
            'conversation-row--masked': contact.peerMasked,
          }"
          :aria-current="isActive(contact) ? 'true' : undefined"
          @click="emit('select', contact)"
        >
          <span class="conversation-row__avatar-wrap">
            <UserAvatar
              class="conversation-row__avatar"
              :src="contactDisplayAvatar(contact)"
              :user-id="contactProfileBlocked(contact) ? 0 : contact.userID"
              no-profile-link
            />
            <span v-if="contact.peerMasked" class="conversation-row__anonymous-dot" aria-hidden="true" />
          </span>

          <span class="conversation-row__body">
            <span class="conversation-row__top">
              <span class="conversation-row__name">{{ contactDisplayName(contact) }}</span>
              <time v-if="contact.lastMessageAt" class="conversation-row__time" :datetime="contact.lastMessageAt">
                {{ formatContactTime(contact.lastMessageAt) }}
              </time>
            </span>
            <span class="conversation-row__preview">
              {{ contact.lastMessagePreview || contact.intro || '开始聊天吧' }}
            </span>
          </span>

          <span v-if="contact.unRead > 0" class="conversation-row__badge" aria-label="未读消息">
            {{ contact.unRead > 99 ? '99+' : contact.unRead }}
          </span>
        </button>

        <div v-if="!filteredContacts.length" class="conversation-list__empty">
          <Icon icon="tabler:search" width="30" height="30" aria-hidden="true" />
          <p>没有找到相关会话</p>
          <span>试试搜索昵称或消息内容</span>
        </div>
        <div v-else class="conversation-list__end">已显示全部会话</div>
      </template>

      <div v-else class="conversation-list__empty conversation-list__empty--initial">
        <span class="conversation-list__empty-icon">
          <Icon icon="tabler:messages" width="32" height="32" aria-hidden="true" />
        </span>
        <p>{{ isSearching ? '没有找到相关会话' : '还没有私信' }}</p>
        <span>{{ isSearching ? '换个关键词试试' : '点击右上角 +，向同学发起私信' }}</span>
        <button v-if="!isSearching" type="button" class="conversation-list__empty-action" @click="emit('add')">
          发起私信
        </button>
      </div>
    </div>
  </aside>
</template>

<style scoped lang="scss">
.conversation-pane {
  display: flex;
  width: 360px;
  min-width: 0;
  min-height: 0;
  flex: 0 0 360px;
  flex-direction: column;
  overflow: hidden;
  border-right: 1px solid var(--chat-border);
  background: var(--color-card);
}

.conversation-header {
  display: flex;
  min-height: 64px;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 18px;
  border-bottom: 1px solid var(--chat-border);
}

.conversation-header__title {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
  color: var(--chat-text);
  font-size: 16px;
  font-weight: 700;
}

.conversation-header__mobile-title,
.conversation-shortcuts {
  display: none;
}

.conversation-header__badge {
  min-width: 19px;
  padding: 1px 6px;
  border-radius: var(--radius-full);
  background: var(--color-unread-bg);
  color: var(--color-unread-text);
  font-size: 11px;
  font-weight: 700;
  line-height: 17px;
  text-align: center;
}

.conversation-header__actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
}

.conversation-header__action {
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--chat-text);
  cursor: pointer;
  transition: background 150ms ease, color 150ms ease;
  -webkit-tap-highlight-color: transparent;

  &:hover,
  &--active {
    background: var(--color-hover);
    color: var(--accent);
  }

  &:active {
    background: var(--color-active);
  }
}

.conversation-search {
  display: flex;
  min-height: 42px;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
  margin: 10px 14px 2px;
  padding: 0 11px;
  border: 1px solid var(--chat-border-strong);
  border-radius: var(--radius-full);
  background: var(--chat-bg-main);
  color: var(--chat-text-tips);

  &:focus-within {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }
}

.conversation-search__icon {
  flex-shrink: 0;
}

.conversation-search input {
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

.conversation-search__clear {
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

.conversation-list {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 6px 8px 16px;
}

.conversation-row {
  position: relative;
  display: flex;
  width: 100%;
  min-height: 78px;
  align-items: center;
  gap: 12px;
  padding: 12px 10px;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 140ms ease;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    background: var(--chat-bg-highlight);
  }

  &:active {
    background: var(--color-active);
  }

  &--active,
  &--active:hover {
    background: var(--chat-bg-highlight);
  }
}

.conversation-row__avatar-wrap {
  position: relative;
  display: block;
  width: 48px;
  height: 48px;
  flex: 0 0 48px;
}

.conversation-row__avatar.user {
  --userImage: 48px;
  width: 48px;
  min-width: 48px;
}

.conversation-row__anonymous-dot {
  position: absolute;
  right: -1px;
  bottom: 0;
  width: 12px;
  height: 12px;
  border: 2px solid var(--color-card);
  border-radius: var(--radius-full);
  background: var(--chat-text-tips);
}

.conversation-row__body {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 5px;
}

.conversation-row__top {
  display: flex;
  min-width: 0;
  align-items: baseline;
  gap: 10px;
}

.conversation-row__name {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  color: var(--chat-text);
  font-size: 15px;
  font-weight: 650;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.conversation-row--masked .conversation-row__name {
  color: var(--chat-text-secondary);
}

.conversation-row__time {
  flex-shrink: 0;
  color: var(--chat-text-tips);
  font-size: 11px;
  line-height: 1.2;
  white-space: nowrap;
}

.conversation-row__preview {
  overflow: hidden;
  color: var(--chat-text-secondary);
  font-size: 13px;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.conversation-row__badge {
  display: grid;
  min-width: 19px;
  height: 19px;
  flex: 0 0 auto;
  place-items: center;
  align-self: center;
  padding: 0 5px;
  border-radius: var(--radius-full);
  background: var(--color-unread-bg);
  color: var(--color-unread-text);
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
}

.conversation-list__empty {
  display: flex;
  min-height: 220px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  padding: 28px 18px;
  color: var(--chat-text-tips);
  text-align: center;

  > svg {
    margin-bottom: 12px;
    opacity: 0.65;
  }

  p {
    margin: 0 0 5px;
    color: var(--chat-text-secondary);
    font-size: 14px;
    font-weight: 600;
  }

  > span:not(.conversation-list__empty-icon) {
    max-width: 230px;
    font-size: 12px;
    line-height: 1.6;
  }
}

.conversation-list__empty-icon {
  display: grid;
  width: 58px;
  height: 58px;
  margin-bottom: 14px;
  place-items: center;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--chat-text-secondary);
}

.conversation-list__empty-action {
  flex-shrink: 0;
  margin-top: 16px;
  padding: 7px 16px;
  white-space: nowrap;
  border: 1px solid var(--chat-border-strong);
  border-radius: var(--radius-full);
  background: var(--color-card);
  color: var(--accent);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
}

.conversation-list__end {
  padding: 16px 0 4px;
  color: var(--chat-text-tips);
  font-size: 11px;
  text-align: center;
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

  &::-webkit-scrollbar-track {
    background: transparent;
  }
}

@media screen and (max-width: 768px) {
  .conversation-pane {
    width: 100%;
    flex: 1 1 auto;
    border-right: 0;
    background: transparent;
  }

  .conversation-header {
    min-height: 58px;
    padding: 0 16px;
    border-bottom: 0;
    background: var(--color-card);
  }

  .conversation-header__desktop-title {
    display: none;
  }

  .conversation-header__mobile-title {
    display: inline;
    font-size: 22px;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  .conversation-header__action {
    width: 40px;
    height: 40px;
  }

  .conversation-search {
    min-height: 44px;
    margin: 2px 16px 10px;
    background: var(--color-card);

    input {
      font-size: 16px;
    }
  }

  .conversation-shortcuts {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    padding: 10px 16px 18px;
    background: var(--color-card);
  }

  .conversation-shortcut {
    display: flex;
    min-width: 0;
    align-items: center;
    flex-direction: column;
    gap: 8px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--chat-text);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:active .conversation-shortcut__icon {
      transform: scale(0.96);
    }
  }

  .conversation-shortcut__icon {
    display: grid;
    width: 50px;
    height: 50px;
    place-items: center;
    border-radius: var(--radius-full);
    transition: transform 120ms ease, background 150ms ease;

    &--like {
      background: color-mix(in srgb, #ff2442 10%, var(--color-card));
      color: #ff2442;
    }

    &--follow {
      background: color-mix(in srgb, #2f7cf6 10%, var(--color-card));
      color: #2f7cf6;
    }

    &--comment {
      background: color-mix(in srgb, #f5a623 12%, var(--color-card));
      color: #d98b0b;
    }
  }

  .conversation-list {
    overflow: visible;
    padding: 0 8px 20px;
    background: var(--color-card);
  }

  .conversation-row {
    min-height: 80px;
    gap: 13px;
    padding: 13px 10px;
    border-radius: var(--radius-lg);
  }

  .conversation-row__avatar-wrap,
  .conversation-row__avatar.user {
    --userImage: 52px;
    width: 52px;
    min-width: 52px;
    flex-basis: 52px;
  }

  .conversation-row__name {
    font-size: 15px;
  }

  .conversation-row__preview {
    font-size: 13px;
  }

  .conversation-list__end {
    padding-bottom: calc(18px + env(safe-area-inset-bottom, 0px));
  }
}
</style>

<script setup lang="ts">
import type { ConversationSummary } from '@/api/opsagent/conversation'
import { Icon } from '@iconify/vue'
import { ref } from 'vue'

defineProps<{
  conversations: ConversationSummary[]
  activeId: string
  loading: boolean
  userName: string
  userAvatar: string
}>()

const emit = defineEmits<{
  (e: 'new'): void
  (e: 'switch', id: string): void
  (e: 'rename', id: string, title: string): void
  (e: 'remove', id: string): void
  (e: 'close'): void
}>()

const editingId = ref('')
const editingTitle = ref('')
const avatarUrl = `${import.meta.env.BASE_URL}xiaoqiu-avatar.webp`

function beginRename(item: ConversationSummary) {
  editingId.value = item.session_id
  editingTitle.value = item.title
}

function commitRename() {
  if (!editingId.value)
    return
  const title = editingTitle.value.trim()
  if (title)
    emit('rename', editingId.value, title)
  editingId.value = ''
  editingTitle.value = ''
}
</script>

<template>
  <aside class="xq-sidebar">
    <div class="xq-sidebar__head">
      <span class="xq-avatar">
        <img :src="avatarUrl" alt="小秋">
      </span>
      <div class="xq-brand">
        <b>小秋</b>
        <span>XIAOQIU · AI</span>
      </div>
      <button class="xq-icon-btn" type="button" aria-label="关闭会话列表" @click="emit('close')">
        <Icon icon="tabler:layout-sidebar-left-collapse" width="19" height="19" />
      </button>
    </div>

    <button class="xq-new-chat" type="button" @click="emit('new')">
      <Icon icon="tabler:plus" width="17" height="17" />
      开启新对话
    </button>

    <div class="xq-conversations">
      <div class="xq-conversations__label">
        最近对话
      </div>
      <div v-if="loading && !conversations.length" class="xq-conversations__label">
        正在加载…
      </div>
      <div v-else-if="!conversations.length" class="xq-conversations__label">
        还没有历史对话
      </div>
      <div
        v-for="item in conversations"
        :key="item.session_id"
        class="xq-conversation"
        :class="{ 'xq-conversation--active': item.session_id === activeId }"
        @click="emit('switch', item.session_id)"
      >
        <Icon icon="tabler:message-circle" width="15" height="15" />
        <input
          v-if="editingId === item.session_id"
          v-model="editingTitle"
          class="xq-conversation__title"
          autofocus
          @click.stop
          @keyup.enter="commitRename"
          @keyup.esc="editingId = ''"
          @blur="commitRename"
        >
        <span v-else class="xq-conversation__title">{{ item.title || '新对话' }}</span>
        <div v-if="editingId !== item.session_id" class="xq-conversation__actions" @click.stop>
          <button class="xq-icon-btn" type="button" aria-label="重命名对话" @click="beginRename(item)">
            <Icon icon="tabler:edit" width="13" height="13" />
          </button>
          <button class="xq-icon-btn" type="button" aria-label="删除对话" @click="emit('remove', item.session_id)">
            <Icon icon="tabler:trash" width="13" height="13" />
          </button>
        </div>
      </div>
    </div>

    <div class="xq-sidebar__foot">
      <span class="xq-avatar xq-avatar--sm">
        <img v-if="userAvatar" :src="userAvatar" alt="">
        <span v-else>{{ userName.slice(0, 1) || '同' }}</span>
      </span>
      <div class="xq-sidebar__user">
        <b>{{ userName || '集市同学' }}</b>
        <span>小秋会记住你的偏好</span>
      </div>
      <button class="xq-icon-btn" type="button" aria-label="关闭会话列表" @click="emit('close')">
        <Icon icon="tabler:x" width="17" height="17" />
      </button>
    </div>
  </aside>
</template>

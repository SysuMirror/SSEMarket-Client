<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import NoticePanel from '@/components/messages/NoticePanel.vue'
import { useChat } from '@/composables/useChat'
import { useNoticeStore } from '@/store/noticeStore'
import ChatView from '@/views/ChatView.vue'

defineOptions({ name: 'MessagesView' })

type MessageTab = 'notice' | 'chat'

const route = useRoute()
const router = useRouter()
const { noticeNum } = useNoticeStore()
const { chatNum } = useChat()

const activeTab = computed<MessageTab>(() => (
  route.query.tab === 'notice' ? 'notice' : 'chat'
))

const unreadNotice = computed(() => noticeNum.unreadTotalNum || 0)
const unreadChat = computed(() => chatNum.value || 0)
const totalUnread = computed(() => unreadNotice.value + unreadChat.value)

function switchTab(tab: MessageTab) {
  if (activeTab.value === tab)
    return
  const query: Record<string, string> = { tab }
  if (tab === 'chat' && route.query.user)
    query.user = String(route.query.user)
  router.replace({ path: '/messages', query })
}

watch(
  () => route.query.tab,
  (tab) => {
    if (tab && tab !== 'notice' && tab !== 'chat')
      router.replace({ path: '/messages', query: { tab: 'notice' } })
  },
  { immediate: true },
)
</script>

<template>
  <div class="msg-hub">
    <header class="msg-hub__head">
      <div class="msg-hub__head-row">
        <div class="msg-hub__title-row">
          <h1 class="msg-hub__title">
            消息
          </h1>
          <span v-if="totalUnread > 0" class="msg-hub__total-badge">
            {{ totalUnread > 99 ? '99+' : totalUnread }}
          </span>
        </div>
        <div class="msg-hub__actions">
          <button type="button" aria-label="搜索消息">
            <Icon icon="tabler:search" width="20" height="20" />
          </button>
          <button type="button" aria-label="发起会话">
            <Icon icon="tabler:plus" width="20" height="20" />
          </button>
        </div>
      </div>

      <div class="msg-quick">
        <button type="button" @click="switchTab('notice')">
          <span class="msg-quick__icon msg-quick__icon--like"><Icon icon="tabler:heart-filled" width="22" height="22" /></span>
          <span>赞和收藏</span>
        </button>
        <button type="button" @click="switchTab('notice')">
          <span class="msg-quick__icon msg-quick__icon--follow"><Icon icon="tabler:user-plus" width="22" height="22" /></span>
          <span>新增关注</span>
        </button>
        <button type="button" @click="switchTab('notice')">
          <span class="msg-quick__icon msg-quick__icon--comment"><Icon icon="tabler:message-circle" width="22" height="22" /></span>
          <span>评论和@</span>
        </button>
      </div>

      <div class="msg-hub__tabs" role="tablist" aria-label="消息类型">
        <button
          type="button"
          role="tab"
          class="msg-hub__tab"
          :class="{ 'msg-hub__tab--active': activeTab === 'notice' }"
          :aria-selected="activeTab === 'notice'"
          @click="switchTab('notice')"
        >
          互动通知
          <span v-if="unreadNotice > 0" class="msg-hub__tab-badge">{{ unreadNotice > 99 ? '99+' : unreadNotice }}</span>
        </button>
        <button
          type="button"
          role="tab"
          class="msg-hub__tab"
          :class="{ 'msg-hub__tab--active': activeTab === 'chat' }"
          :aria-selected="activeTab === 'chat'"
          @click="switchTab('chat')"
        >
          私信
          <span v-if="unreadChat > 0" class="msg-hub__tab-badge">{{ unreadChat > 99 ? '99+' : unreadChat }}</span>
        </button>
      </div>
    </header>

    <div class="msg-hub__body">
      <div v-show="activeTab === 'notice'" class="msg-hub__panel msg-hub__panel--notice">
        <NoticePanel />
      </div>
      <div v-show="activeTab === 'chat'" class="msg-hub__panel msg-hub__panel--chat">
        <ChatView embedded />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.msg-hub {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  height: 100%;
  min-height: 0;
  color: var(--chat-text);
  box-sizing: border-box;
}

.msg-hub__head {
  flex-shrink: 0;
  padding: 8px 12px 10px;
  border-bottom: 1px solid var(--chat-border);
  background: var(--chat-bg-highlight);
}

.msg-hub__head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.msg-hub__title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
}

.msg-hub__title-icon {
  flex-shrink: 0;
  color: var(--chat-accent);
}

.msg-hub__title-text {
  flex: 1;
  min-width: 0;
}

.msg-hub__title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.25;
}

.msg-hub__subtitle {
  margin: 4px 0 0;
  font-size: 0.8125rem;
  color: var(--chat-text-secondary);
}

.msg-hub__total-badge {
  flex-shrink: 0;
  min-width: 22px;
  height: 22px;
  padding: 0 7px;
  font-size: 12px;
  font-weight: 700;
  line-height: 22px;
  text-align: center;
  color: #fff;
  background: #ef4444;
  border-radius: 999px;
}

.msg-hub__tabs {
  display: flex;
  flex-shrink: 0;
  gap: 6px;
}

.msg-hub__tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 8px 12px;
  white-space: nowrap;
  border: 1px solid var(--chat-border);
  border-radius: 12px;
  background: var(--chat-bg-main);
  color: var(--chat-text-secondary);
  font-size: 14px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  transition:
    background 0.15s ease,
    border-color 0.15s ease,
    color 0.15s ease,
    box-shadow 0.15s ease;

  &--active {
    background: var(--chat-bg-elevated);
    border-color: var(--chat-accent);
    color: var(--chat-accent);
    box-shadow: 0 1px 3px rgba(0, 120, 212, 0.12);
  }

  &:not(&--active):hover {
    border-color: var(--chat-border-strong);
    color: var(--chat-text);
  }
}

.msg-hub__tab-badge {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
  color: var(--chat-unread-text);
  background: var(--chat-unread-bg);
  border-radius: 999px;
}

.msg-hub__body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.msg-hub__panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.msg-hub__panel--notice {
  background: var(--chat-bg-main);
}

.msg-hub__panel--chat {
  background: var(--chat-bg-main);
}

@media screen and (min-width: 769px) {
  .msg-hub__head {
    padding: 12px 16px 12px;
    border-radius: 16px 16px 0 0;
    border: 1px solid var(--chat-border);
    border-bottom: none;
  }

  .msg-hub__body {
    border: 1px solid var(--chat-border);
    border-top: none;
    border-radius: 0 0 16px 16px;
    background: var(--chat-bg-highlight);
  }
}

@media screen and (max-width: 768px) {
  .msg-hub {
    max-width: none;
  }

  .msg-hub__head {
    padding: 6px 10px 8px;
  }

  .msg-hub__head-row {
    gap: 8px;
  }

  .msg-hub__subtitle {
    display: none;
  }

  .msg-hub__tab {
    padding: 7px 10px;
  }

  .msg-hub__tab span:not(.msg-hub__tab-badge) {
    font-size: 13px;
  }
}

/* Xiaohongshu-style message center. */
.msg-hub {
  max-width: none;
  background: transparent;
}

.msg-hub__head {
  padding: 18px 22px 0;
  border: 0;
  background: transparent;
}

.msg-hub__head-row {
  min-height: 42px;
}

.msg-hub__title {
  font-size: 22px;
  font-weight: 750;
}

.msg-hub__actions {
  display: flex;
  gap: 14px;
}

.msg-hub__actions button {
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border: 0;
  background: transparent;
  color: var(--chat-text);
  cursor: pointer;
}

.msg-quick {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  padding: 20px 0 18px;
  border-bottom: 1px solid var(--chat-border);
}

.msg-quick button {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  border: 0;
  background: transparent;
  color: var(--chat-text-secondary);
  cursor: pointer;
  font-size: 12px;
}

.msg-quick__icon {
  display: grid;
  width: 50px;
  height: 50px;
  place-items: center;
  border-radius: 16px;
}

.msg-quick__icon--like {
  background: #ffe8ec;
  color: #f43f5e;
}
.msg-quick__icon--follow {
  background: #e8f1ff;
  color: #3b82f6;
}
.msg-quick__icon--comment {
  background: #e7f8ef;
  color: #10b981;
}

.msg-hub__tabs {
  gap: 26px;
  border-bottom: 1px solid var(--chat-border);
}

.msg-hub__tab {
  min-height: 44px;
  padding: 10px 0;
  border: 0;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  background: transparent;
  color: var(--chat-text-secondary);
  font-size: 14px;
}

.msg-hub__tab--active {
  border-bottom-color: var(--chat-text);
  background: transparent;
  color: var(--chat-text);
}

.msg-hub__body {
  border: 0;
  background: transparent;
}

@media screen and (max-width: 768px) {
  .msg-hub__head {
    padding: 12px 16px 0;
  }

  .msg-quick {
    padding: 16px 0 14px;
  }

  .msg-quick__icon {
    width: 46px;
    height: 46px;
    border-radius: 14px;
  }
}
</style>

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
  const userId = Array.isArray(route.query.user) ? route.query.user[0] : route.query.user
  const anonymous = Array.isArray(route.query.anonymous) ? route.query.anonymous[0] : route.query.anonymous
  if (userId)
    query.user = String(userId)
  if (anonymous)
    query.anonymous = String(anonymous)

  router.replace({ path: '/messages', query })
}

watch(
  () => route.query.tab,
  (tab) => {
    const value = Array.isArray(tab) ? tab[0] : tab
    if (value && value !== 'notice' && value !== 'chat') {
      router.replace({ path: '/messages', query: { tab: 'chat' } })
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="message-center">
    <header class="message-topbar">
      <div class="message-topbar__heading">
        <span class="message-topbar__mark" aria-hidden="true">
          <Icon icon="tabler:message-circle-2" width="20" height="20" />
        </span>
        <h1 class="message-topbar__title">消息</h1>
        <span v-if="totalUnread > 0" class="message-topbar__total" :aria-label="`${totalUnread} 条未读消息`">
          {{ totalUnread > 99 ? '99+' : totalUnread }}
        </span>
      </div>

      <nav class="message-tabs" role="tablist" aria-label="消息类型">
        <button
          type="button"
          role="tab"
          class="message-tabs__tab"
          :class="{ 'message-tabs__tab--active': activeTab === 'chat' }"
          :aria-selected="activeTab === 'chat'"
          aria-controls="private-message-panel"
          @click="switchTab('chat')"
        >
          <Icon icon="tabler:messages" width="17" height="17" aria-hidden="true" />
          <span>私信</span>
          <span v-if="unreadChat > 0" class="message-tabs__badge">
            {{ unreadChat > 99 ? '99+' : unreadChat }}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          class="message-tabs__tab"
          :class="{ 'message-tabs__tab--active': activeTab === 'notice' }"
          :aria-selected="activeTab === 'notice'"
          aria-controls="notice-message-panel"
          @click="switchTab('notice')"
        >
          <Icon icon="tabler:bell" width="17" height="17" aria-hidden="true" />
          <span>互动通知</span>
          <span v-if="unreadNotice > 0" class="message-tabs__badge">
            {{ unreadNotice > 99 ? '99+' : unreadNotice }}
          </span>
        </button>
      </nav>

      <p class="message-topbar__hint">私信与互动通知</p>
    </header>

    <div class="message-center__body">
      <div
        id="private-message-panel"
        v-show="activeTab === 'chat'"
        class="message-center__panel"
        role="tabpanel"
        aria-label="私信"
      >
        <ChatView embedded active @notices="switchTab('notice')" />
      </div>

      <div
        id="notice-message-panel"
        v-show="activeTab === 'notice'"
        class="message-center__panel message-center__panel--notice"
        role="tabpanel"
        aria-label="互动通知"
      >
        <header class="notice-mobile-header">
          <button type="button" aria-label="返回私信" @click="switchTab('chat')">
            <Icon icon="tabler:chevron-left" width="25" height="25" aria-hidden="true" />
          </button>
          <h2>互动通知</h2>
          <span class="notice-mobile-header__spacer" aria-hidden="true" />
        </header>
        <NoticePanel />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.message-center {
  --message-list-width: 360px;
  display: flex;
  width: 100%;
  max-width: none;
  height: calc(100vh - 178px);
  height: calc(100dvh - 178px);
  min-height: 520px;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--chat-border);
  border-radius: 18px;
  background: var(--color-card);
  box-shadow: var(--color-card-shadow);
  box-sizing: border-box;
}

.message-topbar {
  display: flex;
  min-height: 64px;
  flex-shrink: 0;
  align-items: center;
  gap: 24px;
  padding: 0 22px;
  border-bottom: 1px solid var(--chat-border);
  background: var(--color-card);
}

.message-topbar__heading {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 9px;
}

.message-topbar__mark {
  display: grid;
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  place-items: center;
  border-radius: 11px;
  background: var(--accent-soft);
  color: var(--accent);
}

.message-topbar__title {
  margin: 0;
  color: var(--chat-text);
  font-size: 18px;
  font-weight: 750;
  letter-spacing: -0.01em;
}

.message-topbar__total {
  min-width: 20px;
  padding: 1px 6px;
  border-radius: var(--radius-full);
  background: var(--color-unread-bg);
  color: var(--color-unread-text);
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
}

.message-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
}

.message-tabs__tab {
  display: inline-flex;
  min-height: 38px;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border: 0;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--chat-text-secondary);
  font: inherit;
  font-size: 14px;
  font-weight: 550;
  white-space: nowrap;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    background 150ms ease,
    color 150ms ease;

  &:hover {
    background: var(--color-hover);
    color: var(--chat-text);
  }

  &--active,
  &--active:hover {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 700;
  }
}

.message-tabs__badge {
  min-width: 18px;
  padding: 0 5px;
  border-radius: var(--radius-full);
  background: var(--color-unread-bg);
  color: var(--color-unread-text);
  font-size: 10px;
  font-weight: 700;
  line-height: 17px;
  text-align: center;
}

.message-topbar__hint {
  margin: 0 0 0 auto;
  color: var(--chat-text-tips);
  font-size: 12px;
  white-space: nowrap;
}

.message-center__body {
  display: flex;
  min-height: 0;
  flex: 1;
  overflow: hidden;
}

.message-center__panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  overflow: hidden;
}

.message-center__panel--notice {
  background: var(--color-card);
}

.notice-mobile-header {
  display: none;
}

@media screen and (max-width: 980px) {
  .message-topbar__hint {
    display: none;
  }
}

@media screen and (max-width: 768px) {
  .message-center {
    height: auto;
    min-height: calc(100vh - 188px);
    min-height: calc(100dvh - 188px);
    overflow: visible;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }

  .message-topbar {
    display: flex;
    min-height: 0;
    flex-shrink: 0;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--chat-border);
    background: var(--color-card);
  }

  .message-topbar__heading,
  .message-topbar__hint {
    display: none;
  }

  .message-tabs {
    display: grid;
    width: 100%;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .message-tabs__tab {
    min-height: 44px;
    justify-content: center;
    padding: 6px 10px;
    border-radius: 12px;
    background: var(--color-tag-bg);
    font-size: 14px;

    &:hover {
      background: var(--color-tag-bg);
      color: var(--chat-text-secondary);
    }

    &--active,
    &--active:hover {
      background: var(--accent-soft);
      color: var(--accent);
    }
  }

  .message-center__body {
    overflow: visible;
  }

  .message-center__panel {
    overflow: visible;
  }

  .message-center__panel--notice {
    min-height: calc(100vh - 188px);
    min-height: calc(100dvh - 188px);
    background: var(--color-card);
  }

  .notice-mobile-header {
    display: none;
    min-height: calc(56px + env(safe-area-inset-top, 0px));
    flex-shrink: 0;
    align-items: center;
    gap: 8px;
    padding: env(safe-area-inset-top, 0px) 12px 0;
    border-bottom: 1px solid var(--chat-border);
    background: var(--color-card);
  }

  .notice-mobile-header button {
    display: grid;
    width: 40px;
    height: 40px;
    place-items: center;
    margin-left: -5px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--chat-text);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:hover {
      background: var(--color-hover);
    }
  }

  .notice-mobile-header h2 {
    min-width: 0;
    flex: 1;
    margin: 0;
    overflow: hidden;
    color: var(--chat-text);
    font-size: 18px;
    font-weight: 700;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .notice-mobile-header__spacer {
    width: 30px;
    flex: 0 0 30px;
  }
}
</style>

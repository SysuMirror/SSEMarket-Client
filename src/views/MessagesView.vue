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
  route.query.tab === 'chat' ? 'chat' : 'notice'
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
      <h1 class="msg-hub__title">
        消息
        <span v-if="totalUnread > 0" class="msg-hub__total-badge">
          {{ totalUnread > 99 ? '99+' : totalUnread }}
        </span>
      </h1>

      <div class="msg-hub__tabs" role="tablist" aria-label="消息类型">
        <button
          type="button"
          role="tab"
          class="msg-hub__tab"
          :class="{ 'msg-hub__tab--active': activeTab === 'notice' }"
          :aria-selected="activeTab === 'notice'"
          @click="switchTab('notice')"
        >
          <Icon icon="tabler:bell" width="16" height="16" aria-hidden="true" />
          <span>互动通知</span>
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
          <Icon icon="tabler:message-circle" width="16" height="16" aria-hidden="true" />
          <span>私信</span>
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
/* 消息中心：满高页，头部标题 + 频道 chips，内部面板各自滚动 */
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
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 4px 10px;
}

.msg-hub__title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
  min-width: 0;
}

/* 全部未读数：点缀红 pill */
.msg-hub__total-badge {
  flex-shrink: 0;
  padding: 1px 7px;
  border-radius: var(--radius-full);
  background: var(--color-unread-bg);
  color: var(--color-unread-text);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.6;
}

/* 频道式 chips：默认透明底，激活浅灰胶囊（不用主色，保持克制） */
.msg-hub__tabs {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 6px;
}

.msg-hub__tab {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin: 0;
  padding: 6px 14px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 14px;
  font-weight: 500;
  font-family: inherit;
  white-space: nowrap;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    color 0.15s ease,
    background 0.15s ease;

  &:hover {
    color: var(--color-text);
    background: var(--color-hover);
  }

  &--active {
    color: var(--color-text);
    background: var(--color-tag-bg);
    font-weight: 700;

    &:hover {
      background: var(--color-tag-bg);
    }
  }
}

.msg-hub__tab-badge {
  min-width: 18px;
  padding: 0 5px;
  border-radius: var(--radius-full);
  background: var(--color-unread-bg);
  color: var(--color-unread-text);
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
}

.msg-hub__body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--chat-bg-main);
  border-radius: var(--radius-xl);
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
  /* PC 端侧栏已有「消息」入口，标题让位给 chips */
  .msg-hub__title {
    display: none;
  }

  .msg-hub__head {
    padding: 2px 4px 10px;
  }
}

@media screen and (max-width: 768px) {
  .msg-hub {
    max-width: none;
  }

  /* 移动端内容区通栏，不做圆角容器 */
  .msg-hub__body {
    border-radius: 0;
  }

  .msg-hub__head {
    padding: 4px 2px 8px;
  }

  .msg-hub__tab {
    padding: 6px 12px;
    font-size: 13px;
  }
}
</style>

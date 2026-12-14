<script setup lang="ts">
import type { Notice } from '@/api/notice/notice'
import { Icon } from '@iconify/vue'
import { computed, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getNotices, readNotice } from '@/api/notice/notice'
import { showMsg } from '@/components/MessageBox'
import UserAvatar from '@/components/UserAvatar.vue'
import { useNoticeStore } from '@/store/noticeStore'
import { strHandler } from '@/utils/strHandler'

const PAGE_SIZE = 20

const router = useRouter()
const { noticeNum, refreshNoticeNum } = useNoticeStore()

/** true：未读 Tab，false：已读 Tab */
const readPage = ref(true)
const noticesRead = ref<Notice[]>([])
const noticesUnread = ref<Notice[]>([])
const unreadLastID = ref(0)
const readLastID = ref(0)
const unreadHasMore = ref(true)
const readHasMore = ref(true)
const readLoaded = ref(false)
const loading = ref(false)
const loadingMore = ref(false)

const listRef = useTemplateRef('listRef')
const sentinelRef = useTemplateRef('sentinelRef')
let observer: IntersectionObserver | null = null

const activeList = computed(() => (readPage.value ? noticesUnread.value : noticesRead.value))
const unreadCount = computed(() => noticeNum.unreadTotalNum || 0)
const hasMore = computed(() => (readPage.value ? unreadHasMore.value : readHasMore.value))

const NOTICE_TYPE_LABEL: Record<string, string> = {
  pcomment: '评论了你的帖子',
  ccomment: '回复了你的评论',
  post_watch: '码住的帖子有新回复',
  post: '帖子通知',
  lottery_win: '抽奖中奖',
  rating_comment: '评分区评论',
  punish: '处罚通知',
  feedback: '反馈回复',
  sue: '举报处理',
}

function noticeTypeLabel(type: string): string {
  return NOTICE_TYPE_LABEL[type] ?? type
}

function applyNoticePage(read: 0 | 1, res: { noticeList: Notice[], lastID: number }, append: boolean) {
  const isUnread = read === 0
  const list = isUnread ? res.noticeList : res.noticeList.filter(item => item.postID !== 0)
  const fetchedCount = res.noticeList.length

  if (isUnread) {
    noticesUnread.value = append ? [...noticesUnread.value, ...list] : list
    unreadLastID.value = res.lastID
    unreadHasMore.value = fetchedCount >= PAGE_SIZE
  }
  else {
    noticesRead.value = append ? [...noticesRead.value, ...list] : list
    readLastID.value = res.lastID
    readHasMore.value = fetchedCount >= PAGE_SIZE
    readLoaded.value = true
  }
}

async function fetchNotices(read: 0 | 1, append: boolean) {
  const isUnread = read === 0
  const cursor = append ? (isUnread ? unreadLastID.value : readLastID.value) : 0
  const res = await getNotices(cursor, PAGE_SIZE, read)

  if (!('noticeList' in res)) {
    if (isUnread) {
      if (!append)
        noticesUnread.value = []
      unreadHasMore.value = false
    }
    else {
      if (!append)
        noticesRead.value = []
      readHasMore.value = false
      readLoaded.value = true
    }
    return
  }

  applyNoticePage(read, res, append)
}

async function loadCurrentTab(append = false) {
  if (append ? loadingMore.value : loading.value)
    return

  if (append)
    loadingMore.value = true
  else
    loading.value = true

  try {
    await fetchNotices(readPage.value ? 0 : 1, append)
    // 已读列表会过滤原帖已删除项；若整页被滤空但仍有更多，继续自动加载
    let guard = 0
    while (!readPage.value && readHasMore.value && noticesRead.value.length === 0 && guard < 10) {
      guard += 1
      await fetchNotices(1, true)
    }
  }
  finally {
    loading.value = false
    loadingMore.value = false
  }
}

function teardownObserver() {
  observer?.disconnect()
  observer = null
}

function setupObserver() {
  teardownObserver()

  const root = listRef.value
  const sentinel = sentinelRef.value
  if (!root || !sentinel || !hasMore.value || activeList.value.length === 0)
    return

  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting)
          continue
        if (loading.value || loadingMore.value || !hasMore.value)
          continue
        void loadCurrentTab(true)
      }
    },
    {
      root,
      rootMargin: '160px 0px',
      threshold: 0,
    },
  )
  observer.observe(sentinel)
}

watch(
  [sentinelRef, listRef, hasMore, readPage, () => activeList.value.length, loading, loadingMore],
  () => {
    setupObserver()
  },
  { flush: 'post' },
)

async function readComment(noticeID: number) {
  const res = await readNotice(noticeID)
  if (res.status !== 'success')
    return

  noticesUnread.value = noticesUnread.value.filter(n => n.noticeID !== noticeID)
  if (noticeNum.unreadTotalNum > 0)
    noticeNum.unreadTotalNum -= 1
  if (noticeNum.readTotalNum >= 0)
    noticeNum.readTotalNum += 1

  await refreshNoticeNum()
}

async function readAll() {
  if (noticesUnread.value.length === 0)
    return

  const promises = noticesUnread.value.map(notice => readNotice(notice.noticeID))
  try {
    await Promise.all(promises)
    noticesUnread.value = []
    unreadLastID.value = 0
    unreadHasMore.value = false
    readLoaded.value = false
    await refreshNoticeNum()
    showMsg('已全部标记为已读')
  }
  catch (error) {
    showMsg('一键已读失败')
    console.error('一键已读失败:', error)
    await refreshNoticeNum()
    await loadCurrentTab(false)
  }
}

async function changeToPost(postID: number, noticeID: number) {
  if (readPage.value)
    await readComment(noticeID)
  await router.push(`/postdetail/${postID}`)
}

watch(readPage, (isUnreadTab) => {
  if (isUnreadTab) {
    if (noticesUnread.value.length === 0 && unreadHasMore.value)
      void loadCurrentTab(false)
    return
  }
  if (!readLoaded.value)
    void loadCurrentTab(false)
})

onMounted(async () => {
  await refreshNoticeNum()
  await loadCurrentTab(false)
})

onUnmounted(() => {
  teardownObserver()
})
</script>

<template>
  <div class="notice-panel">
    <div class="notice-panel__toolbar">
      <div class="notice-panel__tabs" role="tablist" aria-label="通知分类">
        <button
          type="button"
          role="tab"
          class="notice-panel__tab"
          :class="{ 'notice-panel__tab--active': readPage }"
          :aria-selected="readPage"
          @click="readPage = true"
        >
          未读
          <span v-if="unreadCount > 0" class="notice-panel__tab-count">{{ unreadCount > 99 ? '99+' : unreadCount }}</span>
        </button>
        <button
          type="button"
          role="tab"
          class="notice-panel__tab"
          :class="{ 'notice-panel__tab--active': !readPage }"
          :aria-selected="!readPage"
          @click="readPage = false"
        >
          已读
        </button>
      </div>
      <button
        v-if="readPage"
        type="button"
        class="notice-panel__mark-all"
        :disabled="noticesUnread.length === 0 || loading"
        @click="readAll"
      >
        <Icon icon="tabler:checks" width="16" height="16" aria-hidden="true" />
        {{ noticesUnread.length === 0 ? '暂无未读' : '全部已读' }}
      </button>
    </div>

    <div v-if="loading" class="notice-panel__status">
      加载中…
    </div>

    <div v-else ref="listRef" class="lite-scrollbar notice-panel__list">
      <template v-if="activeList.length">
        <!-- 通知行：圆底图标 + 标题 + 摘要 + 时间，未读行白卡高亮 -->
        <article
          v-for="notice in activeList"
          :key="notice.noticeID"
          class="notice-row"
          :class="{ 'notice-row--unread': readPage }"
        >
          <div class="notice-row__icon">
            <UserAvatar :src="notice.senderAvatar" :user-id="notice.senderID ?? 0" />
            <span v-if="readPage" class="notice-row__dot" aria-hidden="true" />
          </div>
          <div class="notice-row__body">
            <div class="notice-row__head">
              <span class="notice-row__sender">{{ notice.senderName }}</span>
              <span v-if="notice.type" class="notice-row__type">{{ noticeTypeLabel(notice.type) }}</span>
              <time class="notice-row__time" :datetime="notice.time">{{ strHandler('time', notice.time) }}</time>
            </div>
            <p class="notice-row__content">
              {{ notice.content }}
            </p>
            <div class="notice-row__actions">
              <template v-if="readPage">
                <button
                  type="button"
                  class="notice-btn notice-btn--ghost"
                  @click="readComment(notice.noticeID)"
                >
                  <Icon icon="tabler:circle-check" width="15" height="15" aria-hidden="true" />
                  标为已读
                </button>
                <button
                  type="button"
                  class="notice-btn notice-btn--primary"
                  :disabled="notice.postID === 0"
                  @click="changeToPost(notice.postID, notice.noticeID)"
                >
                  <Icon icon="tabler:article" width="15" height="15" aria-hidden="true" />
                  {{ notice.postID === 0 ? '原帖已删除' : '查看原帖' }}
                </button>
              </template>
              <template v-else>
                <button
                  type="button"
                  class="notice-btn notice-btn--primary"
                  :disabled="notice.postID === 0"
                  @click="changeToPost(notice.postID, notice.noticeID)"
                >
                  <Icon icon="tabler:article" width="15" height="15" aria-hidden="true" />
                  {{ notice.postID === 0 ? '原帖已删除' : '查看原帖' }}
                </button>
              </template>
            </div>
          </div>
        </article>
        <div
          v-if="hasMore"
          ref="sentinelRef"
          class="notice-panel__footer"
          :class="{ 'notice-panel__footer--loading': loadingMore }"
        >
          {{ loadingMore ? '加载中…' : '继续下滑加载更多' }}
        </div>
        <div v-else class="notice-panel__footer">
          暂无更多
        </div>
      </template>
      <div v-else class="notice-empty">
        <Icon
          :icon="readPage ? 'tabler:bell-off' : 'tabler:inbox'"
          class="notice-empty__icon"
          width="36"
          height="36"
          aria-hidden="true"
        />
        <p class="notice-empty__title">
          {{ readPage ? '暂无未读通知' : '暂无已读记录' }}
        </p>
        <p class="notice-empty__hint">
          {{ readPage ? '有新回复时会出现在这里' : '已读通知会保存在此列表' }}
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
/* 通知面板：满高滚动列表，通栏白底，内容列居中收拢与消息流同宽 */
.notice-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  color: var(--chat-text);
}

.notice-panel__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 12px 8px 6px;
}

.notice-panel__status {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  color: var(--chat-text-secondary);
  font-size: 14px;
}

.notice-panel__footer {
  flex-shrink: 0;
  padding: 12px 0 4px;
  text-align: center;
  font-size: 12px;
  color: var(--chat-text-tips);

  &--loading {
    opacity: 0.7;
  }
}

/* 未读/已读 chips：默认透明底，激活浅灰胶囊 */
.notice-panel__tabs {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.notice-panel__tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin: 0;
  padding: 6px 14px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 14px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    color: var(--color-text);
    background: var(--color-hover);
  }

  &--active {
    background: var(--color-tag-bg);
    color: var(--color-text);
    font-weight: 700;

    &:hover {
      background: var(--color-tag-bg);
    }
  }
}

.notice-panel__tab-count {
  min-width: 18px;
  padding: 0 5px;
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
  color: var(--color-unread-text);
  background: var(--color-unread-bg);
  border-radius: var(--radius-full);
}

.notice-panel__mark-all {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin: 0;
  padding: 6px 13px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
  font-size: 13px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    background 0.15s ease,
    color 0.15s ease,
    opacity 0.15s ease;

  &:hover:not(:disabled) {
    color: var(--color-text);
    background: var(--color-hover);
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.notice-panel__list {
  flex: 1;
  min-height: 0;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 8px 12px;
}

/* 通知行：圆底图标 + 内容；画布为白底，未读行用浅灰底高亮 */
.notice-row {
  display: flex;
  gap: 12px;
  padding: 12px 10px;
  border-radius: var(--radius-lg);
  transition: background 0.15s ease;
  flex-shrink: 0;

  &:hover {
    background: var(--color-hover);
  }

  &--unread {
    background: var(--color-tag-bg);

    &:hover {
      background: var(--color-tag-bg);
    }
  }
}

/* 头像圆底：品牌蓝浅底托底 */
.notice-row__icon {
  position: relative;
  flex-shrink: 0;
  width: 46px;
  height: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-full);
  background: var(--accent-soft);

  :deep(.user) {
    --userImage: 38px;
    width: 38px;
    min-width: 38px;
  }
}

/* 未读红点 */
.notice-row__dot {
  position: absolute;
  top: 0;
  right: 0;
  width: 9px;
  height: 9px;
  border-radius: var(--radius-full);
  background: var(--color-unread-bg);
  box-shadow: 0 0 0 2px var(--color-card);
}

.notice-row__body {
  min-width: 0;
  flex: 1;
}

.notice-row__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-width: 0;
}

.notice-row__sender {
  font-size: 14px;
  font-weight: 600;
  color: var(--chat-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

/* 通知类型：主色系 pill */
.notice-row__type {
  flex-shrink: 0;
  padding: 1px 8px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
}

.notice-row__time {
  margin-left: auto;
  flex-shrink: 0;
  font-size: 12px;
  color: var(--chat-text-tips);
  white-space: nowrap;
}

.notice-row__content {
  margin: 4px 0 8px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--chat-text-secondary);
  word-break: break-word;
  white-space: pre-wrap;
}

.notice-row__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.notice-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  margin: 0;
  padding: 6px 13px;
  border-radius: var(--radius-full);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  font-family: inherit;
  border: 1px solid transparent;
  -webkit-tap-highlight-color: transparent;
  transition:
    background 0.15s ease,
    border-color 0.15s ease,
    color 0.15s ease,
    opacity 0.15s ease;

  &--ghost {
    background: transparent;
    border-color: var(--chat-border-strong);
    color: var(--chat-text-secondary);

    &:hover {
      background: var(--color-hover);
      color: var(--chat-text);
    }
  }

  &--primary {
    background: var(--color-primary);
    border-color: var(--accent);
    color: var(--color-button);

    &:hover:not(:disabled) {
      background: var(--accent-hover);
      border-color: var(--accent-hover);
    }

    &:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
  }
}

.notice-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem 1.5rem;
  text-align: center;
  flex: 1;
}

.notice-empty__icon {
  color: var(--chat-text-tips);
  opacity: 0.6;
  margin-bottom: 12px;
}

.notice-empty__title {
  margin: 0 0 6px;
  font-size: 15px;
  font-weight: 600;
  color: var(--chat-text);
}

.notice-empty__hint {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--chat-text-secondary);
  max-width: 260px;
}

@media screen and (max-width: 480px) {
  .notice-panel__toolbar {
    flex-direction: column;
    align-items: stretch;
  }

  .notice-panel__tabs {
    width: 100%;
    justify-content: stretch;
  }

  .notice-panel__tab {
    flex: 1;
  }

  .notice-panel__mark-all {
    justify-content: center;
  }
}

/* 通知卡按钮在窄屏也保持行内小胶囊，不再纵向通栏堆叠：两颗满宽按钮把卡片
   撑成按钮墙，蓝色实心「查看原帖」铺满整行，主色密度超标；390px 下行内足够放下 */

/* 移动端：未读/已读筛选 chips 并入全站筛选语言（默认灰底填充、激活主色 soft
   底主色字；基础规则是 PC 方言「透明底 + 灰底激活」。置于所有基础规则之后） */
@media screen and (max-width: 768px) {
  .notice-panel__tab {
    background: var(--color-tag-bg);

    &:hover {
      background: var(--color-hover);
    }

    &--active,
    &--active:hover {
      background: var(--accent-soft);
      color: var(--accent);
    }
  }
}
</style>

<script setup lang="ts">
import type { LetterActivityConfig, LetterRecipient, XiaoxiLetterInboxItem, XiaoxiLetterItem } from '@/api/letter/letter'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref } from 'vue'
import {
  fetchLetterConfig,
  fetchLetterInbox,
  fetchMyLetters,
  replyXiaoxiLetter,
  reviewXiaoxiLetter,
  xiaoxiLetterCoverURL,
} from '@/api/letter/letter'
import { showMsg } from '@/components/MessageBox'
import { useUserStore } from '@/store/userStore'

const { isLogin } = useUserStore()

type FolderKey = 'inbox' | 'pending' | 'sent'
const RECIPIENT_LABELS: Record<LetterRecipient, string> = {
  counselor: '导员',
  dean: '苏院',
  teacher: '其他老师',
}
const STATUS_LABELS: Record<string, string> = {
  pending_review: '待复核',
  approved: '已送达',
  rejected: '未通过',
}
const QUICK_REPLIES = [
  '收到啦，谢谢你愿意说出来。',
  '已认真读完，我会好好看看。',
  '谢谢你的信任，祝你新年快乐。',
]

const config = ref<LetterActivityConfig | null>(null)
const canReview = computed(() => config.value?.canReview ?? false)
const allowedBoxes = computed<LetterRecipient[]>(() => config.value?.boxes ?? [])
const eventCover = xiaoxiLetterCoverURL()

const activeFolder = ref<FolderKey>('sent')
const inboxBox = ref<'all' | LetterRecipient>('all')
const sentLetters = ref<XiaoxiLetterItem[]>([])
const inboxLetters = ref<XiaoxiLetterInboxItem[]>([])
const pendingLetters = ref<XiaoxiLetterInboxItem[]>([])
const loading = ref(false)
const selectedID = ref(0)
const mobileDetail = ref(false)
const busy = ref(false)
const replyDraft = ref('')
const reviewReason = ref('')

const currentList = computed<Array<XiaoxiLetterItem | XiaoxiLetterInboxItem>>(() => {
  if (activeFolder.value === 'sent')
    return sentLetters.value
  if (activeFolder.value === 'pending')
    return pendingLetters.value
  return inboxLetters.value
})
const selectedLetter = computed(() => currentList.value.find(x => x.id === selectedID.value) || null)
const isReviewerLetter = computed(() => {
  const l = selectedLetter.value
  return !!l && activeFolder.value !== 'sent' && 'sender' in l
})

function letterCover(item: { coverUrl?: string } | null) {
  return item?.coverUrl || eventCover
}
function formatTime(iso?: string) {
  if (!iso)
    return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime()))
    return iso
  return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}
function folderCount(folder: FolderKey) {
  if (folder === 'sent')
    return sentLetters.value.length
  if (folder === 'pending')
    return pendingLetters.value.length
  return inboxLetters.value.length
}

function selectFolder(folder: FolderKey) {
  if (folder !== 'sent' && !canReview.value)
    return
  activeFolder.value = folder
  replyDraft.value = ''
  reviewReason.value = ''
  mobileDetail.value = false
  const list = currentList.value
  selectedID.value = list.length ? list[0].id : 0
}

function selectLetter(id: number) {
  selectedID.value = id
  replyDraft.value = ''
  reviewReason.value = ''
  mobileDetail.value = true
}

async function loadInboxFolders() {
  if (!canReview.value)
    return
  const [delivered, pending] = await Promise.all([
    fetchLetterInbox(inboxBox.value, 'delivered'),
    fetchLetterInbox(inboxBox.value, 'pending_review'),
  ])
  inboxLetters.value = delivered
  pendingLetters.value = pending
}

async function reload() {
  if (!isLogin.value)
    return
  loading.value = true
  try {
    sentLetters.value = await fetchMyLetters()
    await loadInboxFolders()
    if (!canReview.value)
      activeFolder.value = 'sent'
    const list = currentList.value
    if (!list.some(x => x.id === selectedID.value))
      selectedID.value = list.length ? list[0].id : 0
  }
  finally {
    loading.value = false
  }
}

async function changeBox(box: 'all' | LetterRecipient) {
  inboxBox.value = box
  await loadInboxFolders()
  const list = currentList.value
  if (!list.some(x => x.id === selectedID.value))
    selectedID.value = list.length ? list[0].id : 0
}

async function handleReview(action: 'approve' | 'reject') {
  const letter = selectedLetter.value
  if (!letter || busy.value || activeFolder.value !== 'pending')
    return
  busy.value = true
  try {
    const res = await reviewXiaoxiLetter(letter.id, action, reviewReason.value.trim())
    if (res?.code === 200)
      showMsg(res.msg || (action === 'approve' ? '已通过并送达' : '已拒收'))
    else
      showMsg(res?.msg || '操作失败')
    activeFolder.value = action === 'approve' ? 'inbox' : 'pending'
    await reload()
    const list = currentList.value
    selectedID.value = list.length ? list[0].id : 0
    mobileDetail.value = false
  }
  finally {
    busy.value = false
  }
}

async function sendReply() {
  const letter = selectedLetter.value
  if (!letter || busy.value)
    return
  const text = replyDraft.value.trim()
  if (!text) {
    showMsg('先写一句回复内容吧')
    return
  }
  busy.value = true
  try {
    const res = await replyXiaoxiLetter(letter.id, text)
    if (res?.code === 200) {
      showMsg(res.msg || '回信已发送')
      replyDraft.value = ''
      await reload()
    }
    else {
      showMsg(res?.msg || '回信失败')
    }
  }
  finally {
    busy.value = false
  }
}

function useQuickReply(text: string) {
  replyDraft.value = text
}

onMounted(async () => {
  if (!isLogin.value)
    return
  config.value = await fetchLetterConfig()
  activeFolder.value = canReview.value ? 'inbox' : 'sent'
  await reload()
  selectFolder(activeFolder.value)
})
</script>

<template>
  <div class="mailbox-page">
    <header class="mailbox-head">
      <div>
        <h1>信箱</h1>
        <p>小汐有话说 · 2027 新年信箱</p>
      </div>
      <RouterLink to="/xiaoxi-letter" class="mailbox-compose">
        <Icon icon="tabler:pencil-plus" width="16" height="16" aria-hidden="true" />
        写一封信
      </RouterLink>
    </header>

    <div class="mailbox-shell">
      <aside class="mailbox-folders">
        <button
          v-if="canReview"
          type="button"
          :class="{ 'is-active': activeFolder === 'inbox' }"
          @click="selectFolder('inbox')"
        >
          <Icon icon="tabler:inbox" width="17" height="17" aria-hidden="true" />
          <span>收件箱</span>
          <em>{{ folderCount('inbox') }}</em>
        </button>
        <button
          v-if="canReview"
          type="button"
          :class="{ 'is-active': activeFolder === 'pending' }"
          @click="selectFolder('pending')"
        >
          <Icon icon="tabler:clock-hour-4" width="17" height="17" aria-hidden="true" />
          <span>待复核</span>
          <em>{{ folderCount('pending') }}</em>
        </button>
        <button
          type="button"
          :class="{ 'is-active': activeFolder === 'sent' }"
          @click="selectFolder('sent')"
        >
          <Icon icon="tabler:send" width="17" height="17" aria-hidden="true" />
          <span>已寄出</span>
          <em>{{ folderCount('sent') }}</em>
        </button>
      </aside>

      <div class="mailbox-body">
        <section class="mailbox-list-pane" :class="{ 'is-hidden-mobile': mobileDetail }">
          <div class="mailbox-list-head">
            <strong>
              {{ activeFolder === 'inbox' ? '收件箱' : activeFolder === 'pending' ? '待复核' : '已寄出' }}
            </strong>
            <div v-if="canReview && activeFolder !== 'sent'" class="mailbox-box-filter">
              <button type="button" :class="{ 'is-active': inboxBox === 'all' }" @click="changeBox('all')">全部</button>
              <button
                v-for="box in allowedBoxes"
                :key="box"
                type="button"
                :class="{ 'is-active': inboxBox === box }"
                @click="changeBox(box)"
              >
                {{ RECIPIENT_LABELS[box] }}
              </button>
            </div>
          </div>

          <p v-if="loading && !currentList.length" class="mailbox-empty">加载中…</p>
          <p v-else-if="!currentList.length" class="mailbox-empty">
            {{ activeFolder === 'sent' ? '还没有寄出的信件，去写一封吧。' : activeFolder === 'pending' ? '没有待复核的信件。' : '收件箱是空的。' }}
          </p>
          <ul v-else class="mailbox-list">
            <li v-for="item in currentList" :key="item.id">
              <button
                type="button"
                class="mailbox-item"
                :class="{ 'is-selected': selectedID === item.id }"
                @click="selectLetter(item.id)"
              >
                <img class="mailbox-item__cover" :src="letterCover(item)" alt="" aria-hidden="true">
                <span class="mailbox-item__main">
                  <span class="mailbox-item__top">
                    <strong v-if="'sender' in item">
                      {{ item.anonymous ? '一位 SSE 同学' : (item.sender.name || '一位 SSE 同学') }}
                      <small>（真实账号：{{ item.sender.name }}）</small>
                    </strong>
                    <strong v-else>致 {{ RECIPIENT_LABELS[item.recipientType] }}</strong>
                    <time>{{ formatTime(item.createdAt) }}</time>
                  </span>
                  <span class="mailbox-item__snippet">{{ item.status === 'rejected' ? '含不当用语，可修改后再寄' : item.content }}</span>
                  <span class="mailbox-item__meta">
                    <span v-if="activeFolder !== 'sent'" class="mail-tag">致 {{ RECIPIENT_LABELS[item.recipientType] }}</span>
                    <span v-if="activeFolder === 'sent'" class="mail-status" :class="`mail-status--${item.status}`">{{ STATUS_LABELS[item.status] || item.status }}</span>
                    <span v-if="item.reply" class="mail-tag mail-tag--done">已回信</span>
                    <span v-if="item.wishWall" class="mail-tag mail-tag--soft">愿意上墙</span>
                  </span>
                </span>
              </button>
            </li>
          </ul>
        </section>

        <section class="mailbox-detail-pane" :class="{ 'is-hidden-mobile': !mobileDetail }">
          <div v-if="selectedLetter" class="mail-detail">
            <button type="button" class="mail-back" @click="mobileDetail = false">
              <Icon icon="tabler:arrow-left" width="16" height="16" aria-hidden="true" />
              返回列表
            </button>

            <div class="mail-cover-wrap">
              <img class="mail-cover" :src="letterCover(selectedLetter)" alt="信件封面">
            </div>

            <header class="mail-detail__head">
              <div>
                <h2 v-if="isReviewerLetter && 'sender' in selectedLetter">
                  来自 {{ selectedLetter.anonymous ? '一位 SSE 同学' : (selectedLetter.sender.name || '一位 SSE 同学') }}
                </h2>
                <h2 v-else>
                  致 {{ RECIPIENT_LABELS[selectedLetter.recipientType] }}
                </h2>
                <p class="mail-detail__sub">
                  {{ formatTime(selectedLetter.createdAt) }}
                  <template v-if="'sender' in selectedLetter">
                    · 真实账号：{{ selectedLetter.sender.name }}（ID {{ selectedLetter.sender.userID }}，{{ selectedLetter.sender.email || '无邮箱' }}）
                  </template>
                </p>
              </div>
              <div class="mail-detail__tags">
                <span v-if="activeFolder !== 'sent' || selectedLetter.status !== 'approved'" class="mail-status" :class="`mail-status--${selectedLetter.status}`">
                  {{ STATUS_LABELS[selectedLetter.status] || selectedLetter.status }}
                </span>
                <span class="mail-tag">致 {{ RECIPIENT_LABELS[selectedLetter.recipientType] }}</span>
                <span v-if="selectedLetter.anonymous" class="mail-tag">匿名</span>
                <span v-if="selectedLetter.wishWall" class="mail-tag mail-tag--soft">愿意登信箱墙</span>
              </div>
            </header>

            <div v-if="selectedLetter.status === 'rejected'" class="mail-reject-notice">
              <Icon icon="tabler:alert-circle" width="16" height="16" aria-hidden="true" />
              含不当用语，可修改后再寄
            </div>
            <p v-else class="mail-content">{{ selectedLetter.content }}</p>

            <div v-if="selectedLetter.images.length" class="mail-images">
              <img v-for="url in selectedLetter.images" :key="url" :src="url" alt="信件附图">
            </div>

            <p v-if="activeFolder !== 'sent' && selectedLetter.reason" class="mail-hint">
              审核理由：{{ selectedLetter.reason }}
            </p>

            <!-- 待复核：直接通过/拒收 -->
            <div v-if="activeFolder === 'pending'" class="mail-review">
              <input
                v-model="reviewReason"
                class="mail-input"
                maxlength="200"
                placeholder="拒收理由（可选，默认：含不当用语，可修改后再寄）"
              >
              <div class="mail-actions">
                <button type="button" class="mail-btn mail-btn--primary" :disabled="busy" @click="handleReview('approve')">
                  通过并送达
                </button>
                <button type="button" class="mail-btn mail-btn--danger" :disabled="busy" @click="handleReview('reject')">
                  拒收
                </button>
              </div>
            </div>

            <!-- 收件人简单回信 -->
            <div v-if="activeFolder === 'inbox' && selectedLetter.status === 'approved'" class="mail-reply">
              <h3><Icon icon="tabler:reply" width="16" height="16" aria-hidden="true" /> 回信</h3>
              <p v-if="selectedLetter.reply" class="mail-reply__existing">
                已回信：{{ selectedLetter.reply }}
              </p>
              <div class="mail-quick-replies">
                <button v-for="text in QUICK_REPLIES" :key="text" type="button" @click="useQuickReply(text)">
                  {{ text }}
                </button>
              </div>
              <textarea
                v-model="replyDraft"
                class="mail-textarea"
                rows="4"
                maxlength="500"
                :placeholder="selectedLetter.reply ? '可以修改已有回复…' : '写一句回信，写信人会在信箱里看到…'"
              />
              <div class="mail-actions">
                <button type="button" class="mail-btn mail-btn--primary" :disabled="busy" @click="sendReply">
                  {{ selectedLetter.reply ? '更新回信' : '发送回信' }}
                </button>
              </div>
            </div>

            <!-- 写信人查看收信人回复 -->
            <div v-if="activeFolder === 'sent' && selectedLetter.reply" class="mail-reply mail-reply--received">
              <h3><Icon icon="tabler:message-2-heart" width="16" height="16" aria-hidden="true" /> 收信人的回信</h3>
              <p>{{ selectedLetter.reply }}</p>
            </div>
          </div>
          <div v-else class="mailbox-detail-empty">
            <Icon icon="tabler:mail" width="28" height="28" aria-hidden="true" />
            <p>选择一封信查看内容</p>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.mailbox-page {
  max-width: 1120px;
  margin: 0 auto;
  padding: 18px 14px 80px;
  color: var(--color-text, #1e293b);
}
.mailbox-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.mailbox-head h1 {
  margin: 0 0 4px;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: 0.01em;
}
.mailbox-head p {
  margin: 0;
  font-size: 13px;
  color: var(--color-text-muted, #64748b);
}
.mailbox-compose {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 16px;
  border-radius: 8px;
  background: var(--color-button-bg, var(--accent, #2c3d56));
  color: #fff;
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
}
.mailbox-compose:hover {
  background: var(--color-button-bg-hover, var(--accent-hover, #3d5170));
}

.mailbox-shell {
  display: grid;
  grid-template-columns: 168px minmax(0, 1fr);
  background: var(--color-card, #fff);
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.12));
  border-radius: 12px;
  box-shadow: var(--color-card-shadow, 0 1px 2px rgba(0, 0, 0, 0.03));
  overflow: hidden;
  min-height: 540px;
}

.mailbox-folders {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 8px;
  background: var(--chat-bg-highlight, #f6f7f9);
  border-right: 1px solid var(--color-border, rgba(71, 85, 105, 0.12));
}
.mailbox-folders button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 9px 10px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--color-text-secondary, #475569);
  font-size: 14px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}
.mailbox-folders button:hover {
  background: var(--color-hover, rgba(44, 61, 86, 0.06));
  color: var(--color-text, #1e293b);
}
.mailbox-folders button.is-active {
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  color: var(--accent, #2c3d56);
  font-weight: 600;
}
.mailbox-folders em {
  margin-left: auto;
  font-style: normal;
  font-size: 12px;
  color: var(--color-text-muted, #94a3b8);
}

.mailbox-body {
  display: grid;
  grid-template-columns: 330px minmax(0, 1fr);
  min-height: 0;
}
.mailbox-list-pane {
  border-right: 1px solid var(--color-border, rgba(71, 85, 105, 0.12));
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.mailbox-list-head {
  padding: 12px;
  border-bottom: 1px solid var(--color-border, rgba(71, 85, 105, 0.1));
}
.mailbox-list-head strong {
  font-size: 14px;
}
.mailbox-box-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
.mailbox-box-filter button {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.18));
  background: transparent;
  color: var(--color-text-secondary, #475569);
  font-size: 12px;
  cursor: pointer;
}
.mailbox-box-filter button.is-active {
  background: var(--accent, #2c3d56);
  border-color: var(--accent, #2c3d56);
  color: #fff;
}
.mailbox-list {
  list-style: none;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  max-height: 660px;
}
.mailbox-list li + li {
  border-top: 1px solid var(--color-border, rgba(71, 85, 105, 0.08));
}
.mailbox-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  padding: 11px 12px;
  border: none;
  background: transparent;
  color: var(--color-text, #1e293b);
  text-align: left;
  cursor: pointer;
}
.mailbox-item:hover {
  background: var(--color-hover, rgba(44, 61, 86, 0.05));
}
.mailbox-item.is-selected {
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
}
.mailbox-item__cover {
  width: 38px;
  height: 34px;
  object-fit: contain;
  flex: 0 0 auto;
  margin-top: 2px;
}
.mailbox-item__main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}
.mailbox-item__top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.mailbox-item__top strong {
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mailbox-item__top strong small {
  font-weight: 400;
  font-size: 11px;
  color: var(--color-text-muted, #94a3b8);
}
.mailbox-item__top time {
  flex: 0 0 auto;
  font-size: 11px;
  color: var(--color-text-muted, #94a3b8);
}
.mailbox-item__snippet {
  font-size: 12px;
  line-height: 1.5;
  color: var(--color-text-secondary, #475569);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.mailbox-item__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.mail-tag {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  color: var(--accent, #2c3d56);
  font-size: 11px;
  font-weight: 600;
}
.mail-tag--soft {
  background: var(--color-warning-soft, rgba(245, 158, 11, 0.1));
  color: var(--color-warning, #f59e0b);
}
.mail-tag--done {
  background: var(--color-success-soft, rgba(16, 185, 129, 0.1));
  color: var(--color-success, #10b981);
}
.mail-status {
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}
.mail-status--approved {
  background: var(--color-success-soft, rgba(16, 185, 129, 0.1));
  color: var(--color-success, #10b981);
}
.mail-status--pending_review {
  background: var(--color-warning-soft, rgba(245, 158, 11, 0.1));
  color: var(--color-warning, #f59e0b);
}
.mail-status--rejected {
  background: var(--color-error-soft, rgba(239, 68, 68, 0.1));
  color: var(--color-error, #ef4444);
}

.mailbox-detail-pane {
  padding: 16px 20px 24px;
  overflow-y: auto;
  max-height: 720px;
}
.mailbox-detail-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 360px;
  color: var(--color-text-muted, #94a3b8);
  font-size: 13px;
}
.mail-back {
  display: none;
  align-items: center;
  gap: 5px;
  margin-bottom: 10px;
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.18));
  background: transparent;
  color: var(--color-text-secondary, #475569);
  font-size: 13px;
  cursor: pointer;
}
.mail-cover-wrap {
  display: flex;
  justify-content: center;
  padding: 8px 0 14px;
}
.mail-cover {
  max-width: min(420px, 100%);
  max-height: 210px;
  object-fit: contain;
  filter: drop-shadow(0 6px 14px rgba(44, 61, 86, 0.12));
}
.mail-detail__head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--color-border, rgba(71, 85, 105, 0.12));
}
.mail-detail__head h2 {
  margin: 0 0 4px;
  font-size: 18px;
  font-weight: 700;
}
.mail-detail__sub {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--color-text-muted, #64748b);
  word-break: break-word;
}
.mail-detail__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.mail-content {
  margin: 16px 0 0;
  font-size: 15px;
  line-height: 1.8;
  white-space: pre-wrap;
  word-break: break-word;
}
.mail-reject-notice {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 16px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--color-error-soft, rgba(239, 68, 68, 0.1));
  color: var(--color-error, #ef4444);
  font-size: 14px;
  font-weight: 600;
}
.mail-images {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}
.mail-images img {
  max-width: 180px;
  max-height: 180px;
  border-radius: 8px;
  object-fit: cover;
}
.mail-hint {
  margin: 12px 0 0;
  font-size: 12px;
  color: var(--color-text-muted, #64748b);
}
.mail-review,
.mail-reply {
  margin-top: 18px;
  padding: 14px;
  border-radius: 10px;
  background: var(--chat-bg-highlight, #f6f7f9);
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.12));
}
.mail-reply h3 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 700;
}
.mail-reply__existing {
  margin: 0 0 10px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  font-size: 13px;
  line-height: 1.6;
}
.mail-reply--received p {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  white-space: pre-wrap;
}
.mail-quick-replies {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}
.mail-quick-replies button {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.18));
  background: var(--color-card, #fff);
  color: var(--color-text-secondary, #475569);
  font-size: 12px;
  cursor: pointer;
}
.mail-quick-replies button:hover {
  border-color: var(--accent, #2c3d56);
  color: var(--accent, #2c3d56);
}
.mail-input,
.mail-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 9px 12px;
  border-radius: 8px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.2));
  background: var(--color-card, #fff);
  color: var(--color-text, #1e293b);
  font-size: 14px;
  font-family: inherit;
  outline: none;
}
.mail-textarea {
  resize: vertical;
  line-height: 1.6;
}
.mail-input:focus,
.mail-textarea:focus {
  border-color: var(--accent, #2c3d56);
}
.mail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}
.mail-btn {
  padding: 8px 16px;
  border-radius: 8px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.22));
  background: var(--color-card, #fff);
  color: var(--color-text, #1e293b);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}
.mail-btn--primary {
  background: var(--color-button-bg, var(--accent, #2c3d56));
  border-color: var(--color-button-bg, var(--accent, #2c3d56));
  color: #fff;
}
.mail-btn--primary:hover:not(:disabled) {
  background: var(--color-button-bg-hover, var(--accent-hover, #3d5170));
}
.mail-btn--danger {
  background: var(--color-error, #ef4444);
  border-color: var(--color-error, #ef4444);
  color: #fff;
}
.mail-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.mailbox-empty {
  margin: 28px 12px;
  text-align: center;
  font-size: 13px;
  color: var(--color-text-muted, #94a3b8);
}

@media (max-width: 900px) {
  .mailbox-shell {
    grid-template-columns: 1fr;
  }
  .mailbox-folders {
    flex-direction: row;
    flex-wrap: wrap;
    border-right: none;
    border-bottom: 1px solid var(--color-border, rgba(71, 85, 105, 0.12));
  }
  .mailbox-folders button {
    width: auto;
    flex: 0 0 auto;
  }
  .mailbox-body {
    grid-template-columns: 1fr;
  }
  .mailbox-list-pane {
    border-right: none;
    max-height: none;
  }
  .mailbox-detail-pane {
    max-height: none;
  }
  .is-hidden-mobile {
    display: none;
  }
  .mail-back {
    display: inline-flex;
  }
}
</style>

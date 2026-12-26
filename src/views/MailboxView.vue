<script setup lang="ts">
import type { LetterActivityConfig, LetterRecipient, XiaoxiLetterInboxItem, XiaoxiLetterItem } from '@/api/letter/letter'
import type { NormalMail } from '@/api/mailbox/mailbox'
import type { UserSearchUser } from '@/api/search/searchUsers'
import { Icon } from '@iconify/vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  fetchLetterConfig,
  fetchLetterInbox,
  fetchMyLetters,
  replyXiaoxiLetter,
  reviewXiaoxiLetter,
  xiaoxiLetterCoverURL,
} from '@/api/letter/letter'
import {
  fetchMailboxInbox,
  fetchMailboxSent,
  markNormalMailRead,
  replyNormalMail,
  sendNormalMail,
  sendNormalMailBulk,
} from '@/api/mailbox/mailbox'
import { searchUsers } from '@/api/search/searchUsers'
import { showImg } from '@/components/ImageShower'
import LetterParagraphs from '@/components/LetterParagraphs.vue'
import { showMsg } from '@/components/MessageBox'
import { useMailboxStore } from '@/store/mailboxStore'
import { useUserStore } from '@/store/userStore'
import { defaultAvatarFor } from '@/utils/defaultAvatar'

const props = withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })

let imagePreviewGuard = 0
function previewImage(url: string) {
  const now = Date.now()
  if (now - imagePreviewGuard < 400)
    return
  imagePreviewGuard = now
  showImg(url)
}

const { userInfo, isLogin } = useUserStore()
const { setMailboxUnread } = useMailboxStore()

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
const ACTIVITY_QUICK_REPLIES = [
  '收到啦，谢谢你愿意说出来。',
  '已认真读完，我会好好看看。',
  '谢谢你的信任，祝你新年快乐。',
]
const NORMAL_QUICK_REPLIES = [
  '收到，谢谢你！',
  '好的，我看到啦～',
  '回你啦，之后细聊。',
]

interface UnifiedItem {
  kind: 'normal' | 'activity'
  key: string
  id: number
  createdAt: string
  content: string
  images: string[]
  normal?: NormalMail
  activity?: XiaoxiLetterInboxItem | XiaoxiLetterItem
}

const OFFICIAL_MAIL_ACCOUNT = 'ssemarket@163.com'
const config = ref<LetterActivityConfig | null>(null)
const canBulkSend = computed(() => (userInfo.email || '').trim().toLowerCase() === OFFICIAL_MAIL_ACCOUNT)
// 活动开始前（upcoming）邮件系统里不出现任何活动痕迹；活动进行中/结束后才处理活动信件。
const activityAvailable = computed(() => {
  const phase = config.value?.phase
  return phase === 'active' || phase === 'ended'
})
const canReview = computed(() => activityAvailable.value && (config.value?.canReview ?? false))
const allowedBoxes = computed<LetterRecipient[]>(() => config.value?.boxes ?? [])
const eventCover = xiaoxiLetterCoverURL()

const activeFolder = ref<FolderKey>('inbox')
const inboxBox = ref<'all' | LetterRecipient>('all')
const normalInbox = ref<NormalMail[]>([])
const normalSent = ref<NormalMail[]>([])
const activityInbox = ref<XiaoxiLetterInboxItem[]>([])
const activityPending = ref<XiaoxiLetterInboxItem[]>([])
const activitySent = ref<XiaoxiLetterItem[]>([])
const loading = ref(false)
const selectedKey = ref('')
const mobileDetail = ref(false)
const busy = ref(false)
const replyDraft = ref('')
const reviewReason = ref('')

// 写一封普通站内信（支持搜索用户名选择，也可直接填用户 ID）
const composing = ref(false)
const composeRecipientQuery = ref('')
const composeRecipientResults = ref<UserSearchUser[]>([])
const composeRecipientSearching = ref(false)
const composeSelectedRecipient = ref<UserSearchUser | null>(null)
interface ComposeRecipient { userID: number, name: string, avatarURL: string }
const composeRecipients = ref<ComposeRecipient[]>([])
const composeBulkAll = ref(false)
const composeContent = ref('')
const composeSending = ref(false)
let composeRecipientTimer: ReturnType<typeof setTimeout> | undefined

function normalToItem(m: NormalMail, _folder: 'inbox' | 'sent'): UnifiedItem {
  return {
    kind: 'normal',
    key: `normal-${m.id}`,
    id: m.id,
    createdAt: m.createdAt,
    content: m.content,
    images: m.images,
    normal: m,
  }
}
function activityToItem(l: XiaoxiLetterInboxItem | XiaoxiLetterItem): UnifiedItem {
  return {
    kind: 'activity',
    key: `activity-${l.id}`,
    id: l.id,
    createdAt: l.createdAt,
    content: l.content,
    images: l.images,
    activity: l,
  }
}

const currentList = computed<UnifiedItem[]>(() => {
  if (activeFolder.value === 'pending')
    return activityPending.value.map(activityToItem)
  if (activeFolder.value === 'sent') {
    return [
      ...activitySent.value.map(activityToItem),
      ...normalSent.value.map(m => normalToItem(m, 'sent')),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }
  return [
    ...normalInbox.value.map(m => normalToItem(m, 'inbox')),
    ...activityInbox.value.map(activityToItem),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
})
const selectedItem = computed(() => currentList.value.find(x => x.key === selectedKey.value) || null)
const selectedNormal = computed(() => selectedItem.value?.normal || null)
const selectedActivity = computed(() => selectedItem.value?.activity || null)
const selectedSender = computed(() => {
  const activity = selectedActivity.value
  if (activity && 'sender' in activity)
    return (activity as XiaoxiLetterInboxItem).sender
  return null
})
const normalIsReceived = computed(() =>
  activeFolder.value === 'inbox' && !!selectedNormal.value && selectedNormal.value.recipientID === userInfo.userID,
)

function letterCover(item: UnifiedItem | null) {
  if (!item)
    return eventCover
  if (item.activity && item.activity.coverUrl)
    return item.activity.coverUrl
  return eventCover
}
function avatarOf(user?: { userID: number, avatarURL?: string } | null) {
  if (!user)
    return defaultAvatarFor(0)
  return user.avatarURL || defaultAvatarFor(user.userID)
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
    return normalSent.value.length + activitySent.value.length
  if (folder === 'pending')
    return activityPending.value.length
  return normalInbox.value.length + activityInbox.value.length
}
function unreadCount() {
  return normalInbox.value.filter(m => !m.isRead).length
}

function selectFolder(folder: FolderKey) {
  if (folder === 'pending' && !canReview.value)
    return
  composing.value = false
  activeFolder.value = folder
  replyDraft.value = ''
  reviewReason.value = ''
  mobileDetail.value = false
  const list = currentList.value
  selectedKey.value = list.length ? list[0].key : ''
}

function selectItem(item: UnifiedItem) {
  composing.value = false
  selectedKey.value = item.key
  replyDraft.value = ''
  reviewReason.value = ''
  mobileDetail.value = true
  if (item.kind === 'normal' && item.normal && activeFolder.value === 'inbox' && !item.normal.isRead) {
    item.normal.isRead = true
    setMailboxUnread(normalInbox.value.filter(m => !m.isRead).length)
    void markNormalMailRead(item.id)
  }
}

async function loadActivityInbox() {
  if (!canReview.value)
    return
  const [delivered, pending] = await Promise.all([
    fetchLetterInbox(inboxBox.value, 'delivered'),
    fetchLetterInbox(inboxBox.value, 'pending_review'),
  ])
  activityInbox.value = delivered
  activityPending.value = pending
}

async function reload() {
  if (!isLogin.value)
    return
  loading.value = true
  try {
    const [nIn, nSent, aSent] = await Promise.all([
      fetchMailboxInbox(),
      fetchMailboxSent(),
      activityAvailable.value ? fetchMyLetters() : Promise.resolve([]),
    ])
    normalInbox.value = nIn
    normalSent.value = nSent
    setMailboxUnread(nIn.filter(m => !m.isRead).length)
    activitySent.value = aSent
    if (canReview.value) {
      await loadActivityInbox()
    }
    else {
      activityInbox.value = []
      activityPending.value = []
    }
    const list = currentList.value
    if (!list.some(x => x.key === selectedKey.value))
      selectedKey.value = list.length ? list[0].key : ''
  }
  finally {
    loading.value = false
  }
}

async function changeBox(box: 'all' | LetterRecipient) {
  inboxBox.value = box
  await loadActivityInbox()
  const list = currentList.value
  if (!list.some(x => x.key === selectedKey.value))
    selectedKey.value = list.length ? list[0].key : ''
}

// ---------------- 活动信件：复核 / 回信 ----------------
async function handleReview(action: 'approve' | 'reject') {
  const letter = selectedActivity.value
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
    selectedKey.value = list.length ? list[0].key : ''
    mobileDetail.value = false
  }
  finally {
    busy.value = false
  }
}

async function sendActivityReply() {
  const letter = selectedActivity.value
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

// ---------------- 普通信件：写信 / 回信 ----------------
function openCompose() {
  composing.value = true
  mobileDetail.value = true
  composeRecipientQuery.value = ''
  composeRecipientResults.value = []
  composeSelectedRecipient.value = null
  composeRecipients.value = []
  composeBulkAll.value = false
  composeContent.value = ''
  replyDraft.value = ''
}

function closeCompose() {
  composing.value = false
  mobileDetail.value = false
}

function onComposeRecipientInput(e: Event) {
  const value = (e.target as HTMLInputElement).value
  composeRecipientQuery.value = value
  composeSelectedRecipient.value = null
  clearTimeout(composeRecipientTimer)
  const q = value.trim()
  if (!q || /^\d+$/.test(q)) {
    composeRecipientResults.value = []
    composeRecipientSearching.value = false
    return
  }
  composeRecipientSearching.value = true
  composeRecipientTimer = setTimeout(async () => {
    const users = await searchUsers(q, 6)
    if (composeRecipientQuery.value.trim() !== q)
      return
    composeRecipientResults.value = users
    composeRecipientSearching.value = false
  }, 280)
}

function chooseComposeRecipient(user: UserSearchUser) {
  if (canBulkSend.value) {
    if (!composeRecipients.value.some(x => x.userID === user.userID))
      composeRecipients.value.push({ userID: user.userID, name: user.name, avatarURL: user.avatarURL })
    composeRecipientQuery.value = ''
    composeRecipientResults.value = []
    composeRecipientSearching.value = false
    return
  }
  composeSelectedRecipient.value = user
  composeRecipientQuery.value = user.name
  composeRecipientResults.value = []
  composeRecipientSearching.value = false
}

function removeComposeRecipient(id: number) {
  composeRecipients.value = composeRecipients.value.filter(x => x.userID !== id)
}

function addComposeTypedRecipient() {
  if (!canBulkSend.value)
    return
  const id = Number.parseInt(composeRecipientQuery.value.trim(), 10)
  if (!Number.isFinite(id) || id <= 0) {
    showMsg('请输入有效的用户 ID')
    return
  }
  if (id === userInfo.userID) {
    showMsg('不能给自己写信')
    return
  }
  if (!composeRecipients.value.some(x => x.userID === id))
    composeRecipients.value.push({ userID: id, name: `用户 ${id}`, avatarURL: '' })
  composeRecipientQuery.value = ''
  composeRecipientResults.value = []
}

async function submitCompose() {
  if (composeSending.value)
    return
  const content = composeContent.value.trim()
  if (!content) {
    showMsg('请填写正文')
    return
  }
  if (canBulkSend.value && (composeBulkAll.value || composeRecipients.value.length > 0)) {
    composeSending.value = true
    try {
      const res = await sendNormalMailBulk({
        recipientIDs: composeBulkAll.value ? [] : composeRecipients.value.map(u => u.userID),
        allUsers: composeBulkAll.value,
        subject: '站内信',
        content,
        images: [],
      })
      const count = res.count ?? 0
      showMsg(count > 0 ? `${res.message}（共 ${count} 位）` : res.message)
      if (!res.ok)
        return
      composing.value = false
      mobileDetail.value = true
      activeFolder.value = 'sent'
      await reload()
      const list = currentList.value
      selectedKey.value = list.length ? list[0].key : ''
    }
    finally {
      composeSending.value = false
    }
    return
  }
  if (!composeSelectedRecipient.value && composeRecipientResults.value.length) {
    showMsg('请从搜索结果中选择收信人')
    return
  }
  const recipientID = composeSelectedRecipient.value
    ? composeSelectedRecipient.value.userID
    : Number.parseInt(composeRecipientQuery.value.trim(), 10)
  if (!Number.isFinite(recipientID) || recipientID <= 0) {
    showMsg('请搜索用户名并选择收信人，或直接填写用户 ID')
    return
  }
  if (recipientID === userInfo.userID) {
    showMsg('不能给自己写信')
    return
  }
  composeSending.value = true
  try {
    const res = await sendNormalMail({
      recipientID,
      subject: '站内信',
      content,
      images: [],
    })
    showMsg(res.message)
    if (!res.ok)
      return
    composing.value = false
    mobileDetail.value = true
    activeFolder.value = 'sent'
    await reload()
    const list = currentList.value
    const target = res.id ? list.find(x => x.kind === 'normal' && x.id === res.id) : null
    selectedKey.value = target ? target.key : (list.length ? list[0].key : '')
  }
  finally {
    composeSending.value = false
  }
}

async function sendNormalReply() {
  const mail = selectedNormal.value
  if (!mail || busy.value)
    return
  const text = replyDraft.value.trim()
  if (!text) {
    showMsg('先写一句回复内容吧')
    return
  }
  busy.value = true
  try {
    const res = await replyNormalMail(mail.id, text)
    showMsg(res.message)
    if (res.ok) {
      replyDraft.value = ''
      await reload()
    }
  }
  finally {
    busy.value = false
  }
}

function useQuickReply(text: string) {
  replyDraft.value = text
}

onBeforeUnmount(() => {
  clearTimeout(composeRecipientTimer)
})

onMounted(async () => {
  if (!isLogin.value)
    return
  config.value = await fetchLetterConfig()
  activeFolder.value = 'inbox'
  await reload()
  selectFolder('inbox')
})
</script>

<template>
  <div class="mailbox-page" :class="{ 'mailbox-page--embedded': props.embedded }">
    <header class="mailbox-head">
      <div class="mailbox-head__title">
        <h1>信箱</h1>
        <p>{{ activityAvailable ? '普通信件与活动信件' : '与同学互寄的站内信件' }}</p>
      </div>
      <div class="mailbox-head__actions">
        <button type="button" class="mailbox-compose" @click="openCompose">
          <Icon icon="tabler:pencil-plus" width="16" height="16" aria-hidden="true" />
          写一封信
        </button>
      </div>
    </header>

    <div class="mailbox-shell">
      <aside class="mailbox-folders">
        <button type="button" :class="{ 'is-active': activeFolder === 'inbox' }" @click="selectFolder('inbox')">
          <Icon icon="tabler:inbox" width="17" height="17" aria-hidden="true" />
          <span>收件箱</span>
          <em v-if="unreadCount() > 0" class="mail-unread-dot">{{ unreadCount() }}</em>
          <em v-else>{{ folderCount('inbox') }}</em>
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
        <button type="button" :class="{ 'is-active': activeFolder === 'sent' }" @click="selectFolder('sent')">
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
            {{ activeFolder === 'sent' ? '还没有寄出的信件，点右上角写一封吧。' : activeFolder === 'pending' ? '没有待复核的信件。' : '收件箱是空的。' }}
          </p>
          <ul v-else class="mailbox-list">
            <li v-for="item in currentList" :key="item.key">
              <button
                type="button"
                class="mailbox-item"
                :class="{
                  'is-selected': selectedKey === item.key,
                  'is-unread': item.kind === 'normal' && activeFolder === 'inbox' && item.normal && !item.normal.isRead,
                }"
                @click="selectItem(item)"
              >
                <img
                  v-if="item.kind === 'activity'"
                  class="mailbox-item__cover"
                  :src="letterCover(item)"
                  alt=""
                  aria-hidden="true"
                >
                <span v-else class="mailbox-item__avatar" aria-hidden="true">
                  <img
                    :src="avatarOf(activeFolder === 'inbox' ? item.normal?.sender : item.normal?.recipient)"
                    alt=""
                  >
                </span>
                <span class="mailbox-item__main">
                  <template v-if="item.kind === 'normal' && item.normal">
                    <span class="mailbox-item__top">
                      <strong>
                        {{ activeFolder === 'inbox' ? (item.normal.sender.name || '用户') : (item.normal.recipient.name || '用户') }}
                      </strong>
                      <time>{{ formatTime(item.createdAt) }}</time>
                    </span>
                    <span v-if="item.normal.subject && item.normal.subject !== '站内信'" class="mailbox-item__subject">{{ item.normal.subject }}</span>
                    <span class="mailbox-item__snippet">{{ item.normal.content }}</span>
                    <span class="mailbox-item__meta">
                      <span class="mail-tag mail-tag--normal">普通信件</span>
                      <span v-if="activeFolder === 'inbox' && !item.normal.isRead" class="mail-unread-label">未读</span>
                    </span>
                  </template>
                  <template v-else-if="item.activity">
                    <span class="mailbox-item__top">
                      <strong v-if="'sender' in item.activity">
                        {{ item.activity.anonymous ? '一位 SSE 同学' : (item.activity.sender.name || '一位 SSE 同学') }}
                        <small>（真实账号：{{ item.activity.sender.name }}）</small>
                      </strong>
                      <strong v-else>活动信件 · 致 {{ RECIPIENT_LABELS[item.activity.recipientType] }}</strong>
                      <time>{{ formatTime(item.createdAt) }}</time>
                    </span>
                    <span class="mailbox-item__snippet">{{ item.activity.status === 'rejected' ? '含不当用语，可修改后再寄' : item.activity.content }}</span>
                    <span class="mailbox-item__meta">
                      <span class="mail-tag">活动信件</span>
                      <span v-if="activeFolder !== 'sent'" class="mail-tag">致 {{ RECIPIENT_LABELS[item.activity.recipientType] }}</span>
                      <span v-if="activeFolder === 'sent'" class="mail-status" :class="`mail-status--${item.activity.status}`">{{ STATUS_LABELS[item.activity.status] || item.activity.status }}</span>
                      <span v-if="item.activity.reply" class="mail-tag mail-tag--done">已回信</span>
                      <span v-if="item.activity.wishWall" class="mail-tag mail-tag--soft">愿意上墙</span>
                    </span>
                  </template>
                </span>
              </button>
            </li>
          </ul>
        </section>

        <section class="mailbox-detail-pane" :class="{ 'is-hidden-mobile': !mobileDetail }">
          <!-- 写一封普通信 -->
          <div v-if="composing" class="mail-detail mail-compose">
            <button type="button" class="mail-back" @click="closeCompose">
              <Icon icon="tabler:arrow-left" width="16" height="16" aria-hidden="true" />
              返回
            </button>
            <h2>写一封站内信</h2>
            <p class="mail-hint">
              {{ canBulkSend ? '官方账号支持批量发信：可多选收信人，或直接群发全体用户。' : '搜索用户名选择收信人，也可以直接填写对方用户 ID。' }}
              普通信件直接进入对方收件箱。
            </p>
            <label v-if="canBulkSend" class="mail-bulk-toggle">
              <input v-model="composeBulkAll" type="checkbox">
              <span>群发全体用户（不含自己）</span>
            </label>
            <div v-if="!composeBulkAll" class="mail-field">
              <label>{{ canBulkSend ? '收信人（可多选）' : '收信人' }}</label>
              <div class="mail-recipient-input-row">
                <input
                  :value="composeRecipientQuery"
                  class="mail-input"
                  :placeholder="canBulkSend ? '搜索用户名添加，或输入用户 ID 后添加' : '搜索用户名，或直接输入用户 ID'"
                  @input="onComposeRecipientInput"
                  @keydown.enter.prevent="addComposeTypedRecipient"
                >
                <button
                  v-if="canBulkSend && /^\d+$/.test(composeRecipientQuery.trim())"
                  type="button"
                  class="mail-btn"
                  @click="addComposeTypedRecipient"
                >
                  添加
                </button>
              </div>
              <div v-if="composeRecipientSearching" class="mail-hint">搜索中…</div>
              <div v-if="composeRecipientResults.length" class="mail-recipient-results">
                <button
                  v-for="u in composeRecipientResults"
                  :key="u.userID"
                  type="button"
                  class="mail-recipient-option"
                  @click="chooseComposeRecipient(u)"
                >
                  <img :src="avatarOf(u)" alt="">
                  <span>{{ u.name }}</span>
                  <small>ID {{ u.userID }}</small>
                </button>
              </div>
              <div v-if="canBulkSend && composeRecipients.length" class="mail-recipient-chips">
                <span v-for="u in composeRecipients" :key="u.userID" class="mail-recipient-chip">
                  <img :src="avatarOf(u)" alt="">
                  <span>{{ u.name }}（ID {{ u.userID }}）</span>
                  <button type="button" aria-label="移除收信人" @click="removeComposeRecipient(u.userID)">×</button>
                </span>
              </div>
              <div v-if="!canBulkSend && composeSelectedRecipient" class="mail-selected-recipient">
                <img :src="avatarOf(composeSelectedRecipient)" alt="">
                <span>寄给：{{ composeSelectedRecipient.name }}（ID {{ composeSelectedRecipient.userID }}）</span>
              </div>
            </div>
            <div class="mail-field">
              <label>内容</label>
              <textarea v-model="composeContent" class="mail-textarea" rows="7" maxlength="2000" placeholder="写点什么吧…" />
            </div>
            <div class="mail-actions">
              <button type="button" class="mail-btn mail-btn--primary" :disabled="composeSending" @click="submitCompose">
                {{ composeSending ? '寄信中…' : '寄出' }}
              </button>
              <button type="button" class="mail-btn" @click="closeCompose">取消</button>
            </div>
          </div>

          <!-- 普通信件详情 -->
          <div v-else-if="selectedNormal" class="mail-detail">
            <button type="button" class="mail-back" @click="mobileDetail = false">
              <Icon icon="tabler:arrow-left" width="16" height="16" aria-hidden="true" />
              返回列表
            </button>
            <header class="mail-detail__head">
              <div>
                <h2>{{ selectedNormal.subject && selectedNormal.subject !== '站内信' ? selectedNormal.subject : '站内信' }}</h2>
                <p class="mail-detail__sub">
                  {{ selectedNormal.sender.name || '用户' }} → {{ selectedNormal.recipient.name || '用户' }} · {{ formatTime(selectedNormal.createdAt) }}
                </p>
              </div>
              <div class="mail-detail__tags">
                <span class="mail-tag mail-tag--normal">普通信件</span>
              </div>
            </header>
            <LetterParagraphs class="mail-content" :text="selectedNormal.content" />
            <div v-if="selectedNormal.images.length" class="mail-images">
              <img v-for="url in selectedNormal.images" :key="url" :src="url" alt="信件附图" title="点击查看大图" @click.stop="previewImage(url)">
            </div>

            <div v-if="normalIsReceived" class="mail-reply">
              <h3><Icon icon="tabler:reply" width="16" height="16" aria-hidden="true" /> 回信</h3>
              <div class="mail-quick-replies">
                <button v-for="text in NORMAL_QUICK_REPLIES" :key="text" type="button" @click="useQuickReply(text)">
                  {{ text }}
                </button>
              </div>
              <textarea v-model="replyDraft" class="mail-textarea" rows="4" maxlength="2000" placeholder="写一句回信…" />
              <div class="mail-actions">
                <button type="button" class="mail-btn mail-btn--primary" :disabled="busy" @click="sendNormalReply">
                  发送回信
                </button>
              </div>
            </div>
            <p v-else-if="activeFolder === 'sent'" class="mail-hint">对方回信后会出现在你的「收件箱」里。</p>
          </div>

          <!-- 活动信件详情 -->
          <div v-else-if="selectedActivity && selectedItem?.kind === 'activity'" class="mail-detail">
            <button type="button" class="mail-back" @click="mobileDetail = false">
              <Icon icon="tabler:arrow-left" width="16" height="16" aria-hidden="true" />
              返回列表
            </button>
            <div class="mail-cover-wrap">
              <img class="mail-cover" :src="letterCover(selectedItem)" alt="信件封面">
            </div>
            <header class="mail-detail__head">
              <div>
                <h2 v-if="selectedSender">
                  来自 {{ selectedActivity.anonymous ? '一位 SSE 同学' : (selectedSender.name || '一位 SSE 同学') }}
                </h2>
                <h2 v-else>
                  致 {{ RECIPIENT_LABELS[selectedActivity.recipientType] }}
                </h2>
                <p class="mail-detail__sub">
                  {{ formatTime(selectedActivity.createdAt) }}
                  <template v-if="selectedSender">
                    · 真实账号：{{ selectedSender.name }}（ID {{ selectedSender.userID }}，{{ selectedSender.email || '无邮箱' }}）
                  </template>
                </p>
              </div>
              <div class="mail-detail__tags">
                <span class="mail-tag">活动信件</span>
                <span v-if="activeFolder !== 'sent' || selectedActivity.status !== 'approved'" class="mail-status" :class="`mail-status--${selectedActivity.status}`">
                  {{ STATUS_LABELS[selectedActivity.status] || selectedActivity.status }}
                </span>
                <span class="mail-tag">致 {{ RECIPIENT_LABELS[selectedActivity.recipientType] }}</span>
                <span v-if="selectedActivity.anonymous" class="mail-tag">匿名</span>
                <span v-if="selectedActivity.wishWall" class="mail-tag mail-tag--soft">愿意登信箱墙</span>
              </div>
            </header>

            <div v-if="selectedActivity.status === 'rejected'" class="mail-reject-notice">
              <Icon icon="tabler:alert-circle" width="16" height="16" aria-hidden="true" />
              含不当用语，可修改后再寄
            </div>
            <LetterParagraphs v-else class="mail-content" :text="selectedActivity.content" />

            <div v-if="selectedActivity.images.length" class="mail-images">
              <img v-for="url in selectedActivity.images" :key="url" :src="url" alt="信件附图" title="点击查看大图" @click.stop="previewImage(url)">
            </div>

            <p v-if="activeFolder !== 'sent' && selectedActivity.reason" class="mail-hint">
              审核理由：{{ selectedActivity.reason }}
            </p>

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

            <div v-if="activeFolder === 'inbox' && selectedActivity.status === 'approved'" class="mail-reply">
              <h3><Icon icon="tabler:reply" width="16" height="16" aria-hidden="true" /> 回信</h3>
              <div v-if="selectedActivity.reply" class="mail-reply__existing">
                <span class="mail-reply__existing-label">已回信</span>
                <LetterParagraphs :text="selectedActivity.reply" />
              </div>
              <div class="mail-quick-replies">
                <button v-for="text in ACTIVITY_QUICK_REPLIES" :key="text" type="button" @click="useQuickReply(text)">
                  {{ text }}
                </button>
              </div>
              <textarea
                v-model="replyDraft"
                class="mail-textarea"
                rows="4"
                :placeholder="selectedActivity.reply ? '可以修改已有回复…' : '写一句回信，写信人会在信箱里看到…'"
              />
              <div class="mail-actions">
                <button type="button" class="mail-btn mail-btn--primary" :disabled="busy" @click="sendActivityReply">
                  {{ selectedActivity.reply ? '更新回信' : '发送回信' }}
                </button>
              </div>
            </div>

            <div v-if="activeFolder === 'sent' && selectedActivity.reply" class="mail-reply mail-reply--received">
              <h3><Icon icon="tabler:message-2-heart" width="16" height="16" aria-hidden="true" /> 收信人的回信</h3>
              <LetterParagraphs :text="selectedActivity.reply" />
            </div>
          </div>

          <div v-else class="mailbox-detail-empty">
            <Icon icon="tabler:mail" width="28" height="28" aria-hidden="true" />
            <p>选择一封信查看内容，或点右上角「写一封信」</p>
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
.mailbox-head__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.mailbox-activity {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.18));
  background: var(--color-card, #fff);
  color: var(--color-text-secondary, #475569);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
}
.mailbox-activity:hover {
  border-color: var(--accent, #2c3d56);
  color: var(--accent, #2c3d56);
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
  cursor: pointer;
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
.mail-unread-dot {
  min-width: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--color-unread, #ef4444);
  color: #fff;
  text-align: center;
  line-height: 18px;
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
.mailbox-item.is-unread .mailbox-item__subject,
.mailbox-item.is-unread .mailbox-item__top strong {
  font-weight: 700;
}
.mailbox-item__cover {
  width: 38px;
  height: 34px;
  object-fit: contain;
  flex: 0 0 auto;
  margin-top: 2px;
}
.mailbox-item__avatar {
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  border-radius: 50%;
  overflow: hidden;
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
}
.mailbox-item__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.mailbox-item__main {
  display: flex;
  flex-direction: column;
  gap: 3px;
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
.mailbox-item__subject {
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
  align-items: center;
}
.mail-tag {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  color: var(--accent, #2c3d56);
  font-size: 11px;
  font-weight: 600;
}
.mail-tag--normal {
  background: var(--color-info-soft, rgba(59, 130, 246, 0.1));
  color: var(--color-info, #3b82f6);
}
.mail-tag--soft {
  background: var(--color-warning-soft, rgba(245, 158, 11, 0.1));
  color: var(--color-warning, #f59e0b);
}
.mail-tag--done {
  background: var(--color-success-soft, rgba(16, 185, 129, 0.1));
  color: var(--color-success, #10b981);
}
.mail-unread-label {
  font-size: 11px;
  color: var(--color-unread, #ef4444);
  font-weight: 600;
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
  line-height: 1.85;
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
  cursor: zoom-in;
}
.mail-hint {
  margin: 12px 0 0;
  font-size: 12px;
  color: var(--color-text-muted, #64748b);
  line-height: 1.6;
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
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  font-size: 14px;
  line-height: 1.85;
}
.mail-reply__existing-label {
  display: inline-block;
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-secondary, #475569);
}
.mail-reply--received :deep(.letter-paragraphs) {
  font-size: 14px;
  line-height: 1.85;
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

.mail-compose h2 {
  margin: 0 0 4px;
  font-size: 20px;
}
.mail-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 14px;
}
.mail-field > label {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-secondary, #475569);
}
.mail-recipient-results {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.16));
  border-radius: 8px;
  overflow: hidden;
  background: var(--color-card, #fff);
}
.mail-recipient-option {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border: none;
  background: transparent;
  color: var(--color-text, #1e293b);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.mail-recipient-option:hover {
  background: var(--color-hover, rgba(44, 61, 86, 0.06));
}
.mail-recipient-option img,
.mail-selected-recipient img {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  object-fit: cover;
}
.mail-recipient-option small {
  margin-left: auto;
  color: var(--color-text-muted, #94a3b8);
}
.mail-selected-recipient {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  font-size: 13px;
}
.mail-bulk-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  font-size: 13px;
  font-weight: 500;
  color: var(--color-text-secondary, #475569);
  cursor: pointer;
}
.mail-recipient-input-row {
  display: flex;
  gap: 8px;
  align-items: center;
}
.mail-recipient-input-row .mail-input {
  flex: 1;
  min-width: 0;
}
.mail-recipient-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.mail-recipient-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px 4px 5px;
  border-radius: 999px;
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  color: var(--color-text, #1e293b);
  font-size: 12px;
}
.mail-recipient-chip img {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  object-fit: cover;
}
.mail-recipient-chip button {
  border: none;
  background: transparent;
  color: var(--color-text-muted, #64748b);
  font-size: 14px;
  line-height: 1;
  padding: 0 2px;
  cursor: pointer;
}
.mail-recipient-chip button:hover {
  color: var(--color-error, #ef4444);
}
.mail-images-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}
.mail-thumb {
  position: relative;
  width: 68px;
  height: 68px;
  border-radius: 8px;
  overflow: hidden;
  background: var(--chat-bg-highlight, #f1f5f9);
}
.mail-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.mail-thumb button {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: none;
  background: rgba(15, 23, 42, 0.7);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.mail-upload-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  width: 68px;
  height: 68px;
  border-radius: 8px;
  border: 1.5px dashed var(--color-border-strong, rgba(71, 85, 105, 0.32));
  background: transparent;
  color: var(--color-text-muted, #64748b);
  font-size: 11px;
  cursor: pointer;
}

.mailbox-empty {
  margin: 28px 12px;
  text-align: center;
  font-size: 13px;
  color: var(--color-text-muted, #94a3b8);
}

/* 嵌入「消息」页时占满面板，高度交给内部滚动 */
.mailbox-page--embedded {
  flex: 1 1 auto;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 10px 12px 12px;
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
}
.mailbox-page--embedded .mailbox-head {
  flex-shrink: 0;
  margin-bottom: 10px;
}
.mailbox-page--embedded .mailbox-shell {
  flex: 1 1 auto;
  min-height: 0;
  grid-template-rows: minmax(0, 1fr);
}
.mailbox-page--embedded .mailbox-body {
  min-height: 0;
  grid-template-rows: minmax(0, 1fr);
}
.mailbox-page--embedded .mailbox-list-pane {
  min-height: 0;
  overflow: hidden;
}
.mailbox-page--embedded .mailbox-list {
  flex: 1 1 auto;
  min-height: 0;
  max-height: none;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}
.mailbox-page--embedded .mailbox-detail-pane {
  min-height: 0;
  max-height: none;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

@media (max-width: 900px) {
  .mailbox-page {
    padding: 12px 10px 24px;
  }
  .mailbox-head {
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 10px;
  }
  .mailbox-head h1 {
    margin-bottom: 2px;
    font-size: 20px;
  }
  .mailbox-head__actions {
    margin-left: auto;
  }
  .mailbox-shell {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .mailbox-folders {
    flex-direction: row;
    flex-wrap: nowrap;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    padding: 8px;
    border-right: none;
    border-bottom: 1px solid var(--color-border, rgba(71, 85, 105, 0.12));
  }
  .mailbox-folders button {
    width: auto;
    flex: 0 0 auto;
    padding: 8px 10px;
    white-space: nowrap;
  }
  .mailbox-body {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
  }
  .mailbox-list-pane {
    flex: 1 1 auto;
    min-height: 0;
    border-right: none;
    max-height: none;
  }
  .mailbox-list {
    flex: 1 1 auto;
    min-height: 0;
    max-height: none;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
  }
  .mailbox-detail-pane {
    flex: 1 1 auto;
    min-height: 0;
    max-height: none;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    padding: 12px 14px 20px;
  }
  .mailbox-page--embedded {
    padding: 8px 10px;
    height: 100%;
    overflow: hidden;
  }
  .mailbox-page--embedded .mailbox-head {
    justify-content: flex-end;
    margin-bottom: 8px;
  }
  .mailbox-page--embedded .mailbox-head__title {
    display: none;
  }
  .mailbox-page--embedded .mailbox-head__actions {
    margin-left: 0;
    width: 100%;
    justify-content: flex-end;
  }
  .mailbox-page--embedded .mailbox-head__actions > * {
    flex: 1 1 0;
    justify-content: center;
  }
  .mail-input,
  .mail-textarea {
    font-size: 16px;
  }
  .mail-back {
    padding: 7px 12px;
    font-size: 14px;
  }
  .is-hidden-mobile {
    display: none;
  }
  .mail-back {
    display: inline-flex;
  }
}
</style>

<script setup lang="ts">
import type { LetterActivityConfig, LetterRecipient, SendLetterResult, XiaoxiLetterWallItem } from '@/api/letter/letter'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  fetchLetterConfig,
  fetchLetterWall,
  sendXiaoxiLetter,
  uploadLetterImage,
  xiaoxiLetterCoverURL,
} from '@/api/letter/letter'
import { showImg } from '@/components/ImageShower'
import LetterParagraphs from '@/components/LetterParagraphs.vue'
import { showMsg } from '@/components/MessageBox'
import { useUserStore } from '@/store/userStore'

const router = useRouter()
const { isLogin } = useUserStore()
const bannerURL = `${import.meta.env.BASE_URL}letters/xiaoxi-letter-banner.png`

type TabKey = 'write' | 'wall'
const activeTab = ref<TabKey>('write')

const RECIPIENT_LABELS: Record<LetterRecipient, string> = {
  counselor: '导员',
  dean: '苏院',
  teacher: '其他老师',
}
const RECIPIENT_HINTS: Record<LetterRecipient, string> = {
  counselor: '写给导员，由导员亲自查看',
  dean: '写给苏院，由苏院亲自查看',
  teacher: '请在正文写清是哪位老师、哪个院系，小汐整理后请导员帮忙转接',
}
const STATUS_LABELS: Record<string, string> = {
  pending_review: '待复核',
  approved: '已送达',
  rejected: '未通过',
}

const letterConfig = ref<LetterActivityConfig | null>(null)
const configLoaded = ref(false)
const activityPhase = computed(() => letterConfig.value?.phase ?? 'active')
const activityActive = computed(() => letterConfig.value?.active ?? true)
const activityTimeText = computed(() => {
  const start = letterConfig.value?.startTime
  const end = letterConfig.value?.endTime
  if (!start && !end)
    return ''
  return `${start ? formatTime(start) : '即日起'} 至 ${end ? formatTime(end) : '长期'}`
})

// ---------------- 写信 ----------------
const recipient = ref<LetterRecipient>('counselor')
const content = ref('')
const images = ref<string[]>([])
const anonymous = ref(false)
const wishWall = ref(false)
const badgeCode = ref('xiaoxi-postman-2027')
const BADGE_OPTIONS = [
  {
    code: 'xiaoxi-postman-2027',
    name: '小汐信使',
    image: `${import.meta.env.BASE_URL}badges/xiaoxi-postman-2027-1.png`,
  },
  {
    code: 'xiaoxi-postman-2027-b',
    name: '小汐信使·珍藏',
    image: `${import.meta.env.BASE_URL}badges/xiaoxi-postman-2027-2.png`,
  },
]
const selectedBadgeName = computed(() =>
  BADGE_OPTIONS.find(b => b.code === badgeCode.value)?.name || '小汐信使',
)
const uploading = ref(false)
const sending = ref(false)
const lastResult = ref<SendLetterResult | null>(null)
const formError = ref('')

const charCount = computed(() => Array.from(content.value).length)
const fileInput = ref<HTMLInputElement | null>(null)

function onContentInput(e: Event) {
  const el = e.target as HTMLTextAreaElement
  content.value = el.value
}

async function onPickImages(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (!files.length)
    return
  const remain = 9 - images.value.length
  if (remain <= 0) {
    showMsg('最多可附带 9 张图片')
    return
  }
  uploading.value = true
  try {
    for (const file of files.slice(0, remain)) {
      const url = await uploadLetterImage(file)
      if (url)
        images.value.push(url)
      else
        showMsg(`图片 ${file.name} 上传失败`)
    }
  }
  finally {
    uploading.value = false
  }
}

function removeImage(idx: number) {
  images.value.splice(idx, 1)
}

function pickRecipient(next: LetterRecipient) {
  recipient.value = next
  formError.value = ''
}

function goLogin() {
  void router.push({ path: '/auth/login', query: { redirect: '/xiaoxi-letter' } })
}

async function submitLetter() {
  if (sending.value || uploading.value)
    return
  if (!activityActive.value) {
    formError.value = activityPhase.value === 'upcoming' ? '活动尚未开始，敬请期待' : '活动已结束，感谢参与'
    return
  }
  formError.value = ''
  const text = content.value.trim()
  if (Array.from(text).length < 1) {
    formError.value = '写点想说的话吧'
    return
  }
  sending.value = true
  try {
    const result = await sendXiaoxiLetter({
      recipientType: recipient.value,
      content: text,
      images: images.value,
      coverUrl: xiaoxiLetterCoverURL(),
      anonymous: anonymous.value,
      wishWall: wishWall.value,
      badgeCode: badgeCode.value,
    })
    if (!result) {
      formError.value = '寄信失败，请稍后重试'
      return
    }
    if (result.error) {
      formError.value = result.error
      return
    }
    lastResult.value = result
    if (result.status === 'rejected') {
      formError.value = result.notice || '含不当用语，可修改后再寄'
      showMsg(formError.value)
    }
    else {
      showMsg(result.message || '小汐已收到你的信')
      content.value = ''
      images.value = []
      wishWall.value = false
      await loadWall()
    }
  }
  finally {
    sending.value = false
  }
}

// ---------------- 信箱墙 ----------------
let imagePreviewGuard = 0
function previewImage(url: string) {
  const now = Date.now()
  if (now - imagePreviewGuard < 400)
    return
  imagePreviewGuard = now
  showImg(url)
}

const wallLetters = ref<XiaoxiLetterWallItem[]>([])
const loadingWall = ref(false)
const expandedReplyIds = ref<Record<number, boolean>>({})

function toggleReply(id: number) {
  expandedReplyIds.value = {
    ...expandedReplyIds.value,
    [id]: !expandedReplyIds.value[id],
  }
}

async function loadWall() {
  loadingWall.value = true
  try {
    wallLetters.value = await fetchLetterWall()
  }
  finally {
    loadingWall.value = false
  }
}

function formatTime(iso?: string) {
  if (!iso)
    return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime()))
    return iso
  return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

// ---------------- 活动配置 ----------------
async function loadConfig() {
  if (!isLogin.value) {
    configLoaded.value = true
    return
  }
  try {
    const cfg = await fetchLetterConfig()
    if (cfg)
      letterConfig.value = cfg
  }
  catch {
    // 配置读取失败时保留默认状态，发送接口仍会按后端配置校验时间窗
  }
  finally {
    configLoaded.value = true
  }
}

function switchTab(tab: TabKey) {
  activeTab.value = tab
  if (tab === 'wall')
    void loadWall()
}

onMounted(async () => {
  void loadWall()
  if (isLogin.value)
    await loadConfig()
})
</script>

<template>
  <div class="letter-page">
    <section class="letter-hero" :style="{ '--letter-banner': `url(${bannerURL})` }">
      <div class="letter-hero__glow" aria-hidden="true" />
      <div class="letter-hero__inner">
        <div class="letter-hero__badge">
          <Icon icon="tabler:mail-heart" width="18" height="18" aria-hidden="true" />
          2027 新年信箱
        </div>
        <h1>小汐有话说</h1>
        <p class="letter-hero__lead">
          有些话不想在群里公开问，也不好意思单独找老师？把想说的话交给小汐，由她替你转达。
          可以署名，也可以只留一句「一位 SSE 同学」。
        </p>
        <p class="letter-hero__sub">
          小汐会先替你把关内容，再送到收信人的信箱；每一封都会被读到，但不保证每封都有回音。
        </p>
        <p v-if="activityTimeText" class="letter-hero__time">
          活动时间：{{ activityTimeText }}
        </p>
      </div>
    </section>

    <div v-if="!isLogin" class="letter-login-card">
      <Icon icon="tabler:lock" width="26" height="26" aria-hidden="true" />
      <p>登录主站后就可以给导员、苏院或其他老师写一封信。</p>
      <button type="button" class="letter-btn letter-btn--primary" @click="goLogin">
        去登录
      </button>
    </div>

    <template v-else>
      <section v-if="!configLoaded" class="letter-card">
        <p class="letter-empty">加载中…</p>
      </section>
      <section v-else-if="!activityActive" class="letter-card">
        <div class="letter-inactive">
          <Icon :icon="activityPhase === 'upcoming' ? 'tabler:calendar-time' : 'tabler:calendar-off'" width="28" height="28" aria-hidden="true" />
          <h2>{{ activityPhase === 'upcoming' ? '还不到活动时间' : '活动已结束' }}</h2>
          <p v-if="activityPhase === 'upcoming'">
            小汐有话说 · 2027 新年信箱的活动时间为{{ activityTimeText ? ` ${activityTimeText} ` : '活动开始后' }}，现在还没到活动时间，请稍后再来。
          </p>
          <p v-else>本轮新年信箱已经结束，感谢每一位认真写信的同学。</p>
        </div>
      </section>
      <template v-else>
      <nav class="letter-tabs">
        <button type="button" :class="{ 'is-active': activeTab === 'write' }" @click="switchTab('write')">
          <Icon icon="tabler:pencil" width="16" height="16" aria-hidden="true" />
          写一封信
        </button>
        <button type="button" :class="{ 'is-active': activeTab === 'wall' }" @click="switchTab('wall')">
          <Icon icon="tabler:wall" width="16" height="16" aria-hidden="true" />
          信箱墙
        </button>
      </nav>

      <!-- 写信 -->
      <section v-if="activeTab === 'write'" class="letter-card">
        <div class="letter-section-title">
          <h2>把这封信交给小汐</h2>
          <span class="letter-count">{{ charCount }} 字</span>
        </div>

        <div class="letter-recipient-grid">
          <button
            v-for="(label, key) in RECIPIENT_LABELS"
            :key="key"
            type="button"
            class="letter-recipient"
            :class="{ 'is-selected': recipient === key }"
            @click="pickRecipient(key as LetterRecipient)"
          >
            <Icon
              :icon="key === 'counselor' ? 'tabler:school' : key === 'dean' ? 'tabler:building-columns' : 'tabler:users'"
              width="20"
              height="20"
              aria-hidden="true"
            />
            <span>{{ label }}</span>
          </button>
        </div>
        <p class="letter-hint">{{ RECIPIENT_HINTS[recipient] }}</p>

        <textarea
          :value="content"
          class="letter-textarea"
          rows="6"
          placeholder="嗨小汐，我想说……"
          @input="onContentInput"
        />

        <div class="letter-upload">
          <div v-for="(url, idx) in images" :key="url" class="letter-thumb">
            <img :src="url" alt="信件附图">
            <button type="button" aria-label="移除图片" @click="removeImage(idx)">
              <Icon icon="tabler:x" width="14" height="14" aria-hidden="true" />
            </button>
          </div>
          <button
            v-if="images.length < 9"
            type="button"
            class="letter-upload__btn"
            :disabled="uploading"
            @click="fileInput?.click()"
          >
            <Icon :icon="uploading ? 'tabler:loader-2' : 'tabler:photo-plus'" width="20" height="20" :class="{ 'spin': uploading }" aria-hidden="true" />
            <span>{{ uploading ? '上传中…' : '添加图片' }}</span>
          </button>
          <input ref="fileInput" type="file" accept="image/*" multiple hidden @change="onPickImages">
        </div>
        <p class="letter-hint">图片会和文字一起过审，最多 9 张。</p>

        <div class="letter-badge-picker">
          <div class="letter-badge-picker__head">
            <strong>选择勋章样式</strong>
            <span class="letter-hint">审核通过后发放；两次寄信分别选不一样的一枚，两枚可以拿满</span>
          </div>
          <div class="letter-badge-grid">
            <button
              v-for="b in BADGE_OPTIONS"
              :key="b.code"
              type="button"
              class="letter-badge-option"
              :class="{ 'is-selected': badgeCode === b.code }"
              @click="badgeCode = b.code"
            >
              <img :src="b.image" :alt="b.name">
              <span>{{ b.name }}</span>
            </button>
          </div>
        </div>

        <div class="letter-options">
          <label class="letter-check">
            <input v-model="anonymous" type="checkbox">
            <span>匿名发信（不勾选则显示昵称；勾选后对外只显示「一位 SSE 同学」，后台仍记录账号）</span>
          </label>
          <label class="letter-check">
            <input v-model="wishWall" type="checkbox">
            <span>愿意登在信箱墙（默认不展示；勾选且审核通过后才会公开，否则只有收信人能看到）</span>
          </label>
        </div>

        <div v-if="formError" class="letter-error">
          <Icon icon="tabler:alert-circle" width="16" height="16" aria-hidden="true" />
          <span>
            {{ formError }}
            <template v-if="lastResult?.status === 'rejected' && lastResult.moderation.reason">（AI 审核理由：{{ lastResult.moderation.reason }}）</template>
          </span>
        </div>

        <div v-if="lastResult && lastResult.status === 'pending_review'" class="letter-result letter-result--pending">
          <Icon icon="tabler:clock-hour-4" width="18" height="18" aria-hidden="true" />
          <div>
            <strong>已交给人工复核</strong>
            <p>AI 审核结论：待复核<template v-if="lastResult.moderation.reason"> · {{ lastResult.moderation.reason }}</template></p>
            <p>小汐拿不准这封信，已经转给人工复核，结果会显示在「信箱」里。</p>
          </div>
        </div>
        <div v-if="lastResult && lastResult.status === 'approved'" class="letter-result letter-result--ok">
          <Icon icon="tabler:checks" width="18" height="18" aria-hidden="true" />
          <div>
            <strong>信已送达</strong>
            <p>AI 审核结论：通过<template v-if="lastResult.moderation.reason"> · {{ lastResult.moderation.reason }}</template></p>
            <p>
              小汐已把信送到收信人信箱<template v-if="lastResult.letter.wishWall">，并登上了信箱墙</template>。
              <template v-if="lastResult.badgeAwarded">你获得了限定徽章「{{ selectedBadgeName }}」，可在「我的 → 我的勋章」佩戴；换一位老师寄信并选择另一枚样式，可以拿满两枚。</template>
            </p>
          </div>
        </div>

        <div class="letter-actions">
          <button
            type="button"
            class="letter-btn letter-btn--primary"
            :disabled="sending || uploading"
            @click="submitLetter"
          >
            {{ sending ? '寄信中…' : '交给小汐' }}
          </button>
        </div>
      </section>

      <!-- 信箱墙 -->
      <section v-else-if="activeTab === 'wall'" class="letter-card">
        <div class="letter-section-title">
          <h2>信箱墙</h2>
          <button type="button" class="letter-link" @click="loadWall">刷新</button>
        </div>
        <p class="letter-hint">信箱墙只展示写信人主动勾选「愿意登在信箱墙」且审核通过的信件。</p>
        <p v-if="loadingWall && !wallLetters.length" class="letter-empty">加载中…</p>
        <p v-else-if="!wallLetters.length" class="letter-empty">信箱墙还没有公开的信，来写第一封吧。</p>
        <div v-else class="letter-wall">
          <article v-for="item in wallLetters" :key="item.id" class="letter-wall__card">
            <header>
              <span class="letter-wall__author">{{ item.displayName }}</span>
              <span class="letter-tag">致 {{ RECIPIENT_LABELS[item.recipientType] }}</span>
            </header>
            <LetterParagraphs :text="item.content" />
            <div v-if="item.reply" class="letter-wall__reply">
              <button
                type="button"
                class="letter-wall__reply-toggle"
                :aria-expanded="!!expandedReplyIds[item.id]"
                @click="toggleReply(item.id)"
              >
                <Icon icon="tabler:message-2-heart" width="15" height="15" aria-hidden="true" />
                <span>{{ expandedReplyIds[item.id] ? '收起老师回信' : '查看老师回信' }}</span>
                <Icon
                  :icon="expandedReplyIds[item.id] ? 'tabler:chevron-up' : 'tabler:chevron-down'"
                  width="15"
                  height="15"
                  aria-hidden="true"
                />
              </button>
              <div v-if="expandedReplyIds[item.id]" class="letter-wall__reply-body">
                <LetterParagraphs :text="item.reply" />
              </div>
            </div>
            <div v-if="item.images.length" class="letter-item__images">
              <img v-for="url in item.images" :key="url" :src="url" alt="信件附图" title="点击查看大图" @click.stop="previewImage(url)">
            </div>
            <time>{{ formatTime(item.createdAt) }}</time>
          </article>
        </div>
      </section>
      </template>
    </template>
  </div>
</template>

<style scoped lang="scss">
.letter-page {
  max-width: 920px;
  margin: 0 auto;
  padding: 18px 14px 80px;
  color: var(--color-text, #1e293b);
}

.letter-hero {
  position: relative;
  overflow: hidden;
  border-radius: 20px;
  padding: 30px 28px;
  min-height: 292px;
  display: flex;
  align-items: center;
  background: linear-gradient(115deg, var(--color-card, #fff) 0%, color-mix(in srgb, var(--color-card, #fff) 72%, transparent) 58%, transparent 100%);
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.12));
  box-shadow: var(--color-card-shadow, 0 1px 2px rgba(0, 0, 0, 0.03));
  color: var(--color-text, #1e293b);
  margin-bottom: 18px;
}
.letter-hero::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: var(--letter-banner);
  background-repeat: no-repeat;
  background-position: right center;
  background-size: auto 118%;
  opacity: 0.96;
  pointer-events: none;
}
.letter-hero::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, var(--color-card, #fff) 0%, color-mix(in srgb, var(--color-card, #fff) 90%, transparent) 40%, transparent 76%);
  pointer-events: none;
}
.letter-hero__glow {
  position: absolute;
  inset: -40% -10% auto auto;
  width: 320px;
  height: 320px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--accent-soft, rgba(148, 163, 184, 0.22)), transparent 65%);
  pointer-events: none;
  z-index: 1;
}
.letter-hero__inner {
  position: relative;
  z-index: 2;
  max-width: 56%;
  color: var(--color-text, #1e293b);
}
.letter-hero__badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  color: var(--accent, #2c3d56);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
}
.letter-hero h1 {
  margin: 12px 0 10px;
  font-size: 32px;
  font-weight: 800;
  letter-spacing: 0.02em;
}
.letter-hero__lead {
  margin: 0 0 8px;
  font-size: 15px;
  line-height: 1.7;
  max-width: 640px;
}
.letter-hero__sub {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--color-text-secondary, #475569);
}

.letter-login-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 36px 20px;
  border-radius: 16px;
  background: var(--color-card, #fff);
  box-shadow: var(--color-card-shadow, 0 1px 2px rgba(0, 0, 0, 0.03));
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.12));
  text-align: center;
}

.letter-hero__time {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--color-text-muted, #64748b);
}
.letter-inactive {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 28px 16px;
  text-align: center;
  color: var(--color-text-secondary, #475569);
}
.letter-inactive h2 {
  margin: 4px 0 0;
  font-size: 20px;
  color: var(--color-text, #1e293b);
}
.letter-inactive p {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  max-width: 480px;
}

.letter-tabs {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.letter-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.18));
  background: var(--color-card, #fff);
  color: var(--color-text-secondary, #475569);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.16s ease;
}
.letter-tabs button.is-active {
  background: var(--accent, #2c3d56);
  border-color: var(--accent, #2c3d56);
  color: #fff;
}

.letter-card {
  background: var(--color-card, #fff);
  border-radius: 16px;
  padding: 22px 20px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.12));
  box-shadow: var(--color-card-shadow, 0 1px 2px rgba(0, 0, 0, 0.03));
}
.letter-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.letter-section-title h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}
.letter-count {
  font-size: 13px;
  color: var(--color-text-muted, #64748b);
  font-variant-numeric: tabular-nums;
}
.letter-count.is-over {
  color: var(--color-error, #ef4444);
}
.letter-link {
  border: none;
  background: transparent;
  color: var(--color-link, var(--accent, #2c3d56));
  font-size: 13px;
  cursor: pointer;
}

.letter-recipient-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 8px;
}
.letter-recipient {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 10px;
  border-radius: 12px;
  border: 1.5px solid var(--color-border, rgba(71, 85, 105, 0.18));
  background: transparent;
  color: var(--color-text, #1e293b);
  font-size: 15px;
  cursor: pointer;
  transition: all 0.16s ease;
}
.letter-recipient.is-selected {
  border-color: var(--accent, #2c3d56);
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  color: var(--accent, #2c3d56);
  font-weight: 600;
}

.letter-hint {
  margin: 6px 0 12px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--color-text-muted, #64748b);
}
.letter-textarea {
  width: 100%;
  box-sizing: border-box;
  resize: vertical;
  min-height: 140px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1.5px solid var(--color-border, rgba(71, 85, 105, 0.18));
  background: var(--color-input-bg, transparent);
  color: var(--color-text, #1e293b);
  font-size: 15px;
  line-height: 1.7;
  font-family: inherit;
  outline: none;
}
.letter-textarea:focus {
  border-color: var(--accent, #2c3d56);
}

.letter-upload {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
}
.letter-thumb {
  position: relative;
  width: 76px;
  height: 76px;
  border-radius: 10px;
  overflow: hidden;
  background: var(--chat-bg-highlight, #f1f5f9);
}
.letter-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.letter-thumb button {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: rgba(15, 23, 42, 0.7);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.letter-upload__btn {
  width: 76px;
  height: 76px;
  border-radius: 10px;
  border: 1.5px dashed var(--color-border-strong, rgba(71, 85, 105, 0.32));
  background: transparent;
  color: var(--color-text-muted, #64748b);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-size: 11px;
  cursor: pointer;
}

.letter-badge-picker {
  margin: 14px 0 12px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--chat-bg-highlight, var(--color-hover, rgba(44, 61, 86, 0.04)));
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.12));
}
.letter-badge-picker__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 10px;
  font-size: 14px;
}
.letter-badge-picker__head .letter-hint {
  margin: 0;
}
.letter-badge-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.letter-badge-option {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px;
  border-radius: 12px;
  border: 1.5px solid var(--color-border, rgba(71, 85, 105, 0.18));
  background: var(--color-card, #fff);
  color: var(--color-text, #1e293b);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.16s ease;
}
.letter-badge-option img {
  width: 92px;
  height: 92px;
  object-fit: contain;
}
.letter-badge-option.is-selected {
  border-color: var(--accent, #2c3d56);
  box-shadow: 0 0 0 3px var(--accent-soft, rgba(44, 61, 86, 0.12));
  color: var(--accent, #2c3d56);
  font-weight: 600;
}

.letter-options {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 14px 0;
}
.letter-check {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--color-text-secondary, #475569);
  cursor: pointer;
}
.letter-check input {
  margin-top: 2px;
}

.letter-error {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--color-error-soft, rgba(239, 68, 68, 0.1));
  color: var(--color-error, #ef4444);
  font-size: 14px;
  margin-bottom: 12px;
}

.letter-result {
  display: flex;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 12px;
  margin-bottom: 12px;
  font-size: 14px;
  line-height: 1.6;
}
.letter-result p {
  margin: 2px 0 0;
}
.letter-result--ok {
  background: var(--color-success-soft, rgba(16, 185, 129, 0.1));
  color: var(--color-success, #10b981);
}
.letter-result--pending {
  background: var(--color-warning-soft, rgba(245, 158, 11, 0.1));
  color: var(--color-warning, #f59e0b);
}

.letter-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 12px;
}
.letter-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 18px;
  border-radius: 10px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.22));
  background: var(--color-card, #fff);
  color: var(--color-text, #1e293b);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.16s ease;
}
.letter-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.letter-btn--primary {
  background: var(--color-button-bg, var(--accent, #2c3d56));
  border-color: var(--color-button-bg, var(--accent, #2c3d56));
  color: #fff;
}
.letter-btn--primary:hover:not(:disabled) {
  background: var(--color-button-bg-hover, var(--accent-hover, #3d5170));
  border-color: var(--color-button-bg-hover, var(--accent-hover, #3d5170));
}
.letter-btn--danger {
  background: var(--color-error, #ef4444);
  border-color: var(--color-error, #ef4444);
  color: #fff;
}

.letter-empty {
  margin: 20px 0;
  text-align: center;
  color: var(--color-text-muted, #64748b);
  font-size: 14px;
}
.letter-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.letter-item {
  padding: 14px;
  border-radius: 12px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.14));
  background: var(--chat-bg-highlight, rgba(148, 163, 184, 0.06));
}
.letter-item__head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--color-text-muted, #64748b);
}
.letter-item__head time {
  margin-left: auto;
}
.letter-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  color: var(--accent, #2c3d56);
  font-size: 12px;
  font-weight: 600;
}
.letter-tag--soft {
  background: var(--color-warning-soft, rgba(245, 158, 11, 0.1));
  color: var(--color-warning, #f59e0b);
}
.letter-status {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}
.letter-status--approved {
  background: var(--color-success-soft, rgba(16, 185, 129, 0.1));
  color: var(--color-success, #10b981);
}
.letter-status--pending_review {
  background: var(--color-warning-soft, rgba(245, 158, 11, 0.1));
  color: var(--color-warning, #f59e0b);
}
.letter-status--rejected {
  background: var(--color-error-soft, rgba(239, 68, 68, 0.1));
  color: var(--color-error, #ef4444);
}
.letter-item__content {
  margin: 0;
  font-size: 15px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}
.letter-notice {
  margin: 0;
  font-size: 14px;
  color: var(--color-error, #ef4444);
  font-weight: 600;
}
.letter-item__images {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}
.letter-item__images img {
  max-width: 180px;
  max-height: 180px;
  border-radius: 8px;
  object-fit: cover;
  cursor: zoom-in;
}
.letter-reply {
  display: flex;
  gap: 8px;
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  color: var(--color-text, #1e293b);
  font-size: 14px;
  line-height: 1.6;
}
.letter-reply p {
  margin: 2px 0 0;
}

.letter-wall {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
}
.letter-wall__card {
  padding: 16px;
  border-radius: 14px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.14));
  background: linear-gradient(180deg, var(--accent-soft, rgba(44, 61, 86, 0.06)), transparent);
}
.letter-wall__card header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.letter-wall__author {
  font-size: 13px;
  font-weight: 700;
  color: var(--accent, #2c3d56);
}
.letter-wall__card :deep(.letter-paragraphs) {
  font-size: 14px;
  line-height: 1.8;
}
.letter-wall__reply {
  margin-top: 10px;
}
.letter-wall__reply-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  padding: 6px 10px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.16));
  border-radius: 999px;
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  color: var(--accent, #2c3d56);
  font-size: 12.5px;
  font-weight: 700;
  line-height: 1.2;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.letter-wall__reply-toggle:hover {
  background: color-mix(in srgb, var(--accent, #2c3d56) 14%, transparent);
}
.letter-wall__reply-body {
  margin-top: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  border-left: 3px solid var(--accent, #2c3d56);
}
.letter-wall__reply-body :deep(.letter-paragraphs) {
  font-size: 13.5px;
  line-height: 1.8;
  color: var(--color-text-secondary, #475569);
}
.letter-wall__card time {
  display: block;
  margin-top: 10px;
  font-size: 12px;
  color: var(--color-text-muted, #64748b);
}

.letter-box-filter {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.letter-box-filter button {
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.18));
  background: transparent;
  color: var(--color-text-secondary, #475569);
  font-size: 13px;
  cursor: pointer;
}
.letter-box-filter button.is-active {
  background: var(--accent, #2c3d56);
  border-color: var(--accent, #2c3d56);
  color: #fff;
}
.letter-subtitle {
  margin: 18px 0 10px;
  font-size: 15px;
  font-weight: 700;
}
.letter-input {
  width: 100%;
  box-sizing: border-box;
  margin-top: 8px;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.2));
  background: var(--color-input-bg, transparent);
  color: var(--color-text, #1e293b);
  font-size: 14px;
  outline: none;
}
.letter-input:focus {
  border-color: var(--accent, #2c3d56);
}
.letter-reply-box {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 8px;
}
.letter-reply-box .letter-input {
  margin-top: 0;
  flex: 1;
}

.spin {
  animation: letter-spin 1s linear infinite;
}
@keyframes letter-spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 640px) {
  .letter-hero {
    padding: 24px 18px;
    min-height: 220px;
  }
  .letter-hero::before {
    background-size: cover;
    background-position: center bottom;
    opacity: 0.32;
  }
  .letter-hero::after {
    background: linear-gradient(180deg, var(--color-card, #fff) 0%, color-mix(in srgb, var(--color-card, #fff) 82%, transparent) 62%, transparent 100%);
  }
  .letter-hero__inner {
    max-width: 100%;
  }
  .letter-hero h1 {
    font-size: 26px;
  }
  .letter-recipient-grid {
    grid-template-columns: 1fr;
  }
  .letter-card {
    padding: 16px 14px;
  }
  .letter-reply-box {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>

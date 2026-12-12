<script setup lang="ts">
import type { TimelineImage, TimelinePostDraft } from '@/composables/useOpsAgentStream'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { showMsg } from '@/components/MessageBox'
import BanBanner from '@/components/smart-xiaoqiu/BanBanner.vue'
import MemoryDrawer from '@/components/smart-xiaoqiu/MemoryDrawer.vue'
import RpsGame from '@/components/smart-xiaoqiu/RpsGame.vue'
import XiaoqiuComposer from '@/components/xiaoqiu/XiaoqiuComposer.vue'
import XiaoqiuConversationSidebar from '@/components/xiaoqiu/XiaoqiuConversationSidebar.vue'
import XiaoqiuMessageList from '@/components/xiaoqiu/XiaoqiuMessageList.vue'
import { useXiaoqiuChat } from '@/composables/useXiaoqiuChat'
import { useXiaoqiuVoice } from '@/composables/useXiaoqiuVoice'
import { useFeatureFlagStore } from '@/store/featureFlagStore'
import { useUserStore } from '@/store/userStore'
import '@/assets/xiaoqiu.css'

const route = useRoute()
const router = useRouter()
const { userInfo } = useUserStore()
const features = useFeatureFlagStore()
const chat = useXiaoqiuChat()
const voice = useXiaoqiuVoice()

const sidebarOpen = ref(false)
const memoryOpen = ref(false)
const gameOpen = ref(false)
const thread = ref<HTMLDivElement | null>(null)
const showJumpBottom = ref(false)
const stickToBottom = ref(true)

const avatarUrl = `${import.meta.env.BASE_URL}xiaoqiu-avatar.webp`
const showWelcome = computed(() => {
  const items = chat.timeline.value
  return items.length === 0 || (items.length === 1 && items[0].id === 'wel-1')
})

function updateViewportHeight() {
  const height = window.visualViewport?.height || window.innerHeight
  document.documentElement.style.setProperty('--xq-app-height', `${Math.round(height)}px`)
}

function scrollToBottom(force = false) {
  if (!force && !stickToBottom.value)
    return
  nextTick(() => {
    const el = thread.value
    if (el)
      el.scrollTop = el.scrollHeight
  })
}

function onThreadScroll() {
  const el = thread.value
  if (!el)
    return
  const distance = el.scrollHeight - el.scrollTop - el.clientHeight
  stickToBottom.value = distance < 100
  showJumpBottom.value = distance > 360
}

function jumpToBottom() {
  stickToBottom.value = true
  showJumpBottom.value = false
  scrollToBottom(true)
}

async function newChat() {
  await chat.startNewChat()
  sidebarOpen.value = false
  stickToBottom.value = true
  scrollToBottom(true)
}

async function switchConversation(id: string) {
  await chat.switchTo(id)
  sidebarOpen.value = false
  stickToBottom.value = true
  scrollToBottom(true)
}

async function send() {
  stickToBottom.value = true
  await chat.sendMessage(() => scrollToBottom(true))
  if (voice.autoSpeak.value && voice.enabled.value) {
    const answer = [...chat.timeline.value].reverse().find(item => item.kind === 'assistant' && item.text)
    if (answer && answer.kind === 'assistant')
      void voice.speak(answer.text)
  }
}

function toggleRecording() {
  voice.stop()
  if (voice.recording.value)
    voice.stopRecording()
  else
    void voice.startRecording()
}

function toggleAutoSpeak() {
  if (!features.isEnabled('xiaoqiu.voice.enabled'))
    return
  if (!voice.enabled.value) {
    showMsg('语音服务尚未配置，请管理员在 Voice Studio 页填写 Key、选择音色并测试连接', 'warning')
    return
  }
  const next = !voice.autoSpeak.value
  voice.setAutoSpeak(next)
  if (next)
    void voice.speak('语音回答已开启')
}

function chooseSuggestion(text: string) {
  chat.useSuggestion(text)
  stickToBottom.value = true
}

function updateDraftItem(item: TimelinePostDraft) {
  chat.timeline.value = chat.timeline.value.map(current =>
    current.kind === 'post_draft' && current.id === item.id ? item : current)
}

function imageAction(action: 'redo' | 'tweak', item: TimelineImage) {
  if (action === 'redo') {
    chat.draft.value = item.prompt ? `再画一张：${item.prompt}` : '再画一张上面那个感觉的图'
    chat.setMode('image')
    return
  }
  const base = item.url ? `以这张为底图（${item.url}）继续调整：` : '继续调整刚才那张图：'
  chat.draft.value = item.prompt
    ? `${base}保持「${item.prompt.slice(0, 60)}」的整体感觉，我要改成`
    : `${base}我要改成`
  chat.setMode('image')
}

watch(chat.sessionId, (id) => {
  if (id && route.query.c !== id)
    router.replace({ query: { ...route.query, c: id } })
})

watch(() => chat.timeline.value.length, () => scrollToBottom())

watch(voice.transcript, (text) => {
  if (!text)
    return
  chat.draft.value = [chat.draft.value.trim(), text].filter(Boolean).join('\n')
  voice.transcript.value = ''
})

onMounted(async () => {
  updateViewportHeight()
  window.visualViewport?.addEventListener('resize', updateViewportHeight)
  window.visualViewport?.addEventListener('scroll', updateViewportHeight)
  window.addEventListener('resize', updateViewportHeight)
  const initialId = typeof route.query.c === 'string' ? route.query.c : undefined
  await chat.runBootstrap(initialId)
  void chat.refreshConversations()
  void voice.loadOptions()
  stickToBottom.value = true
  scrollToBottom(true)
})

onBeforeUnmount(() => {
  window.visualViewport?.removeEventListener('resize', updateViewportHeight)
  window.visualViewport?.removeEventListener('scroll', updateViewportHeight)
  window.removeEventListener('resize', updateViewportHeight)
  document.documentElement.style.removeProperty('--xq-app-height')
})
</script>

<template>
  <div class="xq-app" :class="{ 'xq-app--nav-open': sidebarOpen }">
    <button class="xq-drawer-scrim" aria-label="关闭会话列表" @click="sidebarOpen = false" />

    <XiaoqiuConversationSidebar
      :conversations="chat.conversations.value"
      :active-id="chat.sessionId.value"
      :loading="chat.loadingConversations.value"
      :user-name="userInfo.name"
      :user-avatar="userInfo.avatarURL"
      @new="newChat"
      @switch="switchConversation"
      @rename="chat.rename"
      @remove="chat.remove"
      @close="sidebarOpen = false"
    />

    <main class="xq-main">
      <header class="xq-topbar">
        <RouterLink class="xq-icon-btn xq-topbar__back" to="/" aria-label="返回主站">
          <Icon icon="tabler:arrow-left" width="19" height="19" />
        </RouterLink>
        <button class="xq-icon-btn xq-topbar__menu" type="button" aria-label="打开会话列表" @click="sidebarOpen = true">
          <Icon icon="tabler:sidebar-open" width="20" height="20" />
        </button>
        <span class="xq-avatar xq-avatar--sm">
          <img :src="avatarUrl" alt="小秋">
        </span>
        <div class="xq-topbar__title">
          <b>小秋 <i class="xq-status-dot" /></b>
          <span>{{ chat.isStreaming.value ? '正在回复…' : '在线 · 可以随时提问' }}</span>
        </div>

        <div class="xq-topbar__actions">
          <div class="xq-mode-switch" role="group" aria-label="小秋工作模式">
            <button
              type="button"
              :class="{ 'xq-mode-switch__btn--active': chat.currentMode.value === 'chat' }"
              @click="chat.setMode('chat')"
            >
              <Icon icon="tabler:message-circle" width="14" height="14" />
              <span>对话</span>
            </button>
            <button
              type="button"
              :class="{ 'xq-mode-switch__btn--active': chat.currentMode.value === 'image' }"
              @click="chat.setMode('image')"
            >
              <Icon icon="tabler:photo" width="14" height="14" />
              <span>生图</span>
            </button>
          </div>
          <button class="xq-icon-btn" type="button" aria-label="小秋记忆" @click="memoryOpen = true">
            <Icon icon="tabler:brain" width="18" height="18" />
          </button>
          <button class="xq-icon-btn xq-topbar__optional" type="button" aria-label="和小秋猜拳" @click="gameOpen = true">
            <Icon icon="tabler:device-game-pad" width="18" height="18" />
          </button>
          <select
            v-if="voice.enabled.value && voice.voices.value.length > 1"
            class="xq-voice-select"
            :value="voice.voiceId.value"
            aria-label="选择小秋音色"
            @change="voice.setVoice(Number(($event.target as HTMLSelectElement).value))"
          >
            <option v-for="item in voice.voices.value" :key="item.id" :value="item.id">
              {{ item.name }}
            </option>
          </select>
          <button
            v-if="features.isEnabled('xiaoqiu.voice.enabled')"
            class="xq-icon-btn"
            :class="{ 'xq-icon-btn--on': voice.autoSpeak.value, 'xq-icon-btn--muted': !voice.enabled.value }"
            type="button"
            :aria-label="voice.autoSpeak.value ? '关闭自动语音回答' : '开启自动语音回答'"
            :title="voice.enabled.value ? '自动语音回答' : '语音服务未配置'"
            @click="toggleAutoSpeak"
          >
            <Icon :icon="voice.autoSpeak.value ? 'tabler:volume' : 'tabler:volume-off'" width="18" height="18" />
          </button>
          <button class="xq-icon-btn xq-topbar__optional" type="button" aria-label="开启新对话" @click="newChat">
            <Icon icon="tabler:square-plus" width="18" height="18" />
          </button>
        </div>
      </header>

      <div ref="thread" class="xq-thread" @scroll="onThreadScroll">
        <div class="xq-thread__inner">
          <BanBanner />

          <section v-if="!chat.sessionReady.value && !chat.error.value" class="xq-chat-skeleton" aria-label="正在加载对话" aria-busy="true">
            <div class="xq-skeleton-message xq-skeleton-message--assistant">
              <span class="xq-skeleton-avatar" />
              <div class="xq-skeleton-lines">
                <i /><i /><i />
              </div>
            </div>
            <div class="xq-skeleton-message xq-skeleton-message--user">
              <div class="xq-skeleton-lines">
                <i /><i />
              </div>
            </div>
            <div class="xq-skeleton-message xq-skeleton-message--assistant">
              <span class="xq-skeleton-avatar" />
              <div class="xq-skeleton-lines">
                <i /><i /><i />
              </div>
            </div>
          </section>

          <section v-else-if="showWelcome" class="xq-welcome">
            <span class="xq-welcome__orb">
              <img :src="avatarUrl" alt="小秋" style="width:100%;height:100%;object-fit:cover">
            </span>
            <h1>我是小秋，想聊点什么？</h1>
            <p>查帖子、翻知识库、发帖评论、生成图片，都可以告诉我。你也可以直接贴一张参考图过来。</p>
            <div v-if="chat.suggestions.value.length" class="xq-suggestions">
              <button
                v-for="suggestion in chat.suggestions.value"
                :key="suggestion.text"
                class="xq-suggestion"
                type="button"
                @click="chooseSuggestion(suggestion.text)"
              >
                <Icon icon="tabler:sparkles" width="16" height="16" />
                <span>{{ suggestion.text }}</span>
              </button>
            </div>
          </section>

          <XiaoqiuMessageList
            v-else
            :items="chat.timeline.value"
            :ratings="chat.ratings.value"
            :streaming="chat.isStreaming.value"
            :elapsed="chat.streamElapsed.value"
            @feedback="chat.feedback"
            @draft-update="updateDraftItem"
            @image-action="imageAction"
            @speak="voice.speak"
          />
        </div>
      </div>

      <button v-if="showJumpBottom" class="xq-jump-bottom" type="button" aria-label="回到底部" @click="jumpToBottom">
        <Icon icon="tabler:arrow-down" width="17" height="17" />
      </button>

      <div v-if="chat.error.value || chat.globalError.value || voice.error.value" class="xq-error" style="margin:0 28px 8px">
        {{ chat.error.value || chat.globalError.value || voice.error.value }}
      </div>
      <div
        v-else-if="features.isEnabled('xiaoqiu.voice.enabled') && !voice.enabled.value && !voice.loading.value"
        class="xq-voice-notice"
      >
        <Icon icon="tabler:volume-off" width="15" height="15" />
        <span>语音服务尚未配置。配置后点击顶部听筒即可自动朗读回答。</span>
        <RouterLink v-if="userInfo.email.trim().toLowerCase() === 'ssemarket@163.com'" to="/admin/voice">
          去配置
        </RouterLink>
      </div>

      <XiaoqiuComposer
        v-model="chat.draft.value"
        :can-send="chat.canSend.value"
        :streaming="chat.isStreaming.value"
        :attaching="chat.attaching.value"
        :attachments="chat.attachUrls.value"
        :disabled="!chat.sessionReady.value"
        :voice-enabled="voice.enabled.value"
        :recording="voice.recording.value"
        :transcribing="voice.transcribing.value"
        :speaking="voice.speaking.value"
        @send="send"
        @stop="chat.abort"
        @attach="chat.attachImage"
        @remove-attachment="chat.removeAttachment"
        @toggle-recording="toggleRecording"
        @cancel-recording="voice.cancel"
        @stop-speaking="voice.stop"
      />
    </main>

    <MemoryDrawer v-if="memoryOpen" @close="memoryOpen = false" />
    <RpsGame v-if="gameOpen" @close="gameOpen = false" />
  </div>
</template>

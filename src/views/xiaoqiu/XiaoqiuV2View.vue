<script setup lang="ts">
import type { TimelineImage, TimelinePostDraft } from '@/composables/useOpsAgentStream'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, withDefaults } from 'vue'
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

const props = withDefaults(defineProps<{ floating?: boolean }>(), { floating: false })
const emit = defineEmits<{ close: [] }>()

const route = useRoute()
const router = useRouter()
const { userInfo } = useUserStore()
const features = useFeatureFlagStore()
const chat = useXiaoqiuChat()
const voice = useXiaoqiuVoice()

const sidebarOpen = ref(false)
const moreOpen = ref(false)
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
  if (props.floating)
    return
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
  moreOpen.value = false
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
  if (!props.floating && id && route.query.c !== id)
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
  const initialId = !props.floating && typeof route.query.c === 'string' ? route.query.c : undefined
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
  <div class="xq-app" :class="{ 'xq-app--nav-open': sidebarOpen, 'xq-app--floating': floating }">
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
        <RouterLink v-if="!floating" class="xq-topbar__home" to="/" aria-label="返回主站">
          <Icon icon="tabler:arrow-left" width="18" height="18" />
          <span>返回主页</span>
        </RouterLink>
        <button v-else type="button" class="xq-topbar__home" aria-label="关闭小秋悬浮窗" @click="emit('close')">
          <Icon icon="tabler:x" width="18" height="18" />
          <span>关闭</span>
        </button>

        <div class="xq-topbar__identity">
          <span class="xq-avatar xq-avatar--sm">
            <img :src="avatarUrl" alt="小秋">
          </span>
          <div class="xq-topbar__title">
            <b>小秋</b>
            <span><i class="xq-status-dot" />{{ chat.isStreaming.value ? '正在回复…' : '在线' }}</span>
          </div>
        </div>

        <div class="xq-topbar__actions">
          <div v-if="!floating" class="xq-mode-switch xq-topbar__desktop-mode" role="group" aria-label="小秋工作模式">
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
          <button v-if="!floating" class="xq-icon-btn xq-topbar__desktop-action" type="button" aria-label="小秋记忆" @click="memoryOpen = true">
            <Icon icon="tabler:brain" width="18" height="18" />
          </button>
          <button v-if="!floating" class="xq-icon-btn xq-topbar__desktop-action" type="button" aria-label="和小秋猜拳" @click="gameOpen = true">
            <Icon icon="tabler:device-game-pad" width="18" height="18" />
          </button>
          <select
            v-if="!floating && voice.enabled.value && voice.voices.value.length > 1"
            class="xq-voice-select xq-topbar__desktop-action"
            :value="voice.voiceId.value"
            aria-label="选择小秋音色"
            @change="voice.setVoice(Number(($event.target as HTMLSelectElement).value))"
          >
            <option v-for="item in voice.voices.value" :key="item.id" :value="item.id">
              {{ item.name }}
            </option>
          </select>
          <button
            v-if="!floating && features.isEnabled('xiaoqiu.voice.enabled')"
            class="xq-icon-btn"
            :class="{ 'xq-icon-btn--on': voice.autoSpeak.value, 'xq-icon-btn--muted': !voice.enabled.value }"
            type="button"
            :aria-label="voice.autoSpeak.value ? '关闭自动语音回答' : '开启自动语音回答'"
            :title="voice.enabled.value ? '自动语音回答' : '语音服务未配置'"
            @click="toggleAutoSpeak"
          >
            <Icon :icon="voice.autoSpeak.value ? 'tabler:volume' : 'tabler:volume-off'" width="18" height="18" />
          </button>
          <button
            v-if="!floating"
            class="xq-icon-btn"
            type="button"
            aria-label="开启新对话"
            title="开启新对话"
            @click="newChat"
          >
            <Icon icon="tabler:square-plus" width="18" height="18" />
          </button>
          <button
            v-if="floating"
            class="xq-icon-btn"
            type="button"
            aria-label="开启新对话"
            title="开启新对话"
            @click="newChat"
          >
            <Icon icon="tabler:square-plus" width="18" height="18" />
          </button>
          <button
            v-if="floating"
            class="xq-icon-btn"
            type="button"
            aria-label="历史会话"
            title="历史会话"
            @click="sidebarOpen = true"
          >
            <Icon icon="tabler:layout-sidebar-left-expand" width="18" height="18" />
          </button>
          <button
            class="xq-icon-btn xq-topbar__more"
            type="button"
            aria-label="更多操作"
            :aria-expanded="moreOpen"
            @click="moreOpen = !moreOpen"
          >
            <Icon icon="tabler:dots" width="22" height="22" />
          </button>
        </div>

        <template v-if="moreOpen">
          <button class="xq-menu-scrim" type="button" aria-label="关闭更多操作" @click="moreOpen = false" />
          <div class="xq-more-menu" role="menu" aria-label="小秋更多操作">
            <div class="xq-more-menu__label">
              当前模式
            </div>
            <div class="xq-mode-switch xq-more-menu__modes" role="group" aria-label="小秋工作模式">
              <button
                type="button"
                :class="{ 'xq-mode-switch__btn--active': chat.currentMode.value === 'chat' }"
                @click="chat.setMode('chat')"
              >
                <Icon icon="tabler:message-circle" width="15" height="15" />
                对话
              </button>
              <button
                type="button"
                :class="{ 'xq-mode-switch__btn--active': chat.currentMode.value === 'image' }"
                @click="chat.setMode('image')"
              >
                <Icon icon="tabler:photo" width="15" height="15" />
                生图
              </button>
            </div>
            <button class="xq-more-menu__item" type="button" role="menuitem" @click="newChat">
              <Icon icon="tabler:square-plus" width="18" height="18" />
              开启新对话
            </button>
            <button class="xq-more-menu__item" type="button" role="menuitem" @click="sidebarOpen = true; moreOpen = false">
              <Icon icon="tabler:layout-sidebar-left-expand" width="18" height="18" />
              历史会话
            </button>
            <button class="xq-more-menu__item" type="button" role="menuitem" @click="memoryOpen = true; moreOpen = false">
              <Icon icon="tabler:brain" width="18" height="18" />
              小秋记忆
            </button>
            <button class="xq-more-menu__item" type="button" role="menuitem" @click="gameOpen = true; moreOpen = false">
              <Icon icon="tabler:device-game-pad" width="18" height="18" />
              和小秋猜拳
            </button>
            <label v-if="voice.enabled.value && voice.voices.value.length > 1" class="xq-more-menu__voice">
              <span>小秋音色</span>
              <select :value="voice.voiceId.value" aria-label="选择小秋音色" @change="voice.setVoice(Number(($event.target as HTMLSelectElement).value))">
                <option v-for="item in voice.voices.value" :key="item.id" :value="item.id">
                  {{ item.name }}
                </option>
              </select>
            </label>
            <button
              v-if="features.isEnabled('xiaoqiu.voice.enabled')"
              class="xq-more-menu__item"
              :class="{ 'xq-more-menu__item--on': voice.autoSpeak.value }"
              type="button"
              role="menuitemcheckbox"
              :aria-checked="voice.autoSpeak.value"
              @click="toggleAutoSpeak"
            >
              <Icon :icon="voice.autoSpeak.value ? 'tabler:volume' : 'tabler:volume-off'" width="18" height="18" />
              自动语音回答
              <span class="xq-more-menu__state">{{ voice.autoSpeak.value ? '已开启' : '已关闭' }}</span>
            </button>
          </div>
        </template>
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
        @image-mode="chat.setMode('image')"
      />
    </main>

    <MemoryDrawer v-if="memoryOpen" @close="memoryOpen = false" />
    <RpsGame v-if="gameOpen" @close="gameOpen = false" />
  </div>
</template>

<style>
/* 站内小秋：移动端保持轻量顶栏，输入区不随键盘挤压。 */
.xq-app .xq-topbar {
  position: relative;
  z-index: 30;
}

.xq-app .xq-topbar__identity {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 9px;
}

.xq-app--floating .xq-topbar__identity {
  position: absolute;
  left: 50%;
  flex: 0 0 auto;
  justify-content: center;
  transform: translateX(-50%);
}

.xq-app .xq-topbar__home {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 6px;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  color: var(--xq-ink);
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
  white-space: nowrap;
}

.xq-app .xq-topbar__home:hover {
  background: transparent;
  color: var(--xq-accent);
}

.xq-app--floating {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  border-radius: 16px;
}

/* 悬浮窗里的会话列表：覆盖式抽屉（原先直接隐藏，悬浮窗内因此没有历史会话） */
.xq-app--floating .xq-sidebar {
  position: absolute;
  inset: 0 auto 0 0;
  z-index: 60;
  display: flex;
  width: min(284px, 88%);
  box-shadow: var(--xq-shadow-lg);
  transform: translateX(-102%);
  transition: transform 220ms var(--xq-ease);
}

.xq-app--floating.xq-app--nav-open .xq-sidebar {
  transform: translateX(0);
}

.xq-app--floating.xq-app--nav-open .xq-drawer-scrim {
  position: absolute;
  inset: 0;
  z-index: 55;
  display: block;
  background: rgba(8, 13, 22, 0.42);
}

.xq-app--floating .xq-main {
  width: 100%;
  height: 100%;
}

.xq-app--floating .xq-topbar {
  min-height: 52px;
  height: 52px;
  flex-basis: 52px;
  padding: 0 10px;
}

.xq-app--floating .xq-topbar__desktop-mode,
.xq-app--floating .xq-topbar__desktop-action {
  display: none;
}

.xq-app--floating .xq-topbar__home {
  min-height: 32px;
  padding: 0 8px;
  font-size: 12px;
}

.xq-app--floating .xq-thread__inner {
  padding: 14px 12px 20px;
}

.xq-app--floating .xq-composer-wrap {
  padding: 8px 10px 10px;
}

.xq-app .xq-topbar__more,
.xq-app .xq-menu-scrim,
.xq-app .xq-more-menu {
  display: none;
}

/* 悬浮窗：更多菜单（开启新对话 / 历史会话 / 记忆 / 猜拳 / 音色）始终可用，样式同窄屏 */
.xq-app--floating .xq-topbar__more {
  display: inline-grid;
}

.xq-app--floating .xq-menu-scrim {
  position: absolute;
  top: 100%;
  left: -100vw;
  z-index: 40;
  display: block;
  width: 100vw;
  height: 100vh;
  border: 0;
  background: transparent;
}

.xq-app--floating .xq-more-menu {
  position: absolute;
  top: calc(100% - 4px);
  right: 10px;
  z-index: 42;
  display: flex;
  width: min(248px, calc(100% - 20px));
  flex-direction: column;
  gap: 2px;
  padding: 8px;
  border: 1px solid var(--xq-line);
  border-radius: 16px;
  background: var(--xq-surface);
  box-shadow: var(--xq-shadow-lg);
}

.xq-app--floating .xq-more-menu__label {
  padding: 6px 9px 5px;
  color: var(--xq-muted);
  font-size: 10px;
  font-weight: 700;
}

.xq-app--floating .xq-more-menu__modes {
  margin-bottom: 4px;
}

.xq-app--floating .xq-more-menu__modes button {
  flex: 1;
  justify-content: center;
}

.xq-app--floating .xq-more-menu__item {
  display: flex;
  width: 100%;
  min-height: 42px;
  align-items: center;
  gap: 10px;
  padding: 0 9px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--xq-ink);
  cursor: pointer;
  font-size: 13px;
  text-align: left;
}

.xq-app--floating .xq-more-menu__item:hover,
.xq-app--floating .xq-more-menu__item--on {
  background: var(--xq-surface-2);
}

.xq-app--floating .xq-more-menu__item--on {
  color: var(--xq-accent);
}

.xq-app--floating .xq-more-menu__state {
  margin-left: auto;
  color: var(--xq-muted);
  font-size: 10px;
}

.xq-app--floating .xq-more-menu__voice {
  display: flex;
  min-height: 42px;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 0 9px;
  color: var(--xq-ink);
  font-size: 13px;
}

.xq-app--floating .xq-more-menu__voice select {
  min-width: 0;
  max-width: 130px;
  height: 32px;
  border: 1px solid var(--xq-line);
  border-radius: 8px;
  background: var(--xq-surface-2);
  color: var(--xq-ink);
  font-size: 12px;
}
.xq-app .xq-topbar .xq-icon-btn--on,
.xq-app .xq-more-menu__item--on {
  color: var(--xq-accent);
}

.xq-app .xq-composer__tools {
  position: relative;
}

.xq-app .xq-composer__extras {
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  display: flex;
  gap: 6px;
  padding: 6px;
  border: 1px solid var(--xq-line);
  border-radius: 14px;
  background: var(--xq-surface);
  box-shadow: var(--xq-shadow-lg);
}

.xq-app .xq-composer__extras button {
  display: inline-flex;
  min-height: 38px;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border: 0;
  border-radius: 9px;
  background: var(--xq-surface-2);
  color: var(--xq-ink);
  cursor: pointer;
  font-size: 12px;
  white-space: nowrap;
}

.xq-app .xq-composer__extras button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

@media (max-width: 860px) {
  .xq-app .xq-topbar {
    display: grid;
    /* 第三列自适应：手机端顶栏固定露出「开启新对话」+「更多操作」两个按钮 */
    grid-template-columns: 40px minmax(0, 1fr) auto;
    gap: 4px;
    padding: 0 12px;
  }

  .xq-app .xq-topbar__back {
    display: inline-grid;
  }

  .xq-app .xq-topbar__identity {
    position: absolute;
    left: 50%;
    display: flex;
    min-width: 0;
    align-items: center;
    justify-content: center;
    gap: 8px;
    transform: translateX(-50%);
  }

  .xq-app .xq-topbar__title {
    min-width: 0;
    text-align: left;
  }

  .xq-app .xq-topbar__title b {
    font-size: 14px;
    line-height: 1.2;
  }

  .xq-app .xq-topbar__title span {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: 3px;
    font-size: 10px;
    white-space: nowrap;
  }

  .xq-app .xq-topbar__title .xq-status-dot {
    width: 5px;
    height: 5px;
  }

  .xq-app .xq-topbar__actions {
    grid-column: 3;
    grid-row: 1;
    gap: 0;
    margin-left: 0;
    justify-self: end;
  }

  .xq-app .xq-topbar__desktop-mode,
  .xq-app .xq-topbar__desktop-action {
    display: none;
  }

  .xq-app .xq-topbar__more {
    display: inline-grid;
  }

  .xq-app .xq-menu-scrim {
    position: absolute;
    top: 100%;
    left: -100vw;
    z-index: 40;
    display: block;
    width: 100vw;
    height: 100vh;
    border: 0;
    background: transparent;
  }

  .xq-app .xq-more-menu {
    position: absolute;
    top: calc(100% - 4px);
    right: 10px;
    z-index: 42;
    display: flex;
    width: min(248px, calc(100vw - 20px));
    flex-direction: column;
    gap: 2px;
    padding: 8px;
    border: 1px solid var(--xq-line);
    border-radius: 16px;
    background: var(--xq-surface);
    box-shadow: var(--xq-shadow-lg);
  }

  .xq-app .xq-more-menu__label {
    padding: 6px 9px 5px;
    color: var(--xq-muted);
    font-size: 10px;
    font-weight: 700;
  }

  .xq-app .xq-more-menu__modes {
    margin-bottom: 4px;
  }

  .xq-app .xq-more-menu__modes button {
    flex: 1;
    justify-content: center;
  }

  .xq-app .xq-more-menu__item {
    display: flex;
    width: 100%;
    min-height: 42px;
    align-items: center;
    gap: 10px;
    padding: 0 9px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--xq-ink);
    cursor: pointer;
    font-size: 13px;
    text-align: left;
  }

  .xq-app .xq-more-menu__item:hover,
  .xq-app .xq-more-menu__item--on {
    background: var(--xq-surface-2);
  }

  .xq-app .xq-more-menu__item--on {
    color: var(--xq-accent);
  }

  .xq-app .xq-more-menu__state {
    margin-left: auto;
    color: var(--xq-muted);
    font-size: 10px;
  }

  .xq-app .xq-more-menu__voice {
    display: flex;
    min-height: 42px;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 0 9px;
    color: var(--xq-ink);
    font-size: 13px;
  }

  .xq-app .xq-more-menu__voice select {
    min-width: 0;
    max-width: 130px;
    height: 32px;
    border: 1px solid var(--xq-line);
    border-radius: 8px;
    background: var(--xq-surface-2);
    color: var(--xq-ink);
    font-size: 12px;
  }
}

@media (max-width: 600px) {
  .xq-app .xq-topbar {
    min-height: calc(58px + env(safe-area-inset-top, 0px));
    flex-basis: calc(58px + env(safe-area-inset-top, 0px));
    grid-template-columns: 40px minmax(0, 1fr) 76px;
    padding: env(safe-area-inset-top, 0px) 8px 0;
    border-bottom-color: var(--xq-line);
    background: var(--xq-bg);
    backdrop-filter: none;
  }

  .xq-app .xq-topbar__back,
  .xq-app .xq-topbar__actions .xq-icon-btn {
    width: 36px;
    height: 40px;
    flex-basis: 36px;
  }

  .xq-app .xq-composer-wrap {
    padding: 8px 10px calc(9px + env(safe-area-inset-bottom, 0px));
    background: var(--xq-bg);
  }

  .xq-app .xq-composer {
    border-radius: 20px;
    box-shadow: none;
  }

  .xq-app .xq-composer__input {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
    padding: 10px 10px 8px 12px;
  }

  .xq-app .xq-composer textarea {
    grid-column: 1;
    min-height: 28px;
    max-height: 120px;
    font-size: 16px;
    line-height: 1.5;
  }

  .xq-app .xq-composer__tools {
    grid-column: 1;
    width: 100%;
    gap: 4px;
  }

  .xq-app .xq-composer__tools .xq-icon-btn {
    width: 38px;
    height: 38px;
    flex-basis: 38px;
  }

  .xq-app .xq-composer__tools .xq-send-btn {
    width: 40px;
    height: 40px;
    flex-basis: 40px;
    margin-left: auto;
  }

  .xq-app .xq-composer__extras {
    right: 0;
  }

  .xq-app .xq-voice-notice {
    margin: 0 10px 6px;
  }
}

@media (max-width: 360px) {
  .xq-app .xq-composer__extras {
    right: -2px;
  }

  .xq-app .xq-composer__extras button {
    padding: 0 8px;
    font-size: 11px;
  }
}
</style>

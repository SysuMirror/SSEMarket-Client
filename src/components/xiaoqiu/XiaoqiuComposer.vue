<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps<{
  modelValue: string
  canSend: boolean
  streaming: boolean
  attaching: boolean
  attachments: string[]
  disabled?: boolean
  voiceEnabled?: boolean
  recording?: boolean
  transcribing?: boolean
  speaking?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'send'): void
  (e: 'stop'): void
  (e: 'attach', file: File): void
  (e: 'removeAttachment', url: string): void
  (e: 'toggleRecording'): void
  (e: 'cancelRecording'): void
  (e: 'stopSpeaking'): void
  (e: 'imageMode'): void
}>()

const textarea = ref<HTMLTextAreaElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const toolsRef = ref<HTMLElement | null>(null)
const extraOpen = ref(false)

/** 加号菜单：点菜单外面或按 Esc 收起（原先只能再点一次加号或选一项才关） */
function onDocumentPointerDown(event: PointerEvent) {
  if (!toolsRef.value?.contains(event.target as Node))
    extraOpen.value = false
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape')
    extraOpen.value = false
}

watch(extraOpen, (open) => {
  if (open) {
    document.addEventListener('pointerdown', onDocumentPointerDown, true)
    document.addEventListener('keydown', onDocumentKeydown, true)
  }
  else {
    document.removeEventListener('pointerdown', onDocumentPointerDown, true)
    document.removeEventListener('keydown', onDocumentKeydown, true)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  document.removeEventListener('keydown', onDocumentKeydown, true)
})

function resize() {
  const el = textarea.value
  if (!el)
    return
  el.style.height = 'auto'
  const max = window.matchMedia('(max-width: 600px)').matches ? 132 : 148
  el.style.height = `${Math.min(el.scrollHeight, max)}px`
  el.style.overflowY = el.scrollHeight > max ? 'auto' : 'hidden'
}

function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLTextAreaElement).value)
  nextTick(resize)
}

function onKeydown(event: KeyboardEvent) {
  if (event.isComposing)
    return
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    if (props.canSend)
      emit('send')
  }
}

function chooseFile() {
  fileInput.value?.click()
}

function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file)
    emit('attach', file)
  input.value = ''
}

watch(() => props.modelValue, () => nextTick(resize))
watch(() => props.disabled, () => nextTick(resize))
</script>

<template>
  <div class="xq-composer-wrap">
    <div class="xq-composer">
      <div v-if="attachments.length" class="xq-composer__attachments">
        <div v-for="url in attachments" :key="url" class="xq-attachment">
          <img :src="url" alt="参考图">
          <button type="button" aria-label="移除参考图" @click="emit('removeAttachment', url)">
            ×
          </button>
        </div>
      </div>

      <div v-if="recording || transcribing" class="xq-recording">
        <span class="xq-recording__dot" />
        <span>{{ transcribing ? '正在识别语音…' : '正在聆听，点击麦克风结束' }}</span>
        <button v-if="recording" type="button" @click="emit('cancelRecording')">
          取消
        </button>
      </div>

      <div class="xq-composer__input">
        <textarea
          ref="textarea"
          :value="modelValue"
          rows="1"
          :disabled="disabled"
          :placeholder="attaching ? '图片上传中…' : '给小秋发消息，或贴一张参考图…'"
          aria-label="给小秋发消息"
          @input="onInput"
          @keydown="onKeydown"
        />
        <div ref="toolsRef" class="xq-composer__tools">
          <input ref="fileInput" type="file" accept="image/*" hidden @change="onFile">
          <button
            v-if="speaking"
            class="xq-icon-btn xq-icon-btn--on"
            type="button"
            aria-label="停止语音播放"
            @click="emit('stopSpeaking')"
          >
            <Icon icon="tabler:volume" width="18" height="18" />
          </button>
          <button
            v-if="voiceEnabled"
            class="xq-icon-btn"
            :class="{ 'xq-icon-btn--recording': recording }"
            type="button"
            :aria-label="recording ? '停止语音输入' : '开始语音输入'"
            :disabled="transcribing || disabled"
            @click="emit('toggleRecording')"
          >
            <Icon :icon="transcribing ? 'tabler:loader' : recording ? 'tabler:player-stop-filled' : 'tabler:microphone'" width="18" height="18" />
          </button>
          <button
            class="xq-icon-btn"
            type="button"
            aria-label="上传参考图"
            :disabled="attaching || disabled"
            @click="chooseFile"
          >
            <Icon :icon="attaching ? 'tabler:loader' : 'tabler:photo'" width="18" height="18" />
          </button>
          <button
            class="xq-icon-btn"
            :class="{ 'xq-icon-btn--on': extraOpen }"
            type="button"
            aria-label="更多输入选项"
            :aria-expanded="extraOpen"
            @click="extraOpen = !extraOpen"
          >
            <Icon icon="tabler:plus" width="19" height="19" />
          </button>
          <div v-if="extraOpen" class="xq-composer__extras">
            <button type="button" @click="emit('imageMode'); extraOpen = false">
              <Icon icon="tabler:sparkles" width="16" height="16" />
              生图模式
            </button>
            <button type="button" :disabled="attaching || disabled" @click="chooseFile(); extraOpen = false">
              <Icon icon="tabler:photo" width="16" height="16" />
              上传参考图
            </button>
          </div>
          <button
            v-if="streaming"
            class="xq-send-btn xq-send-btn--stop"
            type="button"
            aria-label="停止生成"
            @click="emit('stop')"
          >
            <Icon icon="tabler:player-stop-filled" width="17" height="17" />
          </button>
          <button
            v-else
            class="xq-send-btn"
            type="button"
            aria-label="发送消息"
            :disabled="!canSend || disabled"
            @click="emit('send')"
          >
            <Icon icon="tabler:arrow-up" width="19" height="19" />
          </button>
        </div>
      </div>
      <div class="xq-composer__hint">
        Enter 发送 · Shift + Enter 换行 · 小秋的回答也可能有误，请重要信息自行核实
      </div>
    </div>
  </div>
</template>

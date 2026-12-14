<!-- eslint-disable vue/html-self-closing -->
<script setup lang="ts">
import { Icon } from '@iconify/vue'

import { computed, nextTick, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { uploadFile, uploadPhoto } from '@/api/editPostAndComment/utils'

import { showMsg } from '@/components/MessageBox'
import KaomojiPicker from './KaomojiPicker.vue'
import MarkdownContainer from './MarkdownContainer.vue'

/**
 * Markdown 编辑器:
 * 单行图标工具栏 + 选中即包裹 + 键盘快捷键 + 列表自动续行 + 编辑/预览胶囊切换。
 * compact=评论区(2~6 行自动增高) / fill=发帖页(占满剩余高度)。
 */

const props = withDefaults(
  defineProps<{
    /** 提交请求进行中：禁用发送并显示「发送中」 */
    submitBusy?: boolean
    /** 评论区等场景：更紧凑的工具栏与输入框 */
    compact?: boolean
    /** 发帖页：占满父容器剩余高度 */
    fill?: boolean
    /** 显示「插入音乐」按钮（发帖页），点击向父组件发 insert-music 事件 */
    musicEnabled?: boolean
    /** 发帖页顶部已有发送按钮时，隐藏编辑器底部重复操作条 */
    hideActions?: boolean
    placeholder?: string
  }>(),
  {
    submitBusy: false,
    compact: false,
    fill: false,
    musicEnabled: false,
    hideActions: false,
    placeholder: '请输入正文',
  },
)

const emit = defineEmits<{
  send: []
  insertMusic: []
}>()

const isBusy = computed(() => props.submitBusy)

function emitSend() {
  if (isBusy.value)
    return
  emit('send')
}

const isPreview = ref(false)
const fileInputId = useId()
const fileInputRef = useTemplateRef<HTMLInputElement>('fileInput')
const fileUploadId = useId()
const fileUploadRef = useTemplateRef<HTMLInputElement>('fileUpload')
const textarea = useTemplateRef<HTMLTextAreaElement>('textarea')

const modelValue = defineModel({
  type: String,
  required: true,
})

/* ---------------- 图片上传(点击/粘贴，非阻塞) ---------------- */

interface UploadTask {
  id: string
  name: string
  url: string
  progress: number
}

const uploadTasks = ref<UploadTask[]>([])

function openImagePicker() {
  fileInputRef.value?.click()
}

function replaceLocalImage(localUrl: string, remoteUrl: string) {
  const el = textarea.value
  const selectionStart = el?.selectionStart ?? 0
  const selectionEnd = el?.selectionEnd ?? 0
  const current = modelValue.value
  const next = current.replace(/!\[[^\]]*\]\(([^)]+)\)/g, (full, url) => url === localUrl ? `![图片](${remoteUrl})` : full)
  if (next === current)
    return
  modelValue.value = next
  nextTick(() => {
    if (el && document.activeElement === el)
      el.setSelectionRange(selectionStart, selectionEnd)
  })
}

function removeLocalImage(localUrl: string) {
  const el = textarea.value
  const selectionStart = el?.selectionStart ?? 0
  const selectionEnd = el?.selectionEnd ?? 0
  const current = modelValue.value
  const next = current.replace(/!\[[^\]]*\]\(([^)]+)\)/g, (full, url) => url === localUrl ? '' : full)
  if (next === current)
    return
  modelValue.value = next
  nextTick(() => {
    if (el && document.activeElement === el)
      el.setSelectionRange(selectionStart, selectionEnd)
  })
}

function upload(file: File) {
  if (!file)
    return
  const localUrl = URL.createObjectURL(file)
  const marker = `![${file.name}](${localUrl})`
  insertAtCursor(marker)
  const task: UploadTask = { id: localUrl, name: file.name, url: localUrl, progress: 0 }
  uploadTasks.value.push(task)

  void uploadPhoto(file, (percent) => {
    const current = uploadTasks.value.find(item => item.id === localUrl)
    if (current)
      current.progress = percent
  })
    .then((data) => {
      replaceLocalImage(localUrl, data.fileURL)
      showMsg(data.message || '图片上传成功')
    })
    .catch((error) => {
      removeLocalImage(localUrl)
      console.error('Error uploading file:', error)
      showMsg('图片上传失败，请重试')
    })
    .finally(() => {
      URL.revokeObjectURL(localUrl)
      uploadTasks.value = uploadTasks.value.filter(item => item.id !== localUrl)
    })
}

function handleImageUpload(event: Event) {
  const el = event.target as HTMLInputElement
  const file = el.files?.[0]
  if (file)
    upload(file)
  el.value = ''
}

function openFilePicker() {
  fileUploadRef.value?.click()
}

async function handleFileUpload(event: Event) {
  const el = event.target as HTMLInputElement
  const file = el.files?.[0]
  if (!file) {
    el.value = ''
    return
  }
  try {
    const data = await uploadFile(file)
    showMsg(data.message)
    insertAtCursor(`[${file.name}](${data.fileURL})`)
  }
  catch (error) {
    console.error('Error uploading file:', error)
    showMsg('上传失败，请重试')
  }
  finally {
    el.value = ''
  }
}

function handlePaste(event: ClipboardEvent) {
  const items = event.clipboardData?.items
  if (!items)
    return
  for (let i = 0; i < items.length; ++i) {
    const item = items[i]
    if (item.kind === 'file') {
      const file = item.getAsFile()
      if (!file)
        return
      event.preventDefault()
      upload(file)
    }
  }
}

/* ---------------- 格式化:行内包裹 + 行级前缀 + 块级插入 ---------------- */

type FormatKind
  = | 'heading'
    | 'bold'
    | 'italic'
    | 'strike'
    | 'quote'
    | 'ul'
    | 'ol'
    | 'table'
    | 'hr'
    | 'code'

/** 行内包裹型:有选中→包裹选区;无选中→插入占位并选中占位文字 */
const INLINE_WRAPPERS: Partial<Record<FormatKind, { token: string, placeholder: string }>> = {
  bold: { token: '**', placeholder: '粗体' },
  italic: { token: '*', placeholder: '斜体' },
  strike: { token: '~~', placeholder: '删除线' },
  code: { token: '`', placeholder: '代码' },
}

/** 行级前缀型:对选中区域涉及的每一行加/加不了就新起一行 */
const LINE_PREFIXES: Partial<Record<FormatKind, { marker: string, placeholder: string }>> = {
  heading: { marker: '### ', placeholder: '标题' },
  quote: { marker: '> ', placeholder: '引用' },
  ul: { marker: '- ', placeholder: '列表项' },
  ol: { marker: '1. ', placeholder: '列表项' },
}

function insertAtCursor(text: string, selectOffset?: [number, number]) {
  const el = textarea.value
  if (!el)
    return
  const s = el.selectionStart
  const e = el.selectionEnd
  modelValue.value = modelValue.value.slice(0, s) + text + modelValue.value.slice(e)
  const base = s + text.length
  const [from, to] = selectOffset ?? [0, 0]
  nextTick(() => {
    el.focus()
    el.setSelectionRange(base + from, base + to)
  })
}

defineExpose({ insertAtCursor })

/* ---------------- 颜文字表情面板 ---------------- */

const kaomojiOpen = ref(false)
const kaomojiBtn = useTemplateRef<HTMLElement>('kaomojiBtn')

/** 触屏设备（无 hover 的粗指针）：表情面板与软键盘互斥，避免插入后互相抢屏 */
const isCoarse
  = typeof window !== 'undefined'
    && window.matchMedia('(hover: none) and (pointer: coarse)').matches

function toggleKaomoji() {
  if (isPreview.value)
    isPreview.value = false
  kaomojiOpen.value = !kaomojiOpen.value
  // 触屏开面板即收键盘：面板顶替键盘区域，插入时不回焦可连点
  if (kaomojiOpen.value && isCoarse)
    textarea.value?.blur()
}

function insertKaomoji(face: string) {
  // 已有内容的行中追加时补一个空格分隔，行首/空白后直插
  const el = textarea.value
  const prev = el && el.selectionStart > 0 ? modelValue.value[el.selectionStart - 1] : ''
  const text = prev && !/[\s（([【]/.test(prev) ? ` ${face}` : face
  if (!el) {
    modelValue.value += text
    return
  }
  const s = el.selectionStart
  const e = el.selectionEnd
  modelValue.value = modelValue.value.slice(0, s) + text + modelValue.value.slice(e)
  const caret = s + text.length
  if (isCoarse) {
    // 触屏不回焦（键盘保持收起、面板常驻），只推进光标缓存供下次插入接续
    el.setSelectionRange(caret, caret)
  }
  else {
    nextTick(() => {
      el.focus()
      el.setSelectionRange(caret, caret)
    })
  }
}

/** 触屏点输入框 = 收面板唤键盘（互斥的另一侧；桌面允许面板开着打字） */
function onEditorFocusIn(e: FocusEvent) {
  if (kaomojiOpen.value && isCoarse && e.target === textarea.value)
    kaomojiOpen.value = false
}

/** 对选区涉及的行区间做前缀处理(选中多行时逐行加前缀) */
function prefixLines(marker: string, placeholder: string) {
  const el = textarea.value
  if (!el)
    return
  const value = modelValue.value
  const s = el.selectionStart
  const e = el.selectionEnd
  const lineStart = value.lastIndexOf('\n', s - 1) + 1
  const lineEndRaw = value.indexOf('\n', e)
  const lineEnd = lineEndRaw === -1 ? value.length : lineEndRaw
  const block = value.slice(lineStart, lineEnd)
  const isEmpty = s === e && block.trim() === ''

  if (isEmpty) {
    // 空行:插入「marker 占位」并选中占位文字
    insertAtCursor(`${marker}${placeholder}`, [-placeholder.length, 0])
    return
  }
  const lines = block.split('\n')
  const prefixed = lines.map((ln, i) => {
    const mk = marker === LINE_PREFIXES.ol!.marker ? `${i + 1}. ` : marker
    // 已有同名前缀的行不重复加(无序列表再点一次不加「- -」;撤销能力交给用户手删)
    return mk + ln
  })
  const next = prefixed.join('\n')
  modelValue.value = value.slice(0, lineStart) + next + value.slice(lineEnd)
  nextTick(() => {
    el.focus()
    el.setSelectionRange(lineStart, lineStart + next.length)
  })
}

function applyFormat(kind: FormatKind) {
  const el = textarea.value
  if (!el)
    return
  if (isPreview.value)
    isPreview.value = false

  const inline = INLINE_WRAPPERS[kind]
  if (inline) {
    const s = el.selectionStart
    const e = el.selectionEnd
    if (s !== e) {
      const sel = modelValue.value.slice(s, e)
      // 已包裹则解开,否则包裹
      if (sel.startsWith(inline.token) && sel.endsWith(inline.token) && sel.length >= inline.token.length * 2) {
        const inner = sel.slice(inline.token.length, -inline.token.length)
        modelValue.value = modelValue.value.slice(0, s) + inner + modelValue.value.slice(e)
        nextTick(() => {
          el.focus()
          el.setSelectionRange(s, s + inner.length)
        })
      }
      else {
        modelValue.value = `${modelValue.value.slice(0, s)}${inline.token}${sel}${inline.token}${modelValue.value.slice(e)}`
        nextTick(() => {
          el.focus()
          el.setSelectionRange(s + inline.token.length, s + inline.token.length + sel.length)
        })
      }
      return
    }
    insertAtCursor(`${inline.token}${inline.placeholder}${inline.token}`, [
      -inline.placeholder.length - inline.token.length,
      -inline.token.length,
    ])
    return
  }

  const line = LINE_PREFIXES[kind]
  if (line) {
    prefixLines(line.marker, line.placeholder)
    return
  }

  if (kind === 'table') {
    insertAtCursor('\n| 列1 | 列2 | 列3 |\n| --- | --- | --- |\n| 内容1 | 内容2 | 内容3 |\n')
    return
  }
  if (kind === 'hr') {
    insertAtCursor('\n---\n')
  }
}

/* ---------------- 键盘:Ctrl+B/I/S、Ctrl+Enter 发送、回车续列表 ---------------- */

function handleKeydown(event: KeyboardEvent) {
  const mod = event.ctrlKey || event.metaKey

  // 中文输入法合成中的回车/快捷键不拦截
  if (event.isComposing)
    return

  if (mod && event.key === 'Enter') {
    event.preventDefault()
    emitSend()
    return
  }

  if (mod && !event.shiftKey && !event.altKey) {
    const k = event.key.toLowerCase()
    if (k === 'b' || k === 'i' || k === 's') {
      event.preventDefault()
      applyFormat(k === 'b' ? 'bold' : k === 'i' ? 'italic' : 'strike')
      return
    }
  }

  // 回车自动续列表;Shift+Enter 交给软换行
  if (event.key === 'Enter' && !event.shiftKey) {
    const el = textarea.value
    if (!el)
      return
    const s = el.selectionStart
    const e = el.selectionEnd
    if (s !== e)
      return
    const upto = modelValue.value.slice(0, s)
    const lineStart = upto.lastIndexOf('\n') + 1
    const curLine = upto.slice(lineStart)
    // eslint-disable-next-line regexp/no-super-linear-backtracking -- 只解析当前单行列表前缀
    const m = curLine.match(/^([ \t]*)([-*+]|\d+[.)])([ \t]+)(.*)$/)
    if (!m)
      return
    event.preventDefault()
    const rest = m[4]
    // 空列表项上回车:退出列表(清掉当前行的标记)
    if (!rest) {
      modelValue.value = modelValue.value.slice(0, lineStart) + modelValue.value.slice(s)
      nextTick(() => {
        el.focus()
        el.setSelectionRange(lineStart, lineStart)
      })
      return
    }
    let marker = m[2]
    if (/\d/.test(marker))
      marker = marker.replace(/\d+/, String(Number.parseInt(marker) + 1))
    const insert = `\n${m[1]}${marker} `
    modelValue.value = upto + insert + modelValue.value.slice(s)
    nextTick(() => {
      el.focus()
      el.setSelectionRange(s + insert.length, s + insert.length)
    })
  }
}

/* ---------------- 自动增高 ---------------- */

/** 评论区 compact：最少 4 行，最多 6 行，超出后框内滚动 */
const COMPACT_MIN_LINES = 4
const COMPACT_MAX_LINES = 6

function getCompactLineMetrics(el: HTMLTextAreaElement) {
  const style = window.getComputedStyle(el)
  const lineHeight = Number.parseFloat(style.lineHeight) || 21
  const paddingTop = Number.parseFloat(style.paddingTop) || 10
  const paddingBottom = Number.parseFloat(style.paddingBottom) || 10
  return { lineHeight, padding: paddingTop + paddingBottom }
}

function autoResize() {
  if (!textarea.value)
    return
  const el = textarea.value
  if (props.fill) {
    el.style.height = ''
    el.style.maxHeight = ''
    el.style.overflowY = ''
    return
  }
  if (props.compact) {
    const { lineHeight, padding } = getCompactLineMetrics(el)
    const minH = Math.ceil(padding + lineHeight * COMPACT_MIN_LINES)
    const maxH = Math.ceil(padding + lineHeight * COMPACT_MAX_LINES)
    el.style.minHeight = `${minH}px`
    el.style.maxHeight = `${maxH}px`
    // 先重置高度再测量，避免 scrollHeight 被旧高度卡住
    el.style.height = 'auto'
    el.style.overflowY = 'hidden'
    const scrollH = el.scrollHeight
    const next = Math.min(maxH, Math.max(minH, scrollH))
    el.style.height = `${next}px`
    el.style.overflowY = scrollH > maxH ? 'auto' : 'hidden'
    return
  }
  el.style.minHeight = ''
  el.style.maxHeight = ''
  const minHeight = 450
  el.style.height = `${minHeight}px`
  el.style.overflowY = 'hidden'
  el.style.height = `${Math.max(minHeight, el.scrollHeight)}px`
}

function handleInput(event: Event) {
  const top = document.body.scrollTop
  const el = event.target as HTMLTextAreaElement
  modelValue.value = el.value
  autoResize()
  nextTick(() => {
    document.body.scrollTop = top
  })
}

onMounted(() => {
  nextTick(() => {
    autoResize()
    requestAnimationFrame(() => autoResize())
  })
})

watch(textarea, (el) => {
  if (el)
    nextTick(() => autoResize())
})

watch(() => props.fill, () => {
  nextTick(autoResize)
})

watch(() => props.compact, () => {
  nextTick(autoResize)
})

watch(modelValue, () => {
  nextTick(autoResize)
})

watch(isPreview, (preview) => {
  if (!preview)
    nextTick(autoResize)
})
</script>

<template>
  <div
    id="mdRoot"
    class="md-editor"
    :class="{ 'md-editor--compact': compact, 'md-editor--fill': fill }"
    @focusin="onEditorFocusIn"
  >
    <div class="md-editor__toolbar">
      <!-- 左侧:格式化图标组(窄屏横向滑动),竖线分隔 -->
      <div v-scroll-fade class="md-editor__tools" role="toolbar" aria-label="格式化工具">
        <button type="button" class="md-editor__tool" title="标题 (行首 ###)" @click="applyFormat('heading')">
          <Icon icon="tabler:heading" width="17" height="17" aria-hidden="true" />
        </button>
        <button type="button" class="md-editor__tool" title="粗体 (Ctrl+B)" @click="applyFormat('bold')">
          <Icon icon="tabler:bold" width="17" height="17" aria-hidden="true" />
        </button>
        <button type="button" class="md-editor__tool" title="斜体 (Ctrl+I)" @click="applyFormat('italic')">
          <Icon icon="tabler:italic" width="17" height="17" aria-hidden="true" />
        </button>
        <button type="button" class="md-editor__tool" title="删除线 (Ctrl+S)" @click="applyFormat('strike')">
          <Icon icon="tabler:strikethrough" width="17" height="17" aria-hidden="true" />
        </button>
        <span class="md-editor__sep" aria-hidden="true" />
        <button type="button" class="md-editor__tool" title="引用" @click="applyFormat('quote')">
          <Icon icon="tabler:quote" width="17" height="17" aria-hidden="true" />
        </button>
        <button type="button" class="md-editor__tool" title="无序列表" @click="applyFormat('ul')">
          <Icon icon="tabler:list" width="17" height="17" aria-hidden="true" />
        </button>
        <button type="button" class="md-editor__tool" title="有序列表" @click="applyFormat('ol')">
          <Icon icon="tabler:list-numbers" width="17" height="17" aria-hidden="true" />
        </button>
        <span class="md-editor__sep" aria-hidden="true" />
        <button type="button" class="md-editor__tool" title="代码 (可用反引号包裹)" @click="applyFormat('code')">
          <Icon icon="tabler:code" width="17" height="17" aria-hidden="true" />
        </button>
        <button type="button" class="md-editor__tool" title="表格" @click="applyFormat('table')">
          <Icon icon="tabler:table" width="17" height="17" aria-hidden="true" />
        </button>
        <button type="button" class="md-editor__tool" title="分割线" @click="applyFormat('hr')">
          <Icon icon="tabler:minus" width="17" height="17" aria-hidden="true" />
        </button>
      </div>

      <!-- 右侧:表情 / 附件 / 编辑预览切换(胶囊 chips) -->
      <div class="md-editor__tools-right">
        <button
          ref="kaomojiBtn"
          type="button"
          class="md-editor__tool"
          :class="{ 'md-editor__tool--active': kaomojiOpen }"
          title="插入表情"
          aria-label="插入表情"
          :aria-expanded="kaomojiOpen"
          @click="toggleKaomoji"
        >
          <Icon icon="tabler:mood-smile" width="17" height="17" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="md-editor__tool"
          :title="uploadTasks.length ? '图片上传中，可继续编辑' : '插入图片(可直接粘贴)'"
          @click="openImagePicker"
        >
          <Icon
            :icon="uploadTasks.length ? 'tabler:loader-2' : 'tabler:photo'"
            :class="{ 'animate-spin': uploadTasks.length > 0 }"
            width="17"
            height="17"
            aria-hidden="true"
          />
        </button>
        <button type="button" class="md-editor__tool" title="上传文件" @click="openFilePicker">
          <Icon icon="tabler:paperclip" width="17" height="17" aria-hidden="true" />
        </button>
        <button
          v-if="musicEnabled"
          type="button"
          class="md-editor__tool"
          title="插入音乐"
          @click="emit('insertMusic')"
        >
          <Icon icon="tabler:disc" width="17" height="17" aria-hidden="true" />
        </button>
        <div class="md-editor__mode" role="group" aria-label="编辑与预览切换">
          <button
            type="button"
            class="md-editor__mode-chip"
            :class="{ 'md-editor__mode-chip--active': !isPreview }"
            :aria-pressed="!isPreview"
            @click="isPreview = false"
          >
            编辑
          </button>
          <button
            type="button"
            class="md-editor__mode-chip"
            :class="{ 'md-editor__mode-chip--active': isPreview }"
            :aria-pressed="isPreview"
            @click="isPreview = true"
          >
            预览
          </button>
        </div>
        <input
          :id="fileInputId"
          ref="fileInput"
          type="file"
          accept="image/*"
          class="md-editor__file-input"
          @input="handleImageUpload"
        >
        <input
          :id="fileUploadId"
          ref="fileUpload"
          type="file"
          class="md-editor__file-input"
          @input="handleFileUpload"
        >
      </div>
    </div>

    <div v-if="uploadTasks.length" class="md-editor__uploads" aria-live="polite">
      <div v-for="task in uploadTasks" :key="task.id" class="md-editor__upload">
        <img :src="task.url" alt="" class="md-editor__upload-thumb">
        <div class="md-editor__upload-main">
          <span class="md-editor__upload-name">{{ task.name }}</span>
          <progress :value="task.progress" max="100" />
        </div>
        <span class="md-editor__upload-percent">{{ task.progress }}%</span>
      </div>
    </div>

    <div class="md-editor__body" :class="{ 'md-editor__body--preview': isPreview }">
      <textarea
        v-show="!isPreview"
        ref="textarea"
        :value="modelValue"
        :placeholder="placeholder"
        @input="handleInput"
        @paste="handlePaste"
        @keydown="handleKeydown"
      />
      <MarkdownContainer
        v-show="isPreview"
        class="md-editor__preview-pane"
        :markdown-content="modelValue || ''"
      />
    </div>

    <div v-if="!fill && !hideActions" class="md-editor__actions">
      <span class="md-editor__hint">Markdown，图片可粘贴，Ctrl+Enter 发送</span>
      <div
        class="md-editor__action md-editor__action--primary"
        :class="{ 'md-editor__action--busy': isBusy }"
        role="button"
        tabindex="0"
        @click="emitSend"
        @keydown.enter="emitSend"
      >
        {{ isBusy ? '发送中…' : '发送' }}
      </div>
    </div>
    <div v-else-if="fill && !hideActions" class="md-editor__actions md-editor__actions--fill">
      <span class="md-editor__fill-hint">支持 Markdown，图片可粘贴，Ctrl+Enter 发送</span>
      <div
        class="md-editor__action md-editor__action--primary"
        :class="{ 'md-editor__action--busy': isBusy }"
        role="button"
        tabindex="0"
        @click="emitSend"
        @keydown.enter="emitSend"
      >
        {{ isBusy ? '发送中…' : '发送' }}
      </div>
    </div>

    <!-- 颜文字面板:Teleport 到 body,锚定在上方表情按钮 -->
    <KaomojiPicker
      :open="kaomojiOpen"
      :trigger="kaomojiBtn"
      @close="kaomojiOpen = false"
      @select="insertKaomoji"
    />
  </div>
</template>

<style scoped lang="scss">
.md-editor {
  width: 100%;
}

/* ---------- 图片上传进度 ---------- */
.md-editor__uploads {
  display: grid;
  gap: 8px;
  margin: 0 0 10px;
  padding: 10px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-card);
}

.md-editor__upload {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.md-editor__upload-thumb {
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  border-radius: 6px;
  object-fit: cover;
}

.md-editor__upload-main {
  min-width: 0;
  flex: 1;
}

.md-editor__upload-name {
  display: block;
  overflow: hidden;
  margin-bottom: 5px;
  color: var(--color-text-secondary);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.md-editor__upload-main progress {
  display: block;
  width: 100%;
  height: 5px;
  overflow: hidden;
  border: 0;
  border-radius: 999px;
  background: var(--color-tag-bg);
  accent-color: var(--accent);
}

.md-editor__upload-percent {
  flex: 0 0 auto;
  color: var(--color-text-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

/* ---------- 工具栏:干净的分隔图标条,单行不换行,窄屏横向滑动 ---------- */

.md-editor__toolbar {
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.md-editor__tools,
.md-editor__tools-right {
  display: flex;
  gap: 2px;
  align-items: center;
  min-width: 0;
}

.md-editor__tools {
  flex: 1 1 auto;
  flex-wrap: nowrap;
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  padding: 1px;

  &::-webkit-scrollbar {
    display: none;
  }
}

.md-editor__tools-right {
  flex-shrink: 0;
}

/* 图标按钮:透明底,hover 浅灰圆角块 */
.md-editor__tool {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 30px;
  height: 30px;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }

  /* 面板开着时按钮保持高亮（表情/附件等触发钮共用） */
  &--active {
    background: var(--color-tag-bg);
    color: var(--accent);
  }
}

/* 触屏：工具按钮加到 40px（工具行可横向滑动，不会挤爆） */
@media (max-width: 768px) {
  .md-editor__tool {
    width: 40px;
    height: 40px;
  }
}

/* 分组竖线 */
.md-editor__sep {
  flex-shrink: 0;
  width: 1px;
  height: 16px;
  margin: 0 4px;
  background: var(--color-hr);
}

/* 编辑/预览切换:胶囊 chips(激活 = 浅灰底 + 加粗,保持克制不用主色) */
.md-editor__mode {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: 6px;
  padding: 2px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
}

.md-editor__mode-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 24px;
  margin: 0;
  padding: 0 12px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 500;
  font-family: inherit;
  line-height: 1;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    color: var(--color-text);
  }

  &--active {
    background: var(--color-card);
    color: var(--color-text);
    font-weight: 700;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
  }
}

.md-editor__file-input {
  position: absolute;
  width: 0;
  height: 0;
  opacity: 0;
  pointer-events: none;
}

/* ---------- 输入区:浅灰底无边框输入框,聚焦亮起主色描边 ---------- */

.md-editor__body {
  display: flex;
  flex-direction: column;
  width: 100%;
  gap: 0;

  textarea {
    flex: 0 0 auto;
    width: 100%;
    border: none;
    border-radius: var(--radius-md);
    padding: 10px 12px;
    background: var(--color-tag-bg);
    color: var(--color-text);
    font-family: inherit;
    font-size: 14px;
    line-height: 1.5;
    resize: none;
    box-sizing: border-box;
    transition:
      background 0.15s ease,
      box-shadow 0.15s ease;

    &::placeholder {
      color: var(--color-text-muted);
    }

    &:focus {
      outline: none;
      background: var(--color-card);
      box-shadow: 0 0 0 1.5px var(--accent);
    }
  }
}

/* 非 compact / 非 fill：默认约 3 行起 */
.md-editor:not(.md-editor--compact):not(.md-editor--fill) .md-editor__body textarea {
  min-height: 96px;
  overflow: hidden;
}

/* 移动端输入字号 ≥16px：iOS 聚焦小于 16px 的输入框会强制放大整页 */
@media (max-width: 768px) {
  .md-editor__body textarea {
    font-size: 16px;
  }
}

.md-editor__body--preview {
  .md-editor__preview-pane {
    flex: 1 1 auto;
    width: 100%;
    min-height: 96px;
    border-radius: var(--radius-md);
    padding: 10px 12px;
    background: var(--color-tag-bg);
    border: none;
    box-sizing: border-box;
    overflow: auto;
  }
}

.md-editor--fill .md-editor__body--preview .md-editor__preview-pane {
  min-height: 240px;
}

/* ---------- 底部动作行 ---------- */

.md-editor__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
  flex-shrink: 0;
}

.md-editor__hint {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12px;
  color: var(--color-text-muted);
  line-height: 1.4;
}

.md-editor__action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 80px;
  min-height: 34px;
  margin: 0;
  padding: 7px 18px;
  border-radius: var(--radius-full);
  border: none;
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
  font-size: 13px;
  font-weight: 500;
  font-family: inherit;
  letter-spacing: 0;
  line-height: 1.4;
  cursor: pointer;
  user-select: none;
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }

  /* 评论区发送:主色按钮 */
  &--primary {
    background: var(--color-primary);
    color: var(--color-button);

    &:hover {
      background: var(--accent-hover);
      color: var(--color-button);
    }
  }

  &--busy {
    opacity: 0.7;
    cursor: wait;
    pointer-events: none;
  }
}

/* ---------- 发帖页 fill 模式 ---------- */

.md-editor--fill {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;

  .md-editor__toolbar {
    flex-shrink: 0;
    margin-bottom: 8px;
  }

  .md-editor__body {
    flex: 1 1 auto;
    min-height: 0;
    height: 100%;
    flex-direction: column;
    overflow: hidden;

    textarea {
      flex: 1 1 auto;
      min-height: 0;
      height: 100%;
      max-height: none;
      resize: none;
      overflow: auto;
      font-size: 15px;
      line-height: 1.55;
      padding: 12px 14px;
      border-radius: var(--radius-md);
      scrollbar-width: thin;
      scrollbar-color: var(--color-scroll-thumb) transparent;

      &::-webkit-scrollbar {
        width: 8px;
      }

      &::-webkit-scrollbar-thumb {
        background: var(--color-scroll-thumb);
        border-radius: 4px;
      }
    }
  }

  .md-editor__body--preview .md-editor__preview-pane {
    flex: 1 1 auto;
    min-height: 0;
    height: 100%;
    max-height: none;
    overflow: auto;
    font-size: 15px;
    padding: 12px 14px;
    border-radius: var(--radius-md);
    scrollbar-width: thin;
    scrollbar-color: var(--color-scroll-thumb) transparent;

    &::-webkit-scrollbar {
      width: 8px;
    }

    &::-webkit-scrollbar-thumb {
      background: var(--color-scroll-thumb);
      border-radius: 4px;
    }
  }
}

.md-editor__actions--fill {
  flex-shrink: 0;
  margin-top: 8px;
  padding: 0;
  justify-content: space-between;
  border: none;
  border-radius: 0;
  background: transparent;
}

/* 发帖页的发送 = 发布动作,用点缀红 */
.md-editor--fill .md-editor__action--primary {
  background: var(--color-to-post-bg);
  color: var(--color-to-post);

  &:hover {
    background: var(--color-to-post-bg);
    color: var(--color-to-post);
    opacity: 0.92;
  }
}

.md-editor__fill-hint {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12px;
  color: var(--color-text-muted);
  line-height: 1.4;
}

/* ---------- 评论区 compact ---------- */

.md-editor--compact {
  .md-editor__toolbar {
    margin-bottom: 6px;
  }

  .md-editor__body textarea {
    min-height: calc(20px + 1.5em * 4);
    max-height: calc(20px + 1.5em * 6);
    height: auto;
    font-size: 14px;
    line-height: 1.5;
    overflow-y: hidden;
    scrollbar-width: thin;
    scrollbar-color: var(--color-scroll-thumb) transparent;

    &::-webkit-scrollbar {
      width: 6px;
    }

    &::-webkit-scrollbar-thumb {
      background: var(--color-scroll-thumb);
      border-radius: 3px;
    }
  }

  .md-editor__body--preview .md-editor__preview-pane {
    min-height: calc(20px + 1.5em * 4);
    max-height: calc(20px + 1.5em * 6);
    overflow-y: auto;
  }

  .md-editor__actions {
    margin-top: 6px;
  }

  .md-editor__action {
    min-width: 72px;
    min-height: 32px;
    padding: 6px 16px;
  }
}

@media screen and (max-width: 768px) {
  .md-editor__actions {
    justify-content: stretch;
  }

  .md-editor__action {
    flex: 1;
  }

  .md-editor__hint {
    display: none;
  }

  /* fill 模式底栏在移动端整体隐藏：发帖页顶栏已有红色「发送」，底栏再摆一颗
     同屏重复，且提示语「Ctrl+Enter 发送」是桌面话术；打分发布页未接 @send，
     那颗按钮本就无效。两处页面各有自己的提交入口，隐藏不影响提交 */
  .md-editor__actions--fill {
    display: none;
  }
}

/* 触屏：工具栏分两行——第一行格式化工具（横向滑动），第二行表情 / 图片 / 附件 / 编辑预览。
   单行时右组被压缩，按钮会和「编辑 / 预览」胶囊叠在一起。 */
@media (max-width: 768px) {
  .md-editor__toolbar {
    flex-wrap: wrap;
    row-gap: 6px;
  }

  .md-editor__tools {
    flex: 1 1 100%;
  }

  .md-editor__tools-right {
    flex: 1 1 100%;
    flex-wrap: wrap;
    row-gap: 4px;
  }

  .md-editor__mode-chip {
    min-height: 36px;
  }
}
</style>

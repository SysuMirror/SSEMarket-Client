<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { ref, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import { uploadResume } from '@/api/resume/uploadResume'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'

defineOptions({ name: 'ResumeUploadView' })

const router = useRouter()
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')

const title = ref('')
const description = ref('')
const isAnonymous = ref(false)
const selectedFile = ref<File | null>(null)
const isSubmitting = ref(false)

const allowedExt = ['.pdf', '.doc', '.docx', '.jpg', '.jpeg', '.png', '.webp', '.gif']

function triggerFileInput() {
  fileInput.value?.click()
}

function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file)
    return

  const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
  if (!allowedExt.includes(ext)) {
    showMsg('仅支持 PDF、Word、JPG、PNG、WebP、GIF 格式')
    input.value = ''
    return
  }
  if (file.size > 10 * 1024 * 1024) {
    showMsg('文件不能超过 10MB')
    input.value = ''
    return
  }
  selectedFile.value = file
}

function validate(): boolean {
  if (!title.value.trim()) {
    showMsg('请填写简历标题')
    return false
  }
  if (!selectedFile.value) {
    showMsg('请选择要上传的文件')
    return false
  }
  return true
}

async function submit() {
  if (isSubmitting.value || !validate())
    return

  isSubmitting.value = true
  try {
    const result = await uploadResume(
      selectedFile.value!,
      title.value.trim(),
      description.value.trim(),
      isAnonymous.value,
    )
    showMsg(result.msg || '上传成功')
    router.push(`/resume/${result.data.resumeID}`)
  }
  catch (e) {
    showMsg(e instanceof Error ? e.message : '上传失败')
  }
  finally {
    isSubmitting.value = false
  }
}

function goBack() {
  router.push('/resume')
}
</script>

<template>
  <div class="resume-upload-page">
    <header class="resume-upload-page__head">
      <button type="button" class="resume-upload-page__back" @click="goBack">
        <Icon icon="tabler:arrow-left" width="20" height="20" />
      </button>
      <h1 class="resume-upload-page__title">
        上传简历
      </h1>
    </header>

    <form class="resume-upload-page__form" @submit.prevent="submit">
      <label class="resume-upload-page__field">
        <span class="resume-upload-page__label">标题 <em>*</em></span>
        <input v-model="title" type="text" maxlength="50" placeholder="例如：2025 前端实习简历">
      </label>

      <label class="resume-upload-page__field">
        <span class="resume-upload-page__label">简介</span>
        <textarea v-model="description" rows="3" maxlength="500" placeholder="可选：方向、经历摘要等" />
      </label>

      <label class="resume-upload-page__field resume-upload-page__field--row">
        <input v-model="isAnonymous" type="checkbox">
        <span>匿名展示（他人看不到你的用户名）</span>
      </label>

      <div class="resume-upload-page__field">
        <span class="resume-upload-page__label">简历文件 <em>*</em></span>
        <input
          ref="fileInput"
          type="file"
          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,.gif,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png,image/webp,image/gif"
          class="resume-upload-page__file-input"
          @change="handleFileChange"
        >
        <button type="button" class="resume-upload-page__file-btn" @click="triggerFileInput">
          <Icon icon="tabler:paperclip" width="18" height="18" />
          {{ selectedFile ? selectedFile.name : '选择 PDF / Word / 图片' }}
        </button>
        <p class="resume-upload-page__hint">
          支持 PDF、Word、JPG、PNG、WebP、GIF，单文件不超过 10MB，每人最多 5 份
        </p>
      </div>

      <button type="submit" class="resume-upload-page__submit" :disabled="isSubmitting">
        <LoadingSpinner v-if="isSubmitting" :size="14" style="margin-right: 6px;" />
        {{ isSubmitting ? '上传中…' : '确认上传' }}
      </button>
    </form>
  </div>
</template>

<style scoped lang="scss">
.resume-upload-page {
  max-width: 520px;
  margin: 0 auto;
  padding: 0 14px 2rem;
  color: var(--color-text);
}

/* 页头：幽灵圆形返回钮 + 页面标题 */
.resume-upload-page__head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 1.25rem;
}

.resume-upload-page__back {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  margin-left: -8px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

.resume-upload-page__title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
}

/* 表单即通用内容卡 */
.resume-upload-page__form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-card);
}

.resume-upload-page__field {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;

  input[type='text'],
  textarea {
    padding: 10px 14px;
    border: none;
    border-radius: var(--radius-md);
    background: var(--color-tag-bg);
    color: var(--color-text);
    font-size: 0.9rem;
    font-family: inherit;
    resize: vertical;
    transition: box-shadow 0.15s ease, background 0.15s ease;

    &::placeholder {
      color: var(--color-text-muted);
    }

    &:focus {
      outline: none;
      background: var(--color-card);
      box-shadow: 0 0 0 1.5px var(--accent);
    }
  }

  &--row {
    flex-direction: row;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.875rem;

    input[type='checkbox'] {
      width: 16px;
      height: 16px;
      margin: 0;
      accent-color: var(--accent);
      cursor: pointer;
    }
  }
}

.resume-upload-page__label {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);

  em {
    color: var(--color-like);
    font-style: normal;
  }
}

.resume-upload-page__file-input {
  display: none;
}

/* 文件选择：虚线胶囊按钮 */
.resume-upload-page__file-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.65rem 0.9rem;
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-tag-bg);
  color: var(--color-text);
  font-size: 0.875rem;
  font-family: inherit;
  cursor: pointer;
  text-align: left;
  word-break: break-all;
  transition: background 0.15s ease, border-color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    border-color: var(--accent);
  }

  svg {
    color: var(--accent);
    flex-shrink: 0;
  }
}

.resume-upload-page__hint {
  margin: 0;
  font-size: 0.75rem;
  color: var(--color-text-muted);
}

/* 主色主按钮（全局胶囊） */
.resume-upload-page__submit {
  margin-top: 0.5rem;
  padding: 0.7rem;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-primary);
  color: var(--color-button, #fff);
  font-size: 1rem;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.15s ease, opacity 0.15s ease;

  &:hover:not(:disabled) {
    background: var(--accent-hover);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}
</style>

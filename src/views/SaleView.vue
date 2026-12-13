<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { ref, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import { uploadPhoto } from '@/api/editPostAndComment/utils'
import { createShopProduct } from '@/api/shop/mutations'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'
import { useUserStore } from '@/store/userStore'

defineOptions({ name: 'SaleView' })

const router = useRouter()
const { userInfo } = useUserStore()

const name = ref('')
const price = ref<number | ''>('')
const description = ref('')
const syncFeedPost = ref(true)
const previewUrls = ref<string[]>([])
const tempFiles = ref<File[]>([])
const submitting = ref(false)
// 发布时逐张传图：按钮显示「图片 i/N」，避免多图画床上传期间像卡死
const uploadingImageCount = ref(0)
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')

function triggerFileInput() {
  fileInput.value?.click()
}

function handleFiles(event: Event) {
  const files = (event.target as HTMLInputElement).files
  if (!files)
    return
  for (const file of Array.from(files)) {
    if (!file.type.startsWith('image/'))
      continue
    if (tempFiles.value.length >= 5) {
      showMsg('最多 5 张图片')
      break
    }
    tempFiles.value.push(file)
    const reader = new FileReader()
    reader.onload = (e) => {
      if (e.target?.result)
        previewUrls.value.push(e.target.result as string)
    }
    reader.readAsDataURL(file)
  }
  if (fileInput.value)
    fileInput.value.value = ''
}

function removeImage(index: number) {
  tempFiles.value.splice(index, 1)
  previewUrls.value.splice(index, 1)
}

async function submit() {
  const title = name.value.trim()
  const desc = description.value.trim()
  const p = Number(price.value)
  if (!title) {
    showMsg('请填写商品名称')
    return
  }
  if (!Number.isFinite(p) || p <= 0) {
    showMsg('请填写有效价格')
    return
  }
  if (!desc) {
    showMsg('请填写商品描述')
    return
  }
  submitting.value = true
  try {
    const imageUrls: string[] = []
    for (let i = 0; i < tempFiles.value.length; ++i) {
      uploadingImageCount.value = i + 1
      const data = await uploadPhoto(tempFiles.value[i])
      imageUrls.push(data.fileURL)
    }
    const id = await createShopProduct(
      userInfo.userID,
      { name: title, price: p, description: desc, images: imageUrls },
      syncFeedPost.value,
    )
    if (!id) {
      showMsg('发布失败', 'error')
      return
    }
    showMsg(syncFeedPost.value ? '已发布，并已同步发帖到主页' : '商品发布成功', 'success')
    router.push(shopProductPath(id))
  }
  catch (e) {
    console.error(e)
    showMsg('发布失败', 'error')
  }
  finally {
    submitting.value = false
    uploadingImageCount.value = 0
  }
}

function shopProductPath(id: number) {
  return `/shop/productdetail/${id}`
}
</script>

<template>
  <div class="shop-zone shop-sale">
    <header class="shop-sale__head">
      <button type="button" class="shop-sale__back" aria-label="返回" @click="router.back()">
        <Icon icon="tabler:arrow-left" width="18" height="18" />
      </button>
      <h1>发布商品</h1>
    </header>

    <section class="shop-sale__card">
      <label class="shop-sale__field">
        <span>名称（最多 30 字）</span>
        <input v-model="name" type="text" maxlength="30" placeholder="如：高等数学教材第七版">
      </label>
      <label class="shop-sale__field">
        <span>价格（元）</span>
        <input v-model.number="price" type="number" min="1" placeholder="整数价格">
      </label>

      <div class="shop-sale__field">
        <span>图片（最多 5 张）</span>
        <div class="shop-sale__images">
          <div v-for="(url, i) in previewUrls" :key="i" class="shop-sale__img-wrap">
            <img :src="url" alt="预览">
            <button type="button" class="shop-sale__img-del" aria-label="删除图片" @click="removeImage(i)">
              ×
            </button>
          </div>
          <button
            v-if="previewUrls.length < 5"
            type="button"
            class="shop-sale__img-add"
            @click="triggerFileInput"
          >
            <Icon icon="tabler:plus" width="20" height="20" />
          </button>
          <input
            ref="fileInput"
            type="file"
            accept="image/*"
            multiple
            hidden
            @change="handleFiles"
          >
        </div>
      </div>

      <label class="shop-sale__field">
        <span>描述</span>
        <textarea v-model="description" rows="5" maxlength="2000" placeholder="成色、交易方式、联系方式等" />
      </label>

      <div class="shop-sale__sync">
        <button
          type="button"
          class="shop-sale__sync-btn"
          :class="{ 'shop-sale__sync-btn--on': syncFeedPost }"
          :aria-pressed="syncFeedPost"
          @click="syncFeedPost = !syncFeedPost"
        >
          <Icon :icon="syncFeedPost ? 'tabler:check' : 'tabler:square'" width="16" height="16" />
          同步发帖到主页
        </button>
        <p class="shop-sale__sync-hint">
          开启后将以「新上架-名称」为题在主页发帖，正文含商品链接；关闭则仅上架商品。
        </p>
      </div>
    </section>

    <button type="button" class="shop-sale__submit" :disabled="submitting" @click="submit">
      <LoadingSpinner v-if="submitting" :size="14" style="margin-right: 6px;" />
      {{ submitting ? (tempFiles.length ? `传图 ${uploadingImageCount}/${tempFiles.length}，发布中…` : '发布中…') : '发布商品' }}
    </button>
  </div>
</template>

<style scoped lang="scss">
/* 发布商品：720px 内容列 + 通用内容卡表单 */
.shop-sale {
  max-width: 720px;
  margin: 0 auto;
  padding: 4px 0 12px;
  color: var(--color-text);
}

/* 页头：返回圆钮 + 标题 */
.shop-sale__head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;

  h1 {
    margin: 0;
    font-size: 20px;
    font-weight: 800;
    color: var(--color-text);
  }
}

.shop-sale__back {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover:not(:disabled) {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

/* 通用内容卡：白底 + 1px 边框 + 大圆角 */
.shop-sale__card {
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-card);
}

/* 表单字段：标签 + 灰底胶囊输入（聚焦主色描边） */
.shop-sale__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 14px;

  span {
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text);
  }

  input,
  textarea {
    padding: 10px 14px;
    border: none;
    border-radius: var(--radius-md);
    background: var(--color-tag-bg);
    color: var(--color-text);
    font-size: 14px;
    font-family: inherit;
    outline: none;
    transition:
      background 0.15s ease,
      box-shadow 0.15s ease;

    &::placeholder {
      color: var(--color-text-muted);
    }

    &:focus {
      background: var(--color-card);
      box-shadow: 0 0 0 1.5px var(--accent);
    }
  }

  textarea {
    resize: vertical;
    min-height: 110px;
    line-height: 1.6;
  }
}

/* 图片上传格 */
.shop-sale__images {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.shop-sale__img-wrap {
  position: relative;
  width: 72px;
  height: 72px;
  border-radius: var(--radius-md);
  overflow: hidden;
  background: var(--color-skeleton);

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
}

.shop-sale__img-del {
  position: absolute;
  top: 3px;
  right: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: var(--radius-full);
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: 13px;
  line-height: 1;
  padding: 0;
}

.shop-sale__img-add {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-skeleton);
  color: var(--color-text-muted);
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover:not(:disabled) {
    background: var(--color-hover);
    color: var(--color-text-secondary);
  }
}

/* 同步发帖开关：胶囊，开启主色浅底 */
.shop-sale__sync {
  margin-top: 4px;
}

.shop-sale__sync-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  font-size: 13px;
  font-weight: 600;
  font-family: inherit;
  color: var(--color-text-secondary);
  transition:
    color 0.15s ease,
    background 0.15s ease;

  &:hover:not(:disabled) {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &--on,
  &--on:hover:not(:disabled) {
    background: var(--accent-soft);
    color: var(--accent);
  }
}

.shop-sale__sync-hint {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--color-text-muted);
}

/* 提交：发布类红色胶囊大按钮 */
.shop-sale__submit {
  width: 100%;
  margin-top: 14px;
  padding: 12px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-to-post-bg);
  color: var(--color-to-post);
  font-size: 15px;
  font-weight: 700;
  transition: opacity 0.15s ease;

  &:hover:not(:disabled) {
    background: var(--color-to-post-bg);
    color: var(--color-to-post);
    opacity: 0.9;
  }
}
</style>

<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  SHOP_CAROUSEL_COVER_SUBTITLE,
  SHOP_CAROUSEL_COVER_TITLE,
  SHOP_CAROUSEL_COVER_URL,
} from '@/constants/shopCarousel'

const props = withDefaults(
  defineProps<{
    urls?: string[]
    intervalMs?: number
  }>(),
  { urls: () => [], intervalMs: 4500 },
)

const index = ref(0)
let timer: ReturnType<typeof setInterval> | null = null

const slides = ref<{ image: string, title: string, subtitle: string }[]>([])

function buildSlides() {
  const list: { image: string, title: string, subtitle: string }[] = [
    {
      image: SHOP_CAROUSEL_COVER_URL,
      title: SHOP_CAROUSEL_COVER_TITLE,
      subtitle: SHOP_CAROUSEL_COVER_SUBTITLE,
    },
  ]
  for (const url of props.urls) {
    if (url && url !== SHOP_CAROUSEL_COVER_URL)
      list.push({ image: url, title: '在售好物', subtitle: '点击进入详情' })
  }
  slides.value = list.slice(0, 6)
  if (index.value >= slides.value.length)
    index.value = 0
}

function startAutoplay() {
  stopAutoplay()
  if (slides.value.length <= 1)
    return
  timer = setInterval(() => {
    index.value = (index.value + 1) % slides.value.length
  }, props.intervalMs)
}

function stopAutoplay() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

watch(() => props.urls, buildSlides, { immediate: true, deep: true })
watch(slides, startAutoplay)

/* 图片加载兜底（纯视觉，不影响轮播数据与自动播放）：
   未加载完成或加载失败时，以品牌渐变占位替代灰块 */
const imgLoaded = ref<boolean[]>([])
const imgFailed = ref<boolean[]>([])

function markLoaded(i: number) {
  imgLoaded.value[i] = true
}

function markFailed(i: number) {
  imgFailed.value[i] = true
}

/* 轮播数据变化时重置加载状态 */
watch(slides, () => {
  imgLoaded.value = []
  imgFailed.value = []
})

onMounted(startAutoplay)
onBeforeUnmount(stopAutoplay)
</script>

<template>
  <section v-if="slides.length" class="shop-hero" aria-label="商城轮播">
    <div class="shop-hero__track">
      <div
        v-for="(slide, i) in slides"
        :key="slide.image + i"
        class="shop-hero__slide"
        :class="{ 'shop-hero__slide--active': i === index }"
      >
        <!-- 品牌渐变占位：图片未加载/加载失败时兜底，避免灰块裂图 -->
        <div v-if="imgFailed[i] || !imgLoaded[i]" class="shop-hero__brand">
          <div class="shop-hero__brand-text">
            <h3 class="shop-hero__brand-title">
              {{ slide.title }}
            </h3>
            <p v-if="slide.subtitle" class="shop-hero__brand-sub">
              {{ slide.subtitle }}
            </p>
          </div>
          <Icon class="shop-hero__brand-mark" icon="tabler:shopping-bag" aria-hidden="true" />
        </div>
        <img
          v-if="!imgFailed[i]"
          class="shop-hero__img"
          :class="{ 'shop-hero__img--ready': imgLoaded[i] }"
          :src="slide.image"
          :alt="slide.title"
          loading="lazy"
          @load="markLoaded(i)"
          @error="markFailed(i)"
        >
        <!-- 图上说明条：仅在图片成功加载后显示，避免与占位文案重复 -->
        <div v-if="imgLoaded[i]" class="shop-hero__caption">
          <h3>{{ slide.title }}</h3>
          <p v-if="slide.subtitle">
            {{ slide.subtitle }}
          </p>
        </div>
      </div>
    </div>
    <div v-if="slides.length > 1" class="shop-hero__dots">
      <button
        v-for="(_, i) in slides"
        :key="i"
        type="button"
        class="shop-hero__dot"
        :class="{ 'shop-hero__dot--active': i === index }"
        :aria-label="`第 ${i + 1} 张`"
        @click="index = i"
      />
    </div>
  </section>
</template>

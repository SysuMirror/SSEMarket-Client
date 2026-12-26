<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useXiaoxiLetterActivity } from '@/store/xiaoxiLetterActivity'
import { useUserStore } from '@/store/userStore'

/**
 * 「小汐有话说 · 2027 新年信箱」入场介绍弹窗。
 * - 活动进行中、已登录、非配置好的收信账号（导员/苏院等）才展示；
 * - 每个设备只展示一次：点按钮、关闭或按 Esc 后写入 localStorage，不再出现；
 * - 若年度报告等 dialog 正在展示，会等它关闭后再出现。
 */
const SEEN_KEY = 'xiaoxi-entrance-seen-v1'
const { isLogin } = useUserStore()
const { active, config } = useXiaoxiLetterActivity()
const route = useRoute()

const dialog = ref<HTMLDialogElement | null>(null)
const seen = ref(readSeen())
let retryTimer: ReturnType<typeof setTimeout> | undefined

const base = import.meta.env.BASE_URL
const cover = `${base}letters/xiaoxi-letter-cover.png`

function readSeen() {
  try {
    return localStorage.getItem(SEEN_KEY) === '1'
  }
  catch {
    return true
  }
}

function markSeen() {
  seen.value = true
  try {
    localStorage.setItem(SEEN_KEY, '1')
  }
  catch { /* Storage may be disabled. */ }
}

function clearRetry() {
  if (retryTimer) {
    clearTimeout(retryTimer)
    retryTimer = undefined
  }
}

function eligible() {
  if (!active.value || !isLogin.value || !config.value || config.value.canReview)
    return false
  if (seen.value || route.path.startsWith('/auth'))
    return false
  return true
}

function tryShow() {
  clearRetry()
  if (route.path === '/xiaoxi-letter') {
    if (!seen.value)
      markSeen()
    if (dialog.value?.open)
      dialog.value.close()
    return
  }
  if (!eligible() || !dialog.value)
    return
  if (dialog.value.open)
    return
  if (document.querySelector('dialog[open]')) {
    retryTimer = setTimeout(tryShow, 700)
    return
  }
  try {
    dialog.value.showModal()
  }
  catch { /* Already open or unsupported. */ }
}

function close() {
  if (dialog.value?.open)
    dialog.value.close()
  else
    markSeen()
}

function onEnterActivity() {
  markSeen()
  if (dialog.value?.open)
    dialog.value.close()
}

function onBackdropClick(event: MouseEvent) {
  if (event.target === dialog.value)
    close()
}

onMounted(() => {
  tryShow()
})

watch(() => [active.value, isLogin.value, config.value?.canReview, route.path, seen.value, dialog.value], () => {
  tryShow()
}, { flush: 'post' })

onBeforeUnmount(clearRetry)
</script>

<template>
  <dialog
    ref="dialog"
    class="xiaoxi-invite"
    aria-label="小汐有话说 · 2027 新年信箱"
    @close="markSeen"
    @click="onBackdropClick"
  >
    <div class="xiaoxi-invite__cover">
      <img :src="cover" alt="小汐有话说 · 2027 新年信箱">
    </div>
    <small>SSE MARKET　/　2027 新年信箱</small>
    <h2>小汐有话说</h2>
    <p class="xiaoxi-invite__lead">
      有些话不想在群里公开问，也不好意思当面说？
      把想说的话交给小汐，她会替你转达给导员、苏院或其他老师。
    </p>
    <ul class="xiaoxi-invite__tips">
      <li>可以署名，也可以匿名发信</li>
      <li>审核通过后送达，还能领取限定「小汐信使」徽章</li>
      <li>愿意的话，你的信也可以登上公开信箱墙</li>
    </ul>
    <RouterLink to="/xiaoxi-letter" class="xiaoxi-invite__cta" @click="onEnterActivity">
      去写一封信
    </RouterLink>
    <button type="button" class="xiaoxi-invite__close" @click="close">
      关闭
    </button>
  </dialog>
</template>

<style scoped>
.xiaoxi-invite {
  width: min(360px, 90vw);
  max-height: 90dvh;
  margin: auto;
  padding: 0 0 16px;
  overflow-y: auto;
  border: 1px solid var(--color-border-strong, rgba(71, 85, 105, 0.18));
  border-radius: 26px;
  background: var(--color-card, #fff);
  color: var(--color-text, #1e293b);
  text-align: center;
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.28);
}

.xiaoxi-invite::backdrop {
  background: rgba(15, 23, 42, 0.58);
  backdrop-filter: blur(5px);
}

.xiaoxi-invite__cover {
  display: grid;
  place-items: center;
  padding: 18px 24px 6px;
}

.xiaoxi-invite__cover img {
  display: block;
  width: min(220px, 58vw);
  height: auto;
  object-fit: contain;
}

.xiaoxi-invite small {
  display: block;
  margin-top: 6px;
  color: var(--color-text-muted, #64748b);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.16em;
}

.xiaoxi-invite h2 {
  margin: 8px 0 8px;
  font-size: clamp(24px, 7vw, 28px);
  font-weight: 800;
  letter-spacing: 0.04em;
}

.xiaoxi-invite__lead {
  margin: 0 26px;
  color: var(--color-text-secondary, #475569);
  font-size: 14px;
  line-height: 1.7;
}

.xiaoxi-invite__tips {
  margin: 14px 28px 0;
  padding: 12px 14px;
  list-style: none;
  border-radius: 14px;
  background: var(--accent-soft, rgba(44, 61, 86, 0.07));
  color: var(--color-text-secondary, #475569);
  font-size: 12.5px;
  line-height: 1.75;
  text-align: left;
}

.xiaoxi-invite__tips li {
  position: relative;
  padding-left: 14px;
}

.xiaoxi-invite__tips li + li {
  margin-top: 4px;
}

.xiaoxi-invite__tips li::before {
  content: '';
  position: absolute;
  top: 0.65em;
  left: 0;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent, #2c3d56);
}

.xiaoxi-invite__cta {
  display: block;
  margin: 18px 26px 6px;
  padding: 13px 16px;
  border-radius: 999px;
  background: var(--accent, #2c3d56);
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  text-decoration: none;
  box-shadow: 0 8px 20px rgba(44, 61, 86, 0.22);
}

.xiaoxi-invite__close {
  padding: 9px 18px;
  border: none;
  background: transparent;
  color: var(--color-text-muted, #64748b);
  font-size: 13px;
  cursor: pointer;
}

.xiaoxi-invite__close:hover {
  color: var(--color-text-secondary, #475569);
}
</style>

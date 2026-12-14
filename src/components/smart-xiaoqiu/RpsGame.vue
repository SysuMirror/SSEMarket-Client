<script setup lang="ts">
import type { RpsMove, RpsPlayResult, RpsStats } from '@/api/opsagent/game'
import { Icon } from '@iconify/vue'
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { fetchRpsStats, playRps, RPS_MOVE_CN } from '@/api/opsagent/game'
import { fetchBanStatus } from '@/api/opsagent/ban'
import { showMsg } from '@/components/MessageBox'

const emit = defineEmits<{
  (e: 'close'): void
}>()

const MOVES: RpsMove[] = ['rock', 'scissors', 'paper']

/** 手势 → 图标（对局演出用大图标呈现） */
const MOVE_ICON: Record<RpsMove, string> = {
  rock: 'tabler:hand-grab',
  scissors: 'tabler:scissors',
  paper: 'tabler:hand-stop',
}

const phase = ref<'pick' | 'playing' | 'result'>('pick')
const result = ref<RpsPlayResult | null>(null)
const stats = ref<RpsStats | null>(null)
const countdown = ref(0)
const revealed = ref<RpsMove | null>(null)
let countdownTimer: ReturnType<typeof setInterval> | null = null

const panel = useTemplateRef('panel')

function trapFocus(e: KeyboardEvent) {
  if (e.key !== 'Tab' || !panel.value)
    return
  const focusables = panel.value.querySelectorAll<HTMLElement>(
    'button:not(:disabled), [tabindex]:not([tabindex="-1"])')
  if (focusables.length === 0)
    return
  const first = focusables[0]
  const last = focusables[focusables.length - 1]
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last.focus()
  }
  else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('close')
  }
  else {
    trapFocus(e)
  }
}

onMounted(async () => {
  document.addEventListener('keydown', onKeydown)
  document.body.style.overflow = 'hidden'
  panel.value?.querySelector<HTMLButtonElement>('.move-btn')?.focus()
  try {
    const bs = await fetchBanStatus()
    if (bs?.banned)
      syncCountdown(bs.remaining)
  }
  catch {
    /* 状态拉取失败不影响开局 */
  }
  stats.value = await fetchRpsStats()
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
  if (countdownTimer)
    clearInterval(countdownTimer)
})

/** 同步剩余刑期倒计时；>0 时保持走秒，归零自停。开局邀请与结果页共用。 */
function syncCountdown(seconds: number) {
  countdown.value = Math.max(0, seconds)
  if (countdown.value > 0 && !countdownTimer) {
    countdownTimer = setInterval(() => {
      countdown.value -= 1
      if (countdown.value <= 0 && countdownTimer) {
        clearInterval(countdownTimer)
        countdownTimer = null
      }
    }, 1000)
  }
}

async function play(move: RpsMove) {
  if (phase.value === 'playing')
    return
  phase.value = 'playing'
  result.value = null
  revealed.value = null
  // 揭示前给一小段悬念；服务端结果早已定，纯属演出
  const revealDelay = new Promise(r => setTimeout(r, 900 + Math.random() * 500))
  try {
    const [res] = await Promise.all([playRps(move), revealDelay])
    result.value = res
    revealed.value = res.ai_move
    phase.value = 'result'
    syncCountdown(res.remaining_after)
    if (res.sentence || res.ban?.banned) {
      // 刑期有变化（封禁/加刑/减刑），让悬浮窗立即同步
      window.dispatchEvent(new CustomEvent('xq:ban-refresh'))
    }
    stats.value = await fetchRpsStats()
  }
  catch (e) {
    phase.value = 'pick'
    console.error(e)
    showMsg(e instanceof Error && e.message ? e.message : '猜拳失败，请稍后重试。')
  }
}

function backToPick() {
  phase.value = 'pick'
  result.value = null
  revealed.value = null
}

function fmtCountdown() {
  const m = Math.floor(countdown.value / 60)
  const s = countdown.value % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
</script>

<template>
  <Teleport to="body">
    <div class="rps-mask xq-teleport" @click="emit('close')">
      <div
        ref="panel"
        class="rps-panel"
        role="dialog"
        aria-modal="true"
        aria-label="剪刀石头布"
        @click.stop
      >
        <header class="rps-head">
          <div>
            <h3>剪刀石头布</h3>
            <p>赢了没奖励 · 输了封号 5 分钟</p>
          </div>
          <button type="button" class="close-btn" aria-label="关闭" @click="emit('close')">
            <Icon icon="tabler:x" width="18" height="18" aria-hidden="true" />
          </button>
        </header>

        <!-- 出拳 -->
        <div v-if="phase === 'pick'" class="rps-body">
          <div class="rps-arena" aria-hidden="true">
            <div class="arena-side">
              <span class="arena-hand"><Icon icon="tabler:hand-grab" width="46" height="46" /></span>
              <span class="arena-label">我</span>
            </div>
            <span class="arena-vs">VS</span>
            <div class="arena-side">
              <span class="arena-hand arena-hand--ai"><Icon icon="tabler:hand-grab" width="46" height="46" /></span>
              <span class="arena-label">小秋</span>
            </div>
          </div>
          <p class="rps-rule">
            规则简单：赢了什么都没有，输了封号 5 分钟、登录状态立即作废。
            小秋的拳由服务端密码学随机决定——公平，且不讲情面。
          </p>
          <div v-if="countdown > 0" class="rps-sentence-invite" role="status">
            <p class="invite-head">
              服刑中，剩 <strong>{{ fmtCountdown() }}</strong>。要不，赌一把？
            </p>
            <p class="invite-rule">
              减刑局：赢了刑期 -5 分钟（剩余不足直接释放），平局不变，输了 +5 分钟。
            </p>
          </div>
          <div class="move-row">
            <button
              v-for="m in MOVES"
              :key="m"
              type="button"
              class="move-btn"
              :aria-label="`出${RPS_MOVE_CN[m]}`"
              @click="play(m)"
            >
              <span class="move-icon" aria-hidden="true">
                <Icon :icon="MOVE_ICON[m]" width="34" height="34" />
              </span>
              <span class="move-label">{{ RPS_MOVE_CN[m] }}</span>
            </button>
          </div>
          <p v-if="stats" class="rps-stats">
            我的战绩 胜 {{ stats.me.wins }} / 负 {{ stats.me.losses }} / 平 {{ stats.me.draws }}
            · 被封 {{ stats.me.bans }} 次
            <span class="rps-global">全站 {{ stats.global.games }} 局，已有 {{ stats.global.bans }} 人被封</span>
          </p>
        </div>

        <!-- 晃拳悬念：双方拳头对峙摇摆，服务端结果返回后亮牌 -->
        <div v-else-if="phase === 'playing'" class="rps-body rps-center" aria-live="polite">
          <div class="rps-arena">
            <div class="arena-side">
              <span class="arena-hand arena-shake"><Icon icon="tabler:hand-grab" width="52" height="52" /></span>
              <span class="arena-label">我</span>
            </div>
            <span class="arena-vs">VS</span>
            <div class="arena-side">
              <span class="arena-hand arena-hand--ai arena-shake"><Icon icon="tabler:hand-grab" width="52" height="52" /></span>
              <span class="arena-label">小秋</span>
            </div>
          </div>
          <p class="rps-thinking">
            石头… 剪刀… 布<span class="dots"><i>.</i><i>.</i><i>.</i></span>
          </p>
        </div>

        <!-- 结果：亮牌对阵 + 胜负着色 -->
        <div v-else-if="result" class="rps-body rps-center">
          <div class="rps-arena">
            <div class="arena-side" :class="{ 'arena-side--win': result.result === 'win', 'arena-side--lose': result.result === 'lose' }">
              <span class="arena-hand reveal"><Icon :icon="MOVE_ICON[result.user_move]" width="52" height="52" /></span>
              <span class="arena-label">我 · {{ RPS_MOVE_CN[result.user_move] }}</span>
            </div>
            <span class="arena-vs">VS</span>
            <div class="arena-side" :class="{ 'arena-side--win': result.result === 'lose', 'arena-side--lose': result.result === 'win' }">
              <span class="arena-hand arena-hand--ai reveal"><Icon :icon="MOVE_ICON[result.ai_move]" width="52" height="52" /></span>
              <span class="arena-label">小秋 · {{ RPS_MOVE_CN[result.ai_move] }}</span>
            </div>
          </div>

          <!-- 减刑局结算 -->
          <template v-if="result.sentence?.mode === 'commute'">
            <p class="rps-verdict win" aria-live="polite">
              减刑成功。{{ countdown > 0 ? `剩 ${fmtCountdown()}` : '当场释放！' }}
            </p>
            <p class="rps-sub">
              刑期 -5 分钟。{{ countdown > 0 ? '还想再减？再来一局。' : '' }}
            </p>
          </template>
          <template v-else-if="result.sentence?.mode === 'extend'">
            <p class="rps-verdict lose" aria-live="polite">
              加刑 5 分钟。剩 {{ fmtCountdown() }}
            </p>
            <p class="rps-sub">
              减刑局输了，刑期累计。不服？再来一局，赢回来。
            </p>
          </template>
          <template v-else-if="result.sentence?.mode === 'none'">
            <p class="rps-verdict draw" aria-live="polite">
              平局。刑期不变，剩 {{ fmtCountdown() }}
            </p>
            <p class="rps-sub">
              什么都没发生，刑期原地踏步。
            </p>
          </template>
          <!-- 普通局 -->
          <template v-else-if="result.result === 'win'">
            <p class="rps-verdict win" aria-live="polite">
              你赢了。
            </p>
            <p class="rps-sub">
              奖励：没有。说好的。
            </p>
          </template>
          <template v-else-if="result.result === 'draw'">
            <p class="rps-verdict draw" aria-live="polite">
              平局。
            </p>
            <p class="rps-sub">
              账号保住了，什么也没发生。
            </p>
          </template>
          <template v-else-if="result.ban?.banned">
            <p class="rps-verdict lose" aria-live="polite">
              你输了。封号 {{ fmtCountdown() }}
            </p>
            <p class="rps-sub">
              当前会话保留，但封禁期间无法重新登录，5 分钟后自动解封。
            </p>
            <p v-if="countdown <= 0" class="rps-sub free">
              刑满释放。要再来一局吗？
            </p>
          </template>
          <template v-else>
            <p class="rps-verdict lose" aria-live="polite">
              你输了。
            </p>
            <p class="rps-sub">
              {{ result.note || '本次免于封号。' }}
            </p>
          </template>

          <div class="rps-after">
            <button type="button" class="rps-btn primary" @click="backToPick">
              再来一局
            </button>
            <button type="button" class="rps-btn" @click="emit('close')">
              溜了
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.rps-mask {
  position: fixed;
  inset: 0;
  z-index: 2600;   /* 高于站点 MobileHeader(2100)/BottomNavbar(2000)，与其他小秋覆盖层一致 */
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(2px);
}

/* 游戏面板：轻卡片 + 浮层阴影 + 大圆角。
   Teleport 到 body 后脱离小秋域作用域，域色需在面板上重新声明 */
.rps-panel {
  --accent: #2fbf9f;
  --accent-hover: #26a888;
  --accent-soft: rgba(47, 191, 159, 0.12);
  display: flex;
  flex-direction: column;
  width: min(420px, 94vw);
  max-height: min(560px, 90vh);
  overflow: hidden;
  border-radius: var(--radius-xl);
  border: 1px solid var(--color-border);
  background: var(--color-card);
  color: var(--color-text);
  box-shadow: var(--shadow-float);
  animation: pop-in 0.2s ease;
}

.rps-panel button {
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}

.rps-panel button svg {
  flex: none;
}

.rps-panel :focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: var(--radius-md);
}

.close-btn svg {
  width: 18px !important;
  height: 18px !important;
}

@keyframes pop-in {
  from {
    transform: scale(0.96) translateY(6px);
    opacity: 0.6;
  }
  to {
    transform: scale(1) translateY(0);
    opacity: 1;
  }
}

.rps-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 18px 18px 14px;
  border-bottom: 1px solid var(--color-border);
}

.rps-head h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--color-text);
}

.rps-head p {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--color-text-muted);
}

.close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.close-btn:hover {
  background: var(--color-hover);
  color: var(--color-text);
}

.rps-body {
  padding: 16px 18px 18px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.rps-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  text-align: center;
}

.rps-rule {
  margin: 0 0 14px;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--color-text-secondary);
}

/* 服刑邀请：警示红浅底 */
.rps-sentence-invite {
  margin: 0 0 14px;
  padding: 10px 14px;
  border: 1px solid color-mix(in srgb, var(--color-error) 30%, transparent);
  border-radius: var(--radius-lg);
  background: var(--color-error-soft);
}

.invite-head {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text);
}

.invite-head strong {
  color: var(--color-error);
  font-variant-numeric: tabular-nums;
}

.invite-rule {
  margin: 4px 0 0;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--color-text-muted);
}

.move-row {
  display: flex;
  gap: 10px;
}

.move-btn {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 18px 8px 14px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    color 0.15s ease,
    border-color 0.15s ease,
    background 0.15s ease,
    transform 0.12s ease;
}

.move-btn:hover:not(:disabled) {
  color: var(--accent);
  border-color: color-mix(in srgb, var(--accent) 30%, transparent);
  background: var(--accent-soft);
  transform: translateY(-2px);
}

.move-btn svg {
  width: 34px !important;
  height: 34px !important;
}

.move-icon {
  display: inline-flex;
}

.rps-stats {
  margin: 16px 0 0;
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}

.rps-global {
  display: block;
}

.rps-thinking {
  margin: 22px 0;
  font-size: 15px;
  color: var(--color-text-secondary);
}

/* 对阵区：我 vs 小秋 面对面手势 */
.rps-arena {
  display: flex;
  align-items: stretch;
  justify-content: center;
  gap: 18px;
  margin: 6px 0 14px;
}

.arena-side {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-width: 96px;
  padding: 12px 10px;
  border-radius: var(--radius-lg);
  transition: background 0.2s ease;
}

/* 胜方高亮：域色浅底；败方淡红 */
.arena-side--win {
  background: var(--accent-soft);
}

.arena-side--lose {
  background: var(--color-error-soft);
}

.arena-hand {
  display: inline-flex;
  color: var(--color-text-secondary);
}

.arena-hand--ai {
  transform: scaleX(-1); /* 小秋的手面对面朝我 */
}

.arena-label {
  font-size: 11.5px;
  color: var(--color-text-muted);
}

.arena-side--win .arena-label,
.arena-side--win .arena-hand {
  color: var(--accent);
}

.arena-side--lose .arena-label,
.arena-side--lose .arena-hand {
  color: var(--color-error);
}

.arena-vs {
  align-self: center;
  font-size: 13px;
  font-weight: 800;
  color: var(--color-text-muted);
  letter-spacing: 0.05em;
}

/* 晃拳悬念：两只拳头按「石头剪刀布」节奏摇摆 */
.arena-shake {
  animation: fist-shake 0.5s ease-in-out infinite;
}

@keyframes fist-shake {
  0%,
  100% {
    transform: translateY(0) rotate(0deg);
  }

  25% {
    transform: translateY(-10px) rotate(-8deg);
  }

  75% {
    transform: translateY(4px) rotate(6deg);
  }
}

.arena-hand--ai.arena-shake {
  animation-name: fist-shake-flip;
}

@keyframes fist-shake-flip {
  0%,
  100% {
    transform: scaleX(-1) translateY(0) rotate(0deg);
  }

  25% {
    transform: scaleX(-1) translateY(-10px) rotate(8deg);
  }

  75% {
    transform: scaleX(-1) translateY(4px) rotate(-6deg);
  }
}

/* 亮牌入场 */
.arena-hand.reveal {
  animation: reveal-pop 0.28s cubic-bezier(0.2, 0.9, 0.3, 1.2);
}

@keyframes reveal-pop {
  from {
    transform: scale(0.4);
    opacity: 0;
  }
  to {
    transform: scale(1);
    opacity: 1;
  }
}

/* 减 mirror 翻转的亮牌入场（小秋侧） */
.arena-hand--ai.reveal {
  animation-name: reveal-pop-flip;
}

@keyframes reveal-pop-flip {
  from {
    transform: scaleX(-1) scale(0.4);
    opacity: 0;
  }
  to {
    transform: scaleX(-1) scale(1);
    opacity: 1;
  }
}

.dots i {
  display: inline-block;
  animation: dot-blink 1.2s infinite;
  font-style: normal;
}

.dots i:nth-child(2) {
  animation-delay: 0.2s;
}

.dots i:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes dot-blink {
  0%,
  60%,
  100% {
    opacity: 0.2;
  }

  30% {
    opacity: 1;
  }
}

.rps-reveal {
  margin: 4px 0 10px;
  font-size: 13px;
  color: var(--color-text-muted);
}

.rps-reveal strong {
  color: var(--color-text);
}

.rps-verdict {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 0.01em;
}

.rps-verdict.win {
  color: var(--accent);
}

.rps-verdict.draw {
  color: var(--color-text);
}

.rps-verdict.lose {
  color: var(--color-error);
  font-variant-numeric: tabular-nums;
}

.rps-sub {
  margin: 4px 0 0;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--color-text-secondary);
  max-width: 320px;
  overflow-wrap: anywhere;
}

.rps-sub.free {
  color: var(--accent);
  font-weight: 600;
}

.rps-after {
  display: flex;
  gap: 10px;
  margin-top: 18px;
}

.rps-btn {
  padding: 9px 18px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition:
    color 0.15s ease,
    border-color 0.15s ease,
    background 0.15s ease;
}

.rps-btn:hover:not(:disabled) {
  color: var(--accent);
  border-color: color-mix(in srgb, var(--accent) 30%, transparent);
}

.rps-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

/* 主按钮：主色底白字 */
.rps-btn.primary {
  background: var(--color-primary);
  border-color: var(--accent);
  color: var(--color-button);
}

.rps-btn.primary:hover:not(:disabled) {
  background: var(--accent-hover);
  color: var(--color-button);
}

@media (prefers-reduced-motion: reduce) {
  .rps-panel {
    animation: none;
  }

  .rps-panel *,
  .rps-panel *::before,
  .rps-panel *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
</style>

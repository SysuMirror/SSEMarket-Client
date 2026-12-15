<script setup lang="ts">
/**
 * 极简首页桌面端两侧的简笔画装饰：集市摊位、菜篮、咖啡、书本、集市印章、聊天气泡、纸飞机、盆栽。
 * 纯装饰（aria-hidden、不接收点击），宽屏且有足够留白时才显示。
 */
</script>

<template>
  <div class="nova-side-decor" aria-hidden="true">
    <div class="nova-side-decor__col nova-side-decor__col--left">
      <div class="nova-side-decor__stack">
        <svg class="nova-side-decor__spark nova-side-decor__spark--a" :style="{ '--delay': '-0.4s' }" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <path d="M12 3 C 12 8, 12 9, 12 11 M12 13 C 12 16, 12 18, 12 21 M3 12 C 7 12, 9 12, 11 12 M13 12 C 16 12, 18 12, 21 12 M6 6 L 8.5 8.5 M15.5 15.5 L 18 18 M18 6 L 15.5 8.5 M8.5 15.5 L 6 18" />
        </svg>
        <!-- 集市摊位 -->
        <div class="decor-float" :style="{ '--dur': '7.5s', '--delay': '-1.2s' }">
          <svg class="nova-side-decor__art" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M8 12 C 30 4, 80 4, 112 12" stroke-dasharray="1 6" />
            <path class="accent" d="M30 8 L 34 18 L 40 10" />
            <path class="accent" d="M78 7 L 82 17 L 88 9" />
            <text x="60" y="43" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor" stroke="none">集市</text>
            <path class="accent" d="M46 50 C 55 53, 66 53, 75 50" />
            <path d="M22 68 C 22 60, 28 54, 38 54 L 86 54 C 96 54, 101 60, 101 68" />
            <path d="M22 68 C 26 76, 36 76, 39 68 C 42 76, 52 76, 55 68 C 58 76, 68 76, 71 68 C 74 76, 84 76, 87 68 C 90 76, 98 76, 101 68" />
            <path class="accent" d="M39 68 L 41 54 M55 68 L 57 54 M71 68 L 73 54 M87 68 L 89 54" />
            <path d="M28 78 C 28 86, 29 96, 28 106 M96 78 C 95 86, 96 96, 96 106 M20 106 C 44 104, 76 108, 104 105" />
            <path d="M28 90 C 46 88, 76 91, 96 89" />
            <circle class="accent" cx="44" cy="82" r="4.5" />
            <circle cx="56" cy="83" r="4.5" />
            <path class="accent" d="M68 86 C 69 79, 76 76, 84 77 C 84 84, 77 87, 68 86 Z" />
          </svg>
        </div>

        <!-- 菜篮 -->
        <div class="decor-sway" :style="{ '--delay': '-2.4s' }">
          <svg class="nova-side-decor__art" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M34 60 C 34 26, 86 26, 86 60" />
            <circle cx="48" cy="47" r="10" />
            <path class="accent" d="M48 37 C 50 31, 56 28, 62 30 C 59 35, 54 38, 48 37 Z" />
            <path d="M64 54 C 62 42, 68 30, 78 27 C 85 30, 84 40, 76 52" />
            <path class="accent" d="M83 54 C 87 42, 95 36, 102 36 C 100 44, 94 52, 83 54 Z" />
            <path d="M22 58 C 46 54, 76 54, 100 58 C 96 76, 90 92, 84 96 L 38 96 C 32 92, 26 76, 22 58 Z" />
            <path class="accent" d="M27 69 C 46 67, 76 67, 95 69 M32 82 C 48 80, 74 80, 90 82" stroke-dasharray="4 6" />
          </svg>
        </div>

        <!-- 咖啡与点心 -->
        <div class="decor-drift" :style="{ '--delay': '-3.1s' }">
          <svg class="nova-side-decor__art" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <ellipse cx="60" cy="102" rx="40" ry="6" />
            <path d="M30 58 C 30 80, 38 94, 60 94 C 82 94, 90 80, 90 58 Z" />
            <path d="M90 64 C 108 62, 110 82, 88 84" />
            <path d="M36 60 C 52 56, 70 56, 86 60" />
            <path class="accent" d="M46 48 C 42 40, 52 36, 48 26 M62 48 C 58 40, 68 36, 64 26 M78 48 C 74 40, 84 36, 80 26" />
            <path class="accent" d="M52 74 C 54 70, 58 70, 60 74 C 62 70, 66 70, 68 74 C 68 80, 60 86, 60 86 C 60 86, 52 80, 52 74 Z" />
            <circle cx="100" cy="40" r="9" />
            <circle cx="97" cy="37" r="1.2" fill="currentColor" stroke="none" />
            <circle cx="103" cy="40" r="1.2" fill="currentColor" stroke="none" />
            <circle cx="99" cy="43" r="1.2" fill="currentColor" stroke="none" />
          </svg>
        </div>

        <!-- 书本 -->
        <div class="decor-float" :style="{ '--dur': '8.5s', '--delay': '-4s' }">
          <svg class="nova-side-decor__art" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 84 C 40 80, 72 80, 96 84 L 96 96 C 72 92, 40 92, 20 96 Z" />
            <path class="accent" d="M28 70 C 48 66, 76 66, 92 70 L 92 82 C 76 78, 48 78, 28 82 Z" />
            <path d="M60 24 C 48 18, 36 20, 26 24 L 26 62 C 36 58, 48 58, 60 64 C 72 58, 84 58, 94 62 L 94 24 C 84 20, 72 18, 60 24 Z" />
            <path d="M60 24 C 60 36, 60 50, 60 64" />
            <path class="accent" d="M36 34 C 42 33, 48 33, 53 35 M36 44 C 42 43, 48 43, 53 45 M67 35 C 72 33, 78 33, 84 34 M67 45 C 72 43, 78 43, 84 44" />
            <path class="accent" d="M66 64 L 66 78 L 72 73 L 78 78 L 78 62" />
          </svg>
        </div>
      </div>
    </div>

    <div class="nova-side-decor__col nova-side-decor__col--right">
      <div class="nova-side-decor__stack">
        <svg class="nova-side-decor__spark nova-side-decor__spark--b" :style="{ '--delay': '-1.8s' }" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <path d="M12 4 L 14 10 L 20 12 L 14 14 L 12 20 L 10 14 L 4 12 L 10 10 Z" />
        </svg>
        <!-- 集市印章 -->
        <div class="decor-sway" :style="{ '--delay': '-0.8s' }">
          <svg class="nova-side-decor__art nova-side-decor__art--stamp" viewBox="0 0 140 140" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle class="decor-spin" cx="70" cy="70" r="62" stroke-dasharray="2 8" />
            <circle cx="70" cy="70" r="50" />
            <path id="nova-decor-arc" d="M 31 78 A 39 39 0 0 1 109 78" fill="none" stroke="none" />
            <text font-size="8.5" font-weight="700" letter-spacing="1.8" fill="currentColor" stroke="none">
              <textPath href="#nova-decor-arc" startOffset="50%" text-anchor="middle">SSE MARKET</textPath>
            </text>
            <path d="M50 86 C 50 82, 53 79, 58 79 L 82 79 C 87 79, 90 82, 90 86" />
            <path d="M50 86 C 52 90, 57 90, 59 86 C 61 90, 66 90, 68 86 C 70 90, 75 90, 77 86 C 79 90, 84 90, 86 86 C 88 90, 90 90, 90 86" />
            <path d="M55 90 L 55 99 M85 90 L 85 99 M50 99 C 62 98, 78 100, 90 99" />
            <path class="accent" d="M56 95 C 60 93, 66 94, 70 95 C 74 94, 80 93, 84 95" />
            <path class="accent" d="M44 62 C 46 56, 52 52, 58 51 M96 62 C 94 56, 88 52, 82 51" stroke-dasharray="2 4" />
            <path class="accent" d="M70 47 L 71.6 51 L 76 51.4 L 72.6 54 L 73.6 58.4 L 70 56 L 66.4 58.4 L 67.4 54 L 64 51.4 L 68.4 51 Z" />
          </svg>
        </div>

        <!-- 聊天气泡 -->
        <div class="decor-float" :style="{ '--dur': '7s', '--delay': '-3.4s' }">
          <svg class="nova-side-decor__art" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 34 C 14 18, 32 10, 60 12 C 88 10, 106 18, 102 38 C 104 56, 84 64, 58 62 C 52 62, 46 61, 40 66 L 32 78 L 35 61 C 24 56, 18 46, 18 34 Z" />
            <circle cx="44" cy="36" r="3.5" fill="currentColor" stroke="none" />
            <circle class="accent" cx="60" cy="36" r="3.5" fill="currentColor" stroke="none" />
            <circle cx="76" cy="36" r="3.5" fill="currentColor" stroke="none" />
            <path class="accent" d="M78 78 C 80 70, 92 66, 104 70 C 116 72, 118 84, 110 92 C 106 96, 98 98, 92 96 L 84 104 L 86 94 C 80 90, 76 84, 78 78 Z" />
            <path class="accent" d="M92 82 C 93.5 79, 97 79, 98 82 C 99 79, 102.5 79, 104 82 C 104 87, 98 91, 98 91 C 98 91, 92 87, 92 82 Z" stroke-width="1.6" />
          </svg>
        </div>

        <!-- 纸飞机 -->
        <div class="decor-drift" :style="{ '--delay': '-1.5s' }">
          <svg class="nova-side-decor__art" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M16 66 L 102 22 L 74 100 L 55 70 Z" />
            <path d="M55 70 L 102 22" />
            <path class="accent" d="M52 72 C 42 84, 34 88, 22 90" stroke-dasharray="1 6" />
            <path class="accent" d="M26 32 L 27.6 36 L 32 36.4 L 28.6 39 L 29.6 43.4 L 26 41 L 22.4 43.4 L 23.4 39 L 20 36.4 L 24.4 36 Z" />
            <circle class="accent" cx="94" cy="84" r="2.5" />
          </svg>
        </div>

        <!-- 盆栽 -->
        <div class="decor-sway" :style="{ '--delay': '-5s' }">
          <svg class="nova-side-decor__art" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M34 68 L 86 68 L 78 104 C 70 108, 50 108, 42 104 Z" />
            <path d="M30 68 C 48 64, 72 64, 90 68" />
            <path d="M60 68 C 60 52, 58 42, 52 30" />
            <path d="M58 48 C 42 46, 32 36, 30 24 C 44 24, 56 34, 58 48 Z" />
            <path class="accent" d="M60 42 C 72 40, 84 30, 86 18 C 72 18, 62 28, 60 42 Z" />
            <path class="accent" d="M56 60 C 44 60, 34 54, 28 48 C 40 44, 52 50, 56 60 Z" />
            <path class="accent" d="M66 60 C 78 60, 88 54, 94 48 C 82 44, 70 50, 66 60 Z" />
            <path class="accent" d="M44 86 L 76 86 M48 94 L 72 94" stroke-dasharray="3 5" />
          </svg>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 固定在视口两侧、垂直居中，随屏幕宽高缩放；不随页面滚动 */
.nova-side-decor {
  --nova-sidebar-w: 248px;
  --decor-space: calc((min(100vw - var(--nova-sidebar-w), 1320px) - 888px) / 2);
  --decor-w: clamp(56px, calc(var(--decor-space) - 20px), 112px);
  --decor-art: min(var(--decor-w), 11vh, 104px);
  position: fixed;
  inset: 0;
  z-index: 0;
  display: none;
  color: color-mix(in srgb, var(--nova-ink) 34%, transparent);
  pointer-events: none;
  user-select: none;
}

.nova-shell--collapsed .nova-side-decor {
  --nova-sidebar-w: 76px;
}

.nova-side-decor__col {
  position: absolute;
  top: 50%;
  display: flex;
  width: var(--decor-w);
  justify-content: center;
  transform: translateY(-50%);
}

.nova-side-decor__col--left {
  left: calc(50% + var(--nova-sidebar-w) / 2 - 432px - var(--decor-w));
}

.nova-side-decor__col--right {
  left: calc(50% + var(--nova-sidebar-w) / 2 + 432px);
}

.nova-side-decor__stack {
  position: relative;
  display: flex;
  width: 100%;
  height: min(58vh, 540px);
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
}

.nova-side-decor__art {
  display: block;
  width: var(--decor-art);
  height: auto;
  overflow: visible;
}

.nova-side-decor__art--stamp {
  width: min(var(--decor-w), calc(var(--decor-art) * 1.12));
}

.accent {
  color: color-mix(in srgb, var(--nova-accent) 70%, transparent);
}

.nova-side-decor__spark {
  position: absolute;
  width: var(--spark-size, 20px);
  height: var(--spark-size, 20px);
  color: color-mix(in srgb, var(--nova-accent) 65%, transparent);
  animation: nova-decor-twinkle 3.4s ease-in-out infinite;
  animation-delay: var(--delay, 0s);
  transform-origin: center;
}

.nova-side-decor__spark--a {
  --spark-size: clamp(14px, 2vh, 20px);
  top: 4%;
  left: -22%;
}

.nova-side-decor__spark--b {
  --spark-size: clamp(14px, 2vh, 20px);
  right: -18%;
  bottom: 3%;
}

.decor-float {
  animation: nova-decor-float var(--dur, 7.5s) ease-in-out infinite;
  animation-delay: var(--delay, 0s);
}

.decor-sway {
  animation: nova-decor-sway 9s ease-in-out infinite;
  animation-delay: var(--delay, 0s);
  transform-origin: 50% 50%;
}

.decor-drift {
  animation: nova-decor-drift 8.5s ease-in-out infinite;
  animation-delay: var(--delay, 0s);
}

.decor-spin {
  animation: nova-decor-spin 30s linear infinite;
  transform-origin: 70px 70px;
}

@keyframes nova-decor-float {
  0%,
  100% {
    transform: translateY(0) rotate(-1.5deg);
  }

  50% {
    transform: translateY(-9px) rotate(1.5deg);
  }
}

@keyframes nova-decor-sway {
  0%,
  100% {
    transform: rotate(-4deg) translateY(0);
  }

  50% {
    transform: rotate(4deg) translateY(-4px);
  }
}

@keyframes nova-decor-drift {
  0%,
  100% {
    transform: translate(0, 0) rotate(2deg);
  }

  33% {
    transform: translate(5px, -7px) rotate(-2deg);
  }

  66% {
    transform: translate(-4px, -3px) rotate(1deg);
  }
}

@keyframes nova-decor-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes nova-decor-twinkle {
  0%,
  100% {
    opacity: 0.25;
    transform: scale(0.8) rotate(0deg);
  }

  50% {
    opacity: 0.9;
    transform: scale(1.15) rotate(20deg);
  }
}

@media (min-width: 1340px) and (min-height: 480px) {
  .nova-side-decor {
    display: block;
  }
}

@media (prefers-reduced-motion: reduce) {
  .nova-side-decor * {
    animation: none !important;
  }
}
</style>

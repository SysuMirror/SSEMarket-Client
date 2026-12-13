<script lang="ts" setup>
import { useRoute } from 'vue-router'

/** inline：并入顶栏的裸 tabs 形态（无容器条底色/留白），供移动端首页族的单行头部使用 */
withDefaults(defineProps<{ inline?: boolean }>(), { inline: false })

const route = useRoute()

const mainTabs = [
  { to: '/', label: '主页' },
  { to: '/smart-xiaoqiu', label: '小秋' },
  { to: '/partitions', label: '分区' },
  { to: '/rating', label: '打分' },
  { to: '/novel', label: '小说' },
  { to: '/shop', label: '商城' },
]

function isTabActive(to: string) {
  if (to === '/')
    return route.path === '/'
  return route.path.startsWith(to)
}
</script>

<template>
  <nav
    v-scroll-fade
    class="partition-strip-wrap"
    :class="{ 'partition-strip-wrap--inline': inline }"
    style="--xfade-bg: var(--color-nav-bg)"
    role="list"
  >
    <RouterLink
      v-for="tab in mainTabs"
      :key="tab.to"
      :to="tab.to"
      class="partition-tab"
      :class="{ 'partition-tab--active': isTabActive(tab.to) }"
      role="listitem"
    >
      <span class="partition-tab__label">{{ tab.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped lang="scss">
/* 移动端分区频道 tabs：默认为独立容器条（毛玻璃底 + 横向滚动），
   inline 时为并入顶栏的裸行 */
.partition-strip-wrap {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  display: flex;
  gap: 6px;
  box-sizing: border-box;
  padding: 8px 12px;
  overflow-x: auto;
  scrollbar-width: none;
  background: var(--color-nav-bg);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);

  &::-webkit-scrollbar {
    display: none;
  }

  /* 裸行形态：去掉容器条的一切自带视觉，宽度交给宿主（顶栏）分配 */
  &--inline {
    max-width: none;
    margin: 0;
    padding: 0;
    gap: 0;
    background: transparent;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
}

.partition-tab {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  padding: 6px 16px;
  text-decoration: none;
  color: var(--color-text);
  background: transparent;
  border: none;
  border-radius: var(--radius-full);
  -webkit-tap-highlight-color: transparent;
  transition:
    color 0.15s ease,
    background 0.15s ease;

  &:hover {
    color: var(--color-text);
    background: var(--color-hover);
  }

  &:active {
    opacity: 0.7;
  }

  &__label {
    font-size: 14px;
    font-weight: 500;
    line-height: 1.3;
    white-space: nowrap;
  }

  /* 激活项：主色 soft 底 + 主色字 */
  &--active {
    color: var(--accent);
    background: var(--accent-soft);

    &:hover {
      color: var(--accent);
      background: var(--accent-soft);
    }

    .partition-tab__label {
      font-weight: 700;
    }
  }
}

/* 移动端覆写（置于基础规则之后）：
   1) 独立条与全局顶栏补 8px 呼吸间距——此前两者直接贴合，顶栏 1px 下边框
      未被主区上抬量计入，几何重叠 1px；sticky 吸附后仍贴顶栏下沿，不受影响
   2) 顶层频道 tab 改文字式（对齐参考产品首页频道行）：激活仅加粗变主色、
      无胶囊底。胶囊形态留给页内模式 tab（消息中心/发帖类型），
      两层控件形态拉开层级，也消除与紧邻排序胶囊行的重复观感 */
@media screen and (max-width: 768px) {
  .partition-strip-wrap:not(.partition-strip-wrap--inline) {
    margin-top: 8px;
    padding: 5px 12px;
    gap: 2px;
  }

  .partition-tab {
    min-height: 36px;
    padding: 4px 10px;

    &:hover {
      background: transparent;
      color: var(--color-text-secondary);
    }

    &--active,
    &--active:hover {
      background: transparent;
      color: var(--accent);
    }
  }

  .partition-tab__label {
    font-size: 15px;
  }

  /* 顶栏内空间按图标动作区分配后剩余有限，tabs 横向内边距再收紧一档 */
  .partition-strip-wrap--inline .partition-tab {
    padding: 4px 8px;
  }
}
</style>

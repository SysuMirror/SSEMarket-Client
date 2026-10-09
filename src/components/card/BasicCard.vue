<template>
  <div class="card-root mx-a flex flex-col">
    <slot />
  </div>
</template>

<style lang="scss">
/* 通用卡片容器：全站共用，仅承载卡底/圆角/边框等基础视觉 */
.card-root {
  position: relative;
  padding: 14px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--color-card-shadow);
  transition:
    box-shadow 0.15s ease,
    transform 0.1s ease;

  &:hover {
    box-shadow: var(--color-card-hover-shadow);
  }
}

.card-root p {
  text-indent: 0;
}
</style>

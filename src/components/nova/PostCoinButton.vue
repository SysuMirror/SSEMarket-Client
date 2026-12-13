<script setup lang="ts">
import type { Post } from '@/types/post'
import CoinThrowButton from '@/components/CoinThrowButton.vue'

const props = defineProps<{ post: Post, self?: boolean }>()

function onThrown(myCoins: number, coinNum: number) {
  // eslint-disable-next-line vue/no-mutating-props
  props.post.MyCoins = myCoins
  // eslint-disable-next-line vue/no-mutating-props
  props.post.Coin = coinNum
}
</script>

<template>
  <CoinThrowButton
    target-type="post"
    :target-i-d="post.PostID"
    :my-coins="post.MyCoins"
    :coin-num="post.Coin"
    :self="self"
    variant="muted"
    @thrown="onThrown"
  />
</template>

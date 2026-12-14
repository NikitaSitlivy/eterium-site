<script setup lang="ts">
import { computed, ref } from 'vue'

const props = defineProps<{ name: string; url?: string | null }>()
const failed = ref('')

// The original catalogue contains a placeholder CDN and a retired storage project.
const unavailable = /^https?:\/\/(?:cdn\.example\.com|zcjrkltedpvxtincehez\.supabase\.co)\//i
const artwork = new Map([
  ['ritual mask', 'ritual-mask'],
  ['starter knife', 'starter-knife'],
  ['agassu relic', 'agassu-relic'],
  ['first blood', 'first-blood'],
  ['ritual master', 'ritual-master'],
])

const source = computed(() => {
  const url = props.url?.trim()
  if (url && !unavailable.test(url) && url !== failed.value) return url
  const icon = artwork.get(props.name.trim().toLowerCase()) ?? 'unknown'
  return '/media/rewards/' + icon + '.svg'
})
</script>

<template>
  <img :key="source" :src="source" :alt="name" loading="lazy" decoding="async" @error="failed = source" />
</template>

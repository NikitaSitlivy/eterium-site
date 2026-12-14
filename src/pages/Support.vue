<script setup lang="ts">
import { ref } from 'vue'

const copied = ref(false)
const message = ref('')
async function copyLink() {
  const url = new URL('/games/agassu', location.origin).href
  try {
    await navigator.clipboard.writeText(url)
    copied.value = true
    message.value = 'Copied. You can now paste the link into a message.'
  } catch {
    copied.value = false
    message.value = url
  }
}
</script>

<template>
  <main id="main-content" class="feature-page support-page">
    <img class="feature-image" src="/media/game/ref-ember-suburb.webp" alt="An empty suburban street under an orange sky" />
    <section class="feature-copy">
      <p class="status-label">Eterium / In development</p>
      <h1>Support<br />AGASSU<span>.</span></h1>
      <p>Know someone who loves quiet, unsettling games? Send them a link to AGASSU. They can look around the pool and the portal in their browser.</p>
      <div class="feature-links">
        <button class="solid-link" @click="copyLink">{{ copied ? 'Link copied' : 'Copy game link' }} ↗</button>
        <RouterLink class="frame-link" to="/games/agassu">About the game</RouterLink>
      </div>
      <p role="status">{{ message }}</p>
      <small>Paid support is currently closed.</small>
    </section>
  </main>
</template>

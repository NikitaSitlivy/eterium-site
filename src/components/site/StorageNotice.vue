<script setup lang="ts">
import { ref } from 'vue'

const key = 'eterium_cookie_consent'
const visible = ref(true)
try { visible.value = !localStorage.getItem(key) } catch {}

function dismiss() {
  visible.value = false
  try { localStorage.setItem(key, 'accepted') } catch {}
}
</script>

<template>
  <aside v-if="visible" class="cookie-consent" aria-label="Storage notice">
    <p>Essential storage for sign-in and preferences. <RouterLink to="/privacy">Privacy</RouterLink></p>
    <button @click="dismiss">Got it</button>
  </aside>
</template>

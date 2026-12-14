<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import AuthForm from '../components/AuthForm.vue'
import { safeAccountRedirect } from '../lib/authSafety'
const route = useRoute(), router = useRouter()
function onSuccess() {
  const next = route.query.redirect
  void router.replace(safeAccountRedirect(next))
}
</script>
<template>
  <main id="main-content" class="account-access-page">
    <div class="access-art"><h1>Eterium<br />account<span>.</span></h1></div>
    <section class="account-access-panel">
      <AuthForm :initial-mode="route.query.mode === 'signup' ? 'signup' : 'signin'" @success="onSuccess" />
    </section>
  </main>
</template>

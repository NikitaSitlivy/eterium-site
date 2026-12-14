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
  <main id="main-content" class="eter-page account-access-page">
    <div class="eter-frame">
      <section class="eter-section eter-hero"><div class="eter-hero-panel"><div class="eter-hero-content"><div>
        <div class="eter-eyebrow">Access</div><h1 class="eter-title">Eterium account</h1>
        <p class="eter-subtitle">Enter Eterium to manage your profile, inventory, friends, and messages.</p>
      </div></div></div></section>
      <section class="eter-section eter-content">
        <RouterLink class="account-back" to="/">← Back to AGASSU</RouterLink>
        <div class="eter-panel account-access-panel p-6 md:p-8">
          <AuthForm :initial-mode="route.query.mode === 'signup' ? 'signup' : 'signin'" @success="onSuccess" />
        </div>
      </section>
    </div>
  </main>
</template>

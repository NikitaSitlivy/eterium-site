<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useAuth } from '../composables/useAuth'
import { supabase } from '../lib/superbase'
const { ensureAuthInitialized, authConfigured, recoveringPassword } = useAuth()
const loading = ref(true), canReset = ref(false), pending = ref(false), completed = ref(false)
const password = ref(''), confirm = ref(''), email = ref('')
const error = ref(''), notice = ref(''), linkInvalid = ref(false)
const errorText = (e: unknown) => e && typeof e === 'object' && 'message' in e ? String(e.message) : 'Please try again.'
async function submit() {
  if (pending.value || !canReset.value || completed.value) return
  error.value = ''; notice.value = ''
  if (password.value.length < 8) { error.value = 'Use at least 8 characters.'; return }
  if (password.value !== confirm.value) { error.value = 'Passwords do not match.'; return }
  pending.value = true
  try {
    const { error: failure } = await supabase.auth.updateUser({ password: password.value })
    if (failure) throw failure
    completed.value = true; recoveringPassword.value = false
    password.value = ''; confirm.value = ''
  } catch (e) { error.value = errorText(e) }
  finally { pending.value = false }
}
async function resend() {
  if (pending.value || !authConfigured) return
  pending.value = true; error.value = ''; notice.value = ''
  try {
    const { error: failure } = await supabase.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: new URL('/reset', location.origin).href })
    if (failure) throw failure
    notice.value = 'If an account exists for this email, you will receive a reset link.'
  } catch (e) { error.value = errorText(e) }
  finally { pending.value = false }
}
onMounted(async () => {
  // The SDK already consumes recovery tokens and PKCE codes. Do not exchange them twice.
  const url = new URL(location.href), hash = new URLSearchParams(url.hash.slice(1))
  linkInvalid.value = !!(url.searchParams.get('error') || hash.get('error'))
  try {
    await ensureAuthInitialized()
    if (!linkInvalid.value) {
      const { data, error: failure } = await supabase.auth.getUser()
      if (failure && failure.name !== 'AuthSessionMissingError') throw failure
      canReset.value = !!data.user
    }
  } catch (e) { error.value = errorText(e) }
  finally {
    loading.value = false
    if (url.search || url.hash) history.replaceState(history.state, '', '/reset')
  }
})
</script>
<template>
  <main id="main-content" class="eter-page"><div class="eter-frame"><section class="eter-section">
    <div class="eter-panel reset-panel auth-form">
      <RouterLink class="reset-back" to="/login">← Back to sign in</RouterLink>
      <p class="auth-eyebrow">ETERIUM ACCOUNT</p><h1>Reset password.</h1>
      <p v-if="loading" role="status">Checking your link…</p>
      <div v-else-if="completed" role="status"><p>Your password has been updated. You are signed in.</p><RouterLink class="auth-submit reset-account cta" to="/account">Continue to your account →</RouterLink></div>
      <form v-else-if="canReset && !linkInvalid" @submit.prevent="submit">
        <p class="auth-intro">Choose a new password for your account.</p>
        <fieldset :disabled="pending"><label>New password<input v-model="password" type="password" autocomplete="new-password" required minlength="8" /></label><label>Confirm password<input v-model="confirm" type="password" autocomplete="new-password" required minlength="8" /></label><button class="auth-submit cta" type="submit">{{ pending ? 'Updating…' : 'Update password →' }}</button></fieldset>
      </form>
      <form v-else @submit.prevent="resend">
        <p class="auth-intro">{{ linkInvalid ? 'This reset link is invalid or has expired. Request a new one below.' : 'Request a reset link, then open it from your email.' }}</p>
        <fieldset :disabled="pending || !authConfigured"><label>Email<input v-model.trim="email" type="email" autocomplete="email" required placeholder="you@example.com" /></label><button class="auth-submit cta" type="submit">{{ pending ? 'Sending…' : 'Send reset link →' }}</button></fieldset>
      </form>
      <p v-if="error" class="auth-error" role="alert">{{ error }}</p><p v-if="notice" class="auth-notice" role="status">{{ notice }}</p>
    </div>
  </section></div></main>
</template>
<style scoped>
.reset-panel { width:min(520px,100%); margin:30px auto; padding:28px; }
h1 { font-size:clamp(30px,5vw,44px); line-height:1.08; margin:12px 0 22px; }
.reset-back { display:inline-block; margin-bottom:24px; font-size:14px; text-decoration:underline; }
.reset-account { display:block; margin-top:24px; text-align:center; }
</style>

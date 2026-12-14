<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAuth } from '../composables/useAuth'
import { supabase, authConfigurationMessage, consumeAuthCallbackError } from '../lib/superbase'
const props = withDefaults(defineProps<{ initialMode?: 'signin' | 'signup' }>(), { initialMode: 'signin' })
const emit = defineEmits<{ success: [] }>()
const { signIn, signUp, authConfigured } = useAuth()
const mode = ref(props.initialMode)
const email = ref(''), password = ref(''), confirm = ref(''), username = ref('')
const pending = ref(false), error = ref(consumeAuthCallbackError()), notice = ref(''), showPassword = ref(false)
const heading = computed(() => mode.value === 'signin' ? 'Sign in' : 'Create account')
function switchMode(next: 'signin' | 'signup') { mode.value = next; error.value = ''; notice.value = '' }
async function submit() {
  if (pending.value || !authConfigured) return
  error.value = ''; notice.value = ''
  if (mode.value === 'signup' && password.value !== confirm.value) { error.value = 'Passwords do not match.'; return }
  pending.value = true
  try {
    if (mode.value === 'signin') { await signIn(email.value, password.value); emit('success') }
    else if (await signUp(email.value, password.value, username.value.trim())) emit('success')
    else { notice.value = 'Check your email to confirm your account, then sign in.'; password.value = ''; confirm.value = ''; mode.value = 'signin' }
  } catch (e) { error.value = e instanceof Error ? e.message : 'Unable to sign in. Please try again.' }
  finally { pending.value = false }
}
async function resetPassword() {
  if (pending.value || !authConfigured) return
  if (!email.value || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) { error.value = 'Enter your email first.'; return }
  pending.value = true; error.value = ''; notice.value = ''
  try {
    const { error: failure } = await supabase.auth.resetPasswordForEmail(email.value, { redirectTo: new URL('/reset', location.origin).href })
    if (failure) throw failure
    notice.value = 'If an account exists for this email, you will receive a reset link.'
  } catch (e) { error.value = e instanceof Error ? e.message : 'Please try again.' }
  finally { pending.value = false }
}
async function google() {
  if (pending.value || !authConfigured) return
  pending.value = true; error.value = ''
  try {
    const { error: failure } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: new URL('/account', location.origin).href } })
    if (failure) throw failure
  } catch (e) { error.value = e instanceof Error ? e.message : 'Google sign-in is unavailable.'; pending.value = false }
}
</script>
<template>
  <div class="auth-form">
    <p class="auth-eyebrow">ETERIUM ACCOUNT</p>
    <h2>{{ heading }}</h2>
    <p class="auth-intro">Your profile, friends and conversations in one place.</p>
    <div class="auth-tabs" aria-label="Account access">
      <button type="button" class="glass-btn comet" :class="{ 'comet-active': mode === 'signin' }" :aria-pressed="mode === 'signin'" :disabled="pending" @click="switchMode('signin')">Sign in</button>
      <button type="button" class="glass-btn comet" :class="{ 'comet-active': mode === 'signup' }" :aria-pressed="mode === 'signup'" :disabled="pending" @click="switchMode('signup')">Create account</button>
    </div>
    <p v-if="!authConfigured" class="auth-error" role="status">{{ authConfigurationMessage }}</p>
    <form class="space-y-4" @submit.prevent="submit">
      <fieldset :disabled="pending || !authConfigured">
        <label v-if="mode === 'signup'">Username<input v-model.trim="username" autocomplete="username" required minlength="3" maxlength="20" pattern="[a-zA-Z0-9_]{3,20}" placeholder="Your name in the world" /></label>
        <label>Email<input v-model.trim="email" type="email" autocomplete="email" required placeholder="you@example.com" /></label>
        <label>Password<input v-model="password" :type="showPassword ? 'text' : 'password'" :autocomplete="mode === 'signin' ? 'current-password' : 'new-password'" required :minlength="mode === 'signup' ? 8 : undefined" /></label>
        <label v-if="mode === 'signup'">Confirm password<input v-model="confirm" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" required minlength="8" /></label>
        <div class="auth-options"><label><input v-model="showPassword" type="checkbox" /> Show password</label><button v-if="mode === 'signin'" type="button" @click="resetPassword">Forgot password?</button></div>
        <button class="auth-submit cta" type="submit">{{ pending ? 'Please wait…' : mode === 'signin' ? 'Sign in →' : 'Create account →' }}</button>
        <button class="auth-google glass-btn w-full" type="button" @click="google">Continue with Google</button>
      </fieldset>
    </form>
    <p v-if="error" class="auth-error" role="alert">{{ error }}</p>
    <p v-if="notice" class="auth-notice" role="status">{{ notice }}</p>
    <p class="auth-footnote"><RouterLink to="/privacy">Privacy</RouterLink><span>·</span><RouterLink to="/legal">Terms</RouterLink></p>
  </div>
</template>

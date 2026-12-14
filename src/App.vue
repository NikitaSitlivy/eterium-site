<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import AppHeader from './components/site/AppHeader.vue'
import AuthForm from './components/AuthForm.vue'
import { useAuth } from './composables/useAuth'
import './assets/styles/home.css'
const router = useRouter()
const { ensureAuthInitialized, recoveringPassword, user } = useAuth()
const authOpen = ref(false), mode = ref<'signin' | 'signup'>('signin')
const dialog = ref<HTMLElement | null>(null)
const cookieConsent = ref<string | null>(null)
let trigger: HTMLElement | null = null
let previousOverflow = ''
function openAuth(next: 'signin' | 'signup') { mode.value = next; authOpen.value = true }
function closeAuth() { authOpen.value = false }
function onSuccess() { closeAuth(); void router.push('/account') }
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') closeAuth()
  if (e.key !== 'Tab') return
  const elements = dialog.value?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href]')
  if (!elements?.length) return
  const first = elements[0], last = elements[elements.length - 1]
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
}
watch(authOpen, async open => {
  if (open) {
    trigger = document.activeElement as HTMLElement | null
    previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    await nextTick()
    dialog.value?.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus()
  } else {
    document.body.style.overflow = previousOverflow
    window.removeEventListener('keydown', onKey)
    trigger?.focus()
  }
})
watch(user, value => { if (!value && router.currentRoute.value.meta.auth) void router.replace('/login') })
watch(recoveringPassword, value => { if (value) { closeAuth(); void router.replace('/reset') } }, { immediate: true })
watch(() => router.currentRoute.value.fullPath, closeAuth)
function setConsent(value: string) {
  cookieConsent.value = value
  try { localStorage.setItem('eterium_cookie_consent', value) } catch {}
}
onMounted(() => {
  try { cookieConsent.value = localStorage.getItem('eterium_cookie_consent') } catch {}
  void ensureAuthInitialized().catch(() => { /* Auth screens display the recoverable error. */ })
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  if (authOpen.value) document.body.style.overflow = previousOverflow
})
</script>
<template>
  <div>
    <div :inert="authOpen || undefined">
      <AppHeader @signin="openAuth('signin')" @signup="openAuth('signup')" />
      <RouterView />
    </div>
    <Teleport to="body">
      <div v-if="authOpen" class="account-modal" @click.self="closeAuth">
        <section ref="dialog" class="account-dialog card auth-card" role="dialog" aria-modal="true" aria-label="Eterium account">
          <button class="account-dialog-close" aria-label="Close account dialog" @click="closeAuth">✕</button>
          <AuthForm :initial-mode="mode" @success="onSuccess" />
        </section>
      </div>
    </Teleport>
    <aside v-if="!cookieConsent && !authOpen" class="cookie-consent" aria-label="Cookie notice">
      <div class="cookie-consent__copy"><strong>Privacy & storage</strong><span>We use essential storage for sign-in and preferences. Read our <RouterLink to="/privacy">Privacy Policy</RouterLink>.</span></div>
      <div class="cookie-consent__actions"><button class="cookie-consent__button cookie-consent__button--ghost" @click="setConsent('declined')">Dismiss</button><button class="cookie-consent__button" @click="setConsent('accepted')">Got it</button></div>
    </aside>
  </div>
</template>

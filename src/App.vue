<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import AppHeader from './components/site/AppHeader.vue'
import AuthForm from './components/AuthForm.vue'
import { useAuth } from './composables/useAuth'
import AppFooter from './components/site/AppFooter.vue'
import StorageNotice from './components/site/StorageNotice.vue'

const router = useRouter()
const { ensureAuthInitialized, recoveringPassword, user } = useAuth()
const authOpen = ref(false), mode = ref<'signin' | 'signup'>('signin')
const dialog = ref<HTMLElement | null>(null)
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
onMounted(() => {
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
      <StorageNotice v-if="$route.path !== '/'" />
      <RouterView />
      <AppFooter v-if="$route.path !== '/'" />
    </div>
    <Teleport to="body">
      <div v-if="authOpen" class="account-modal" @click.self="closeAuth">
        <section ref="dialog" class="account-dialog card auth-card" role="dialog" aria-modal="true" aria-label="Eterium account">
          <button class="account-dialog-close" aria-label="Close account dialog" @click="closeAuth">✕</button>
          <AuthForm :initial-mode="mode" @success="onSuccess" />
        </section>
      </div>
    </Teleport>
  </div>
</template>

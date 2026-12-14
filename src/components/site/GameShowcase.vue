<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { gsap } from 'gsap'
import type { Showcase, Weather } from '../../lib/game-showcase/scene'
const host = ref<HTMLElement | null>(null), showcase = ref<HTMLElement | null>(null)
const enterButton = ref<HTMLButtonElement | null>(null), exitButton = ref<HTMLButtonElement | null>(null)
const immersive = ref(false), ready = ref(false), loading = ref(false), failed = ref(false)
const paused = ref(false), quality = ref(false), weather = ref<Weather>('rain'), location = ref<'pool' | 'portal'>('pool')
const portalLoading = ref(false), portalFailed = ref(false)
let scene: Showcase | undefined, unmounted = false, starting: Promise<void> | undefined
let previewObserver: IntersectionObserver | undefined, previewTimer: ReturnType<typeof setTimeout> | undefined
let previewVisible = false
function queuePreview() {
  if (!previewVisible || document.hidden) { clearTimeout(previewTimer); previewTimer = undefined; return }
  if (!scene && !starting && !failed.value && !previewTimer) {
    previewTimer = setTimeout(() => { previewTimer = undefined; if (!unmounted && !document.hidden && previewVisible) void start() }, 700)
  }
}
const weathers: { id: Weather; label: string }[] = [{ id: 'rain', label: 'Rain' }, { id: 'storm', label: 'Thunderstorm' }, { id: 'snow', label: 'Snow' }]
let motion: ReturnType<typeof gsap.matchMedia> | undefined
function revealTitle() {
  motion?.revert(); motion = gsap.matchMedia()
  if (!showcase.value) return
  motion.add('(prefers-reduced-motion: no-preference)', () => {
    gsap.timeline({ defaults: { ease: 'power3.out' } })
      .from('.scene-copy h1>span', { y: 36, opacity: 0, duration: 1.3, stagger: .11, clearProps: 'transform,opacity' })
      .from('.hero-side', { y: 15, opacity: 0, duration: .8, clearProps: 'transform,opacity' }, .55)
      .from('.reference-enter', { clipPath: 'inset(100% 0 0 0)', duration: .9, clearProps: 'clipPath' }, .7)
  }, showcase.value)
}
async function start() {
  if (scene || starting) return starting
  loading.value = true; failed.value = false
  starting = (async () => {
    try {
      const { createShowcase } = await import('../../lib/game-showcase/scene')
      if (unmounted || !host.value) return
      const handle = await createShowcase(host.value, () => { ready.value = true }, {
        quality: quality.value, paused: paused.value, preview: !immersive.value,
        onPortalStatus: status => { portalLoading.value = status === 'loading'; portalFailed.value = status === 'error' }
      })
      if (unmounted) { handle.dispose(); return }
      scene = handle
      scene.setLocation(location.value); scene.setWeather(weather.value)
      scene.setPreview(!immersive.value)
      scene.setQuality(immersive.value && quality.value)
      scene.setPaused(paused.value)
    } catch (error) { failed.value = true; console.warn('Scene unavailable', error) }
    finally { loading.value = false; starting = undefined }
  })()
  return starting
}
async function enter(next: 'pool' | 'portal' = location.value) {
  location.value = next
  motion?.revert()
  immersive.value = true
  scene?.setPreview(false)
  scene?.setQuality(quality.value)
  scene?.setLocation(next)
  scene?.setPaused(paused.value)
  await nextTick()
  showcase.value?.scrollIntoView({ block: 'start', behavior: 'instant' })
  exitButton.value?.focus({ preventScroll: true })
  await start()
}
async function leave() {
  immersive.value = false
  scene?.setPreview(true)
  scene?.setPaused(paused.value)
  await nextTick()
  enterButton.value?.focus({ preventScroll: true })
  revealTitle()
}
function setLocation(next: 'pool' | 'portal') { location.value = next; if (immersive.value) scene?.setLocation(next) }
function setWeather(next: Weather) { weather.value = next; scene?.setWeather(next) }
function togglePause() { paused.value = !paused.value; scene?.setPaused(paused.value) }
function toggleQuality() { quality.value = !quality.value; scene?.setQuality(quality.value) }
function onKey(event: KeyboardEvent) { if (event.key === 'Escape' && immersive.value && !showcase.value?.closest('[inert]')) void leave() }
onMounted(() => {
  revealTitle()
  paused.value = matchMedia('(prefers-reduced-motion: reduce)').matches
  // Let the title and page paint before compiling the WebGL scene.
  // Reduced-motion visitors keep the poster until they explicitly enter.
  if (!paused.value && showcase.value) {
    previewObserver = new IntersectionObserver(entries => {
      previewVisible = entries[0].isIntersecting
      queuePreview()
    })
    previewObserver.observe(showcase.value)
    document.addEventListener('visibilitychange', queuePreview)
  }
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => { unmounted = true; clearTimeout(previewTimer); previewObserver?.disconnect(); document.removeEventListener('visibilitychange', queuePreview); motion?.revert(); scene?.dispose(); window.removeEventListener('keydown', onKey) })
defineExpose({ enter })
</script>
<template>
  <div id="scene" ref="showcase" class="game-showcase" :class="{ 'is-immersive': immersive, 'is-storm': location === 'portal' && weather === 'storm' }">
    <img class="scene-fallback"
      :src="location === 'portal' ? '/media/game/portal-poster.webp' : '/media/game/pool-poster.jpg'"
      :alt="location === 'portal' ? 'The glowing portal in AGASSU' : 'The silent pool in AGASSU'" width="1440" height="800" fetchpriority="high" />
    <div ref="host" class="scene-canvas" :class="{ ready }"></div><div class="scene-shade"></div>
    <div v-if="!immersive" class="scene-copy">
      <h1 aria-label="AGASSU"><span v-for="(letter,index) in 'AGASSU'" :key="index" aria-hidden="true">{{ letter }}</span></h1>
      <div class="hero-side">
        <p class="status-label">In development</p>
        <p>A third-person horror game set in places that feel almost familiar.</p>
        <RouterLink to="/games/agassu">About the game <span>↗</span></RouterLink>
      </div>
      <button ref="enterButton" class="reference-enter" @click="enter()">Explore<br />in 3D<span>⟶</span></button>
    </div>
      <div v-if="!immersive || !failed" class="scene-location" role="group" aria-label="3D environment">
        <button :aria-pressed="location === 'pool'" @click="immersive ? setLocation('pool') : enter('pool')"><span>01</span> Pool</button>
        <button :aria-pressed="location === 'portal'" @click="immersive ? setLocation('portal') : enter('portal')"><span>02</span> Portal</button>
      </div>
    <template v-if="immersive">
      <button ref="exitButton" class="scene-exit" @click="leave()">← Back to the surface</button>
      <p v-if="loading || (portalLoading && location === 'portal')" class="scene-loading" role="status">{{ loading ? 'Preparing the scene…' : 'Preparing the portal…' }}</p>
      <div v-if="!failed" class="scene-controls">
        <div v-if="location === 'portal'" class="weather-controls" role="group" aria-label="Weather"><button v-for="w in weathers" :key="w.id" :aria-pressed="weather === w.id" @click="setWeather(w.id)">{{ w.label }}</button></div>
        <p v-else class="pool-status">THE POOL / INTERACTIVE PREVIEW</p>
        <div class="scene-settings"><button :aria-pressed="paused" @click="togglePause">{{ paused ? 'Resume motion' : 'Pause motion' }}</button><button :aria-pressed="quality" @click="toggleQuality">{{ quality ? 'Quality: high' : 'Quality: light' }}</button></div>
      </div>
      <p v-if="!failed && !loading && !paused" class="scene-instruction">DRAG TO LOOK AROUND · ESC TO RETURN</p>
      <p v-if="failed" class="scene-error" role="status">3D is unavailable. You can browse the screenshots below. <button @click="start()">Try again</button></p>
      <p v-else-if="portalFailed && location === 'portal'" class="scene-error" role="status">Some portal details could not load. Return to the preview and try again later.</p>
    </template>

  </div>
</template>

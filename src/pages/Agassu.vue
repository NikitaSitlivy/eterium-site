<script setup lang="ts">
import { computed, ref } from 'vue'
import GameLaunchCard from '../components/site/GameLaunchCard.vue'

const views = [
  { id: 'ref-flower-field', title: 'The meadow', alt: 'Yellow wildflowers beneath a golden sky' },
  { id: 'final-parking', title: 'Underground parking', alt: 'Empty parking spaces between striped pillars' },
  { id: 'ref-corner-store', title: 'Corner market', alt: 'A single illuminated shop at night' },
  { id: 'ref-roof-canyon', title: 'The rooftops', alt: 'A dark rooftop overlooking lit apartment blocks' },
  { id: 'ref-penthouse', title: 'The penthouse', alt: 'A glowing lamp in front of floor-to-ceiling windows' },
  { id: 'ref-storm-ocean', title: 'Open water', alt: 'A storm gathering above dark water' },
  { id: 'ref-fire-exit', title: 'Fire exit', alt: 'A door opening onto the night skyline' },
]
const index = ref(0)
const current = computed(() => views[index.value])
function step(direction: number) {
  index.value = (index.value + direction + views.length) % views.length
}
</script>

<template>
  <main id="main-content" class="about-game">
    <section class="feature-page about-hero">
      <img class="feature-image" src="/media/game/day-gallery.webp" alt="The player looking down a submerged passage in AGASSU" fetchpriority="high" />
      <div class="feature-copy">
        <p class="status-label">AGASSU / In development</p>
        <h1>About<br />the game<span>.</span></h1>
        <p>AGASSU is a third-person horror game by Eterium, built for the browser. Walk through a deserted airport, a flooded gallery or a forest at dusk. Look for signs of the people who should be there.</p>
        <div class="feature-links">
          <RouterLink class="solid-link" to="/#scene">Explore in 3D <span>⟶</span></RouterLink>
          <a class="frame-link" href="#gallery">See locations ↓</a>
        </div>
      </div>
    </section>
    <section id="gallery" class="world-gallery" aria-label="In-game screenshots" aria-roledescription="carousel"
      @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)">
      <div class="editorial-label"><b>01</b><span>Inside AGASSU</span><i></i><small>In-game captures</small></div>
      <figure>
        <img :src="'/media/game/' + current.id + '.webp'" :alt="current.alt" width="1440" height="810" loading="lazy" />
        <figcaption>
          <div aria-live="polite" aria-atomic="true">
            <p>{{ String(index + 1).padStart(2, '0') }} / {{ String(views.length).padStart(2, '0') }}</p>
            <h2>{{ current.title }}</h2>
          </div>
          <div class="gallery-actions">
            <button aria-label="Previous location" @click="step(-1)">←</button>
            <button aria-label="Next location" @click="step(1)">→</button>
          </div>
        </figcaption>
      </figure>
    </section>
    <section class="game-guide">
      <div class="editorial-label"><b>02</b><span>Game controls</span><i></i></div>
      <div class="guide-grid">
        <div>
          <h2>Getting around.</h2>
          <p>The prototype runs in a desktop browser with WebGL. Use a keyboard and mouse to move through the world.</p>
        </div>
        <dl>
          <div><dt>Move</dt><dd>W A S D</dd></div>
          <div><dt>Run</dt><dd>Shift</dd></div>
          <div><dt>Look around</dt><dd>Mouse</dd></div>
          <div><dt>Pause</dt><dd>Esc</dd></div>
        </dl>
      </div>
    </section>
    <GameLaunchCard />
    <section class="game-questions">
      <div class="editorial-label"><b>03</b><span>Before you enter</span><i></i></div>
      <details>
        <summary>What can I try on this site?</summary>
        <p>Explore in 3D opens a preview of two environments. Choose Pool or Portal and drag to look around. In the portal you can switch between rain, a thunderstorm and snow. The game runs separately.</p>
      </details>
      <details>
        <summary>Do I need an account?</summary>
        <p>The 3D preview and gallery are open to everyone. An Eterium account gives you a profile, friends and messages on this site.</p>
      </details>
      <details>
        <summary>How can I reduce motion or graphics load?</summary>
        <p>The preview starts in light quality. Open it to pause motion or change quality. If your device is set to reduce motion, the home page waits for you to start 3D. You can also browse the screenshots above without loading the scene.</p>
      </details>
    </section>
  </main>
</template>

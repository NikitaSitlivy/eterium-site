<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useEditorialMotion } from '../composables/useEditorialMotion'
import GameShowcase from '../components/site/GameShowcase.vue'
import GameLocations from '../components/site/GameLocations.vue'
import AppFooter from '../components/site/AppFooter.vue'
import GameLaunchCard from '../components/site/GameLaunchCard.vue'
import StorageNotice from '../components/site/StorageNotice.vue'

const showcase = ref<InstanceType<typeof GameShowcase> | null>(null)
const page = ref<HTMLElement | null>(null)
const route = useRoute()
useEditorialMotion(page)
onMounted(() => {
  if (route.hash === '#scene') void showcase.value?.enter('pool')
})
</script>

<template>
  <main ref="page" id="main-content" class="agassu-site">
    <GameShowcase ref="showcase" />
    <StorageNotice />
    <section class="manifesto">
      <h2>Beautifully<br />familiar.</h2>
      <p class="manifesto-note"><i></i>The unfamiliar<br />lives in<br />plain sight.</p>
      <p class="manifesto-copy"><i></i>A flight board lists departures in an empty terminal. Across town, the lights are on in every house. Explore AGASSU in your browser and see where everyone went.</p>
      <img src="/media/game/day-gallery.webp" alt="An explorer beneath white arches reflected in the water" width="1440" height="900" loading="lazy" />
      <h2 class="manifesto-end">Deeply wrong.</h2>
    </section>
    <GameLocations />
    <section id="experience" class="core-experience">
      <div class="editorial-label"><b>02</b><span>Core experience</span><i></i></div>
      <div class="core-list">
        <article><i></i><div><h3>Explore</h3><p>Leave the path. See how far the forest goes.</p></div></article>
        <article><i></i><div><h3>Observe</h3><p>Look up. Someone left the lights on.</p></div></article>
        <article><i></i><div><h3>Uncover</h3><p>Piece together what happened here.</p></div></article>
      </div>
      <span class="core-number" aria-hidden="true">02</span>
      <img src="/media/game/forest-room.webp" alt="An explorer in a green suit in a wooded clearing" width="1440" height="810" loading="lazy" />
      <p class="core-aside">Same<br />spaces.<br />Different<br />questions.<i></i></p>
    </section>
    <section id="development" class="editorial-development">
      <div class="editorial-label"><b>03</b><span>Development</span><i></i><small>Inside the prototype</small></div>
      <div class="development-grid">
        <article>
          <img src="/media/game/final-hotel.webp" alt="A long hotel corridor with a red carpet" width="1440" height="810" loading="lazy" />
          <h3>World</h3><p>Rows of identical doors turn a hotel corridor into a test of your sense of direction.</p>
        </article>
        <article>
          <img src="/media/game/final-marsh.webp" alt="Moonlight on a flooded marsh" width="1440" height="810" loading="lazy" />
          <h3>Atmosphere</h3><p>In the marsh, reflections make it hard to tell where the water ends and the night sky begins.</p>
        </article>
        <article>
          <img src="/media/game/pink-twilight.webp" alt="An explorer crossing a snowy clearing at dusk" width="920" height="518" loading="lazy" />
          <h3>Perspective</h3><p>The camera stays behind your character. In open country, you can see just how exposed you are.</p>
        </article>
      </div>
    </section>
    <GameLaunchCard />
    <section class="threshold">
      <img src="/media/game/weather-hall.webp" alt="" width="1440" height="810" loading="lazy" />
      <h2>Cross the<br />threshold.</h2>
      <button @click="showcase?.enter('portal')">Explore the portal <span>⟶</span></button>
      <p>Familiar<br />places.<br />A different<br />reality.</p>
    </section>
    <AppFooter />
  </main>
</template>

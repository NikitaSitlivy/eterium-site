<script setup lang="ts">
import { gameUrl, gameIsLocal } from '../../lib/gameAccess'
</script>
<template>
  <section class="game-release" aria-labelledby="game-release-title">
    <div>
      <p class="launch-eyebrow">{{ gameIsLocal ? 'LOCAL PLAYTEST' : 'AGASSU / IN DEVELOPMENT' }}</p>
      <h2 id="game-release-title">{{ gameUrl ? 'Step into the world.' : 'A world in development.' }}</h2>
      <p v-if="gameIsLocal">Your local development build is ready to open. Use a desktop browser with a keyboard and mouse. Website sign-in and game progress are currently separate.</p>
      <p v-else-if="gameUrl">Open the playable build in a separate tab. Use a desktop browser with a keyboard and mouse.</p>
      <p v-else>A public playable build is not available here yet. You can explore the pool and the portal in the 3D preview.</p>
      <p v-if="gameUrl" class="launch-controls">WASD move · Shift run · Mouse look · Esc pause</p>
    </div>
    <a v-if="gameUrl" :href="gameUrl" target="_blank" rel="noopener noreferrer">{{ gameIsLocal ? 'Launch local game ↗' : 'Launch game ↗' }}</a>
    <RouterLink v-else to="/support">Share AGASSU →</RouterLink>
  </section>
</template>

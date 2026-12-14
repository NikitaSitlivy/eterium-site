<script setup lang="ts">
import BrandMark from './BrandMark.vue'
import { navItems } from './navigation'
</script>

<template>
  <footer class="editorial-footer">
    <div class="footer-top">
      <BrandMark />
      <nav aria-label="Footer navigation">
        <RouterLink v-for="item in navItems" :key="item.href" :to="item.href"
          :aria-current="$route.fullPath === item.href ? 'page' : undefined">{{ item.label }}</RouterLink>
      </nav>
      <span class="footer-tagline">Some places shouldn't exist.</span>
    </div>
    <div class="footer-bottom">
      <small>© 2026 Eterium. All rights reserved.</small>
      <nav aria-label="Legal and support">
        <RouterLink to="/privacy">Privacy</RouterLink>
        <RouterLink to="/legal">Legal</RouterLink>
        <RouterLink to="/support">Support</RouterLink>
      </nav>
    </div>
  </footer>
</template>

<template>
  <RouterLink class="brand-mark" to="/" aria-label="Eterium home">
    <img src="/media/eterium-portal.webp" width="540" height="180" alt="Eterium" />
  </RouterLink>
</template>

<style scoped>
.brand-mark {
  --logo-height: calc(var(--bar) - 14px);
  display: block;
  justify-self: start;
  flex-shrink: 0;
  /* Align the visible edge of the portal with the page gutter. */
  margin-inline-start: calc(var(--logo-height) * -.18);
}
.brand-mark img {
  height: var(--logo-height);
  width: auto;
}
</style>

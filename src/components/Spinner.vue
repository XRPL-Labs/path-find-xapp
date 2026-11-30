<template>
  <div class="spinner" role="status"><span class="sr-only">Loading…</span></div>
</template>
<style scoped>
.spinner { width: 2rem; height: 2rem; margin: auto; border: 3px solid var(--ui-border); border-top-color: var(--var-primary); border-radius: 50%; animation: spin .75s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>

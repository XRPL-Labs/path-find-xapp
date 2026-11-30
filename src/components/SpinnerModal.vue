<template>
  <div class="dialog-overlay loading-overlay" aria-busy="true"><div class="loading-panel"><Spinner /></div></div>
</template>
<script>
import Spinner from './Spinner.vue'
export default { components: { Spinner } }
</script>
<style scoped>
.loading-overlay { z-index: 100; }
.loading-panel { padding: 1.5rem; border-radius: 1.25rem; background: var(--var-bg-color); border: 1px solid var(--ui-border); box-shadow: 0 12px 40px rgba(0,0,0,.15); }
</style>

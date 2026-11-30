<template>
  <span class="token-avatar" :class="{ 'token-pair': asset.pair.length === 2 }" aria-hidden="true">
    <template v-if="asset.pair.length === 2">
      <TokenAvatar v-for="(token, index) in asset.pair" :key="index" :asset="token" />
    </template>
    <img v-else-if="icon && failedIcon !== icon" :src="icon" alt="" referrerpolicy="no-referrer" @error="failedIcon = icon" />
    <svg v-else-if="asset.isPool" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="9" cy="9" r="6" /><circle cx="15" cy="15" r="6" /></svg>
    <span v-else class="token-fallback">{{ asset.code.slice(0, 1) || '?' }}</span>
  </span>
</template>
<script>
export default {
  name: 'TokenAvatar',
  props: { asset: { type: Object, required: true } },
  data: () => ({ failedIcon: '' }),
  computed: { icon() { return this.asset.icon || this.asset.issuerIcon } }
}
</script>
<style scoped>
.token-avatar { display: inline-flex; align-items: center; justify-content: center; width: 2rem; height: 2rem; flex: 0 0 2rem; position: relative; }
.token-avatar > img, .token-fallback { width: 100%; height: 100%; border-radius: 50%; object-fit: contain; background: var(--ui-soft); }
.token-fallback { display: flex; align-items: center; justify-content: center; border: 1px solid var(--ui-border); color: var(--ui-muted); font-size: .875rem; font-weight: 600; }
.token-avatar > svg { width: 1.75rem; height: 1.75rem; color: var(--ui-muted); }
.token-pair > .token-avatar { position: absolute; width: 1.375rem; height: 1.375rem; }
.token-pair > .token-avatar:first-child { top: 0; left: 0; }
.token-pair > .token-avatar:last-child { bottom: 0; right: 0; box-shadow: 0 0 0 2px var(--var-bg-color); border-radius: 50%; }
</style>

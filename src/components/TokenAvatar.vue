<template>
  <span class="token-avatar" :class="{ 'token-pair': asset.pair.length === 2 }" aria-hidden="true">
    <template v-if="asset.pair.length === 2">
      <TokenAvatar v-for="(token, index) in asset.pair" :key="index" :asset="token" allow-issuer-fallback />
    </template>
    <img v-else-if="icon && failedIcon !== icon" :src="icon" alt="" referrerpolicy="no-referrer" @error="failedIcon = icon" />
    <img v-else class="token-fallback" :src="fallbackIcon" alt="" />
  </span>
</template>
<script>
import unknownToken from '@/assets/unknown-token.png'
import unknownTokenLight from '@/assets/unknown-token-light.png'
import unknownAmm from '@/assets/unknown-amm.png'
import unknownAmmLight from '@/assets/unknown-amm-light.png'

export default {
  name: 'TokenAvatar',
  props: { asset: { type: Object, required: true }, allowIssuerFallback: Boolean },
  data: () => ({ failedIcon: '' }),
  computed: {
    // Match TokenAvatar.getAvatar: ordinary tokens use asset artwork only.
    // Xaman permits issuer artwork specifically for the two AMM pair icons.
    icon() { return this.asset.icon || (this.allowIssuerFallback ? this.asset.issuerIcon : '') },
    fallbackIcon() {
      const light = this.$xapp.theme === 'LIGHT'
      return this.asset.isPool ? (light ? unknownAmmLight : unknownAmm) : (light ? unknownTokenLight : unknownToken)
    }
  }
}
</script>
<style scoped>
.token-avatar { display: inline-flex; align-items: center; justify-content: center; width: 2rem; height: 2rem; flex: 0 0 2rem; position: relative; }
.token-avatar > img, .token-fallback { width: 100%; height: 100%; border-radius: 50%; object-fit: contain; background: var(--ui-soft); }
.token-pair > .token-avatar { position: absolute; width: 1.375rem; height: 1.375rem; }
.token-pair > .token-avatar:first-child { top: 0; left: 0; }
.token-pair > .token-avatar:last-child { bottom: 0; right: 0; box-shadow: 0 0 0 2px var(--var-bg-color); border-radius: 50%; }
</style>

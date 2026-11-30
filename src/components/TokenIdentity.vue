<template>
  <span class="token-identity" :class="{ compact }">
    <TokenAvatar :asset="asset" />
    <span class="token-details">
      <span class="token-heading"><span class="token-name">{{ asset.name }}</span></span>
      <span v-if="subtitle" class="token-issuer" :title="issuer || ''">{{ subtitle }}</span>
      <span v-if="$slots.default" class="token-value"><slot /></span>
    </span>
  </span>
</template>
<script>
import TokenAvatar from './TokenAvatar.vue'
export default {
  components: { TokenAvatar },
  props: { currency: String, issuer: String, compact: Boolean, issuerLabel: String },
  computed: {
    asset() { return this.$assets.get(this.currency, this.issuer || null) },
    subtitle() {
      if (this.issuerLabel) return this.issuerLabel
      if (!this.issuer) return ''
      if (this.asset.isPool) return `AMM pool · ${this.asset.issuerName}`
      return this.asset.issuerName + (this.asset.name !== this.asset.code ? ` · ${this.asset.code}` : '')
    }
  }
}
</script>
<style scoped>
.token-identity { display: inline-flex; align-items: center; gap: .625rem; min-width: 0; max-width: 100%; text-align: left; }
.token-details { display: grid; gap: .125rem; min-width: 0; }
.token-heading { display: flex; flex-wrap: wrap; align-items: baseline; gap: .125rem .5rem; min-width: 0; }
.token-name { font-size: .9375rem; font-weight: 650; line-height: 1.35; overflow-wrap: anywhere; }
.token-issuer { font-size: .75rem; font-weight: 400; line-height: 1.35; color: var(--ui-muted); overflow-wrap: anywhere; }
.compact { gap: .5rem; }
.compact :deep(.token-avatar) { width: 1.5rem; height: 1.5rem; flex-basis: 1.5rem; }
.compact :deep(.token-pair > .token-avatar) { width: 1rem; height: 1rem; }
.compact .token-name { font-size: .875rem; }
</style>

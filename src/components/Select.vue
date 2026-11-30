<template>
  <Dialog :open="active" labelledby="currency-dialog-title" @close="close">
    <header class="dialog-header">
      <button v-if="issuerSelect" type="button" class="icon-button" aria-label="Back to currencies" @click="issuerSelect = false">
        <fa :icon="['fas', 'arrow-left']" />
      </button>
      <h2 id="currency-dialog-title">{{ issuerSelect ? $xapp.currencyCodeFormat(selectedCurrency) : $t('xapp.headers.select_currency') }}</h2>
      <button type="button" class="icon-button" :aria-label="$t('xapp.button.close')" @click="close"><span aria-hidden="true">✕</span></button>
    </header>
    <p v-if="issuerSelect" class="issuer-hint">{{ $t('xapp.headers.select_issuer') }}</p>
    <ul class="currency-list" v-if="!issuerSelect">
      <li>
        <button type="button" class="currency-option" :aria-pressed="currency === nativeCurrency" @click="setCurrency(nativeCurrency)">{{ nativeCurrency }}</button>
      </li>
      <li v-for="(_, code) in accountTrustlines" :key="code">
        <button type="button" class="currency-option" :aria-pressed="currency === code" @click="setCurrency(code)">{{ $xapp.currencyCodeFormat(code) }}</button>
      </li>
    </ul>
    <ul class="currency-list" v-else>
      <li v-for="(item, account) in issuers" :key="account">
        <button type="button" class="currency-option" :aria-pressed="currency === item.currency && issuer === account" @click="setIssuer({ currency: item.currency, issuer: account })">{{ getIssuerName(account) }}</button>
      </li>
    </ul>
  </Dialog>
</template>
<script>
import Dialog from './Dialog.vue'
export default {
  components: { Dialog },
  props: ['currency', 'issuer', 'lines'],
  emits: ['currencyChange'],
  data: () => ({ active: false, issuerSelect: false, selectedCurrency: '', curatedAssets: {} }),
  computed: {
    nativeCurrency() { return this.$xapp.getNetwork() === 'XAHAU' ? 'XAH' : 'XRP' },
    issuers() { return this.accountTrustlines[this.selectedCurrency] || {} },
    accountTrustlines() {
      const currencies = {}
      for (const line of this.lines || []) {
        currencies[line.currency] ||= {}
        currencies[line.currency][line.account] = line
      }
      return currencies
    }
  },
  methods: {
    open(active) { this.issuerSelect = false; this.active = active },
    close() { this.active = false; this.issuerSelect = false },
    getIssuerName(issuer) {
      for (const exchange of Object.values(this.curatedAssets.details || {})) {
        if (!exchange.shortlist) continue
        for (const details of Object.values(exchange.currencies || {})) {
          if (details.issuer === issuer) return exchange.name
        }
      }
      return `${issuer.slice(0, 4)}…${issuer.slice(-4)}`
    },
    setIssuer(value) { this.close(); this.$emit('currencyChange', value) },
    setCurrency(currency) {
      if (currency === this.nativeCurrency) return this.setIssuer({ currency, issuer: null })
      const issuers = Object.keys(this.accountTrustlines[currency] || {})
      if (issuers.length === 1) return this.setIssuer({ currency, issuer: issuers[0] })
      this.selectedCurrency = currency
      this.issuerSelect = true
    }
  },
  async created() {
    this.$emitter.on('select', this.open)
    try { this.curatedAssets = await this.$xapp.getCuratedAssets() }
    catch {
      this.$emitter.emit('modal', {
        type: 'error', title: this.$t('xapp.error.modal_title'),
        text: this.$t('xapp.error.get_curated_assets'), buttonText: this.$t('xapp.button.close')
      })
    }
  },
  beforeUnmount() { this.$emitter.off('select', this.open) }
}
</script>
<style scoped>
.currency-list { display: grid; gap: .5rem; list-style: none; margin: 0; padding: 0; }
.currency-list li { min-width: 0; }
.currency-option {
  display: flex; align-items: center; justify-content: center; width: 100%; min-height: 3.5rem;
  padding: .875rem 1rem; border: 1px solid var(--ui-border); border-radius: .875rem;
  background: var(--ui-soft); font-size: 1rem; font-weight: 650; line-height: 1.5;
  text-align: center; overflow-wrap: anywhere;
}
.currency-option:hover, .currency-option[aria-pressed='true'] { border-color: var(--var-primary); background: var(--var-tint); }
.issuer-hint { margin-bottom: 1rem; color: var(--ui-muted); line-height: 1.5; }
</style>

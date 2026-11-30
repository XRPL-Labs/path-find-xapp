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
        <button type="button" class="currency-option" :aria-label="nativeCurrency" :aria-pressed="currency === nativeCurrency" @click="setCurrency(nativeCurrency)"><TokenIdentity :currency="nativeCurrency" /></button>
      </li>
      <li v-for="(_, code) in accountTrustlines" :key="code">
        <button type="button" class="currency-option" :aria-label="$assets.get(code, singleIssuer(code)).name" :aria-pressed="currency === code" @click="setCurrency(code)">
          <TokenIdentity :currency="code" :issuer="singleIssuer(code)" :issuer-label="Object.keys(accountTrustlines[code]).length > 1 ? `${Object.keys(accountTrustlines[code]).length} issuers` : ''" />
        </button>
      </li>
    </ul>
    <ul class="currency-list" v-else>
      <li v-for="(item, account) in issuers" :key="account">
        <button type="button" class="currency-option" :aria-label="$assets.get(item.currency, account).issuerName" :aria-pressed="currency === item.currency && issuer === account" @click="setIssuer({ currency: item.currency, issuer: account })"><TokenIdentity :currency="item.currency" :issuer="account" /></button>
      </li>
    </ul>
  </Dialog>
</template>
<script>
import Dialog from './Dialog.vue'
import TokenIdentity from './TokenIdentity.vue'
export default {
  components: { Dialog, TokenIdentity },
  props: ['currency', 'issuer', 'lines'],
  emits: ['currencyChange', 'openChange'],
  data: () => ({ active: false, issuerSelect: false, selectedCurrency: '' }),
  watch: { active(value) { this.$emit('openChange', value) } },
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
    singleIssuer(currency) {
      const issuers = Object.keys(this.accountTrustlines[currency] || {})
      return issuers.length === 1 ? issuers[0] : null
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
  created() {
    this.$emitter.on('select', this.open)
  },
  beforeUnmount() { this.$emitter.off('select', this.open) }
}
</script>
<style scoped>
.currency-list { display: grid; gap: .375rem; list-style: none; margin: 0; padding: 0; }
.currency-list li { min-width: 0; }
.currency-option {
  display: flex; align-items: center; width: 100%; min-height: 2.75rem;
  padding: .375rem .75rem; border: 1px solid var(--ui-border); border-radius: .5rem;
  background: var(--ui-soft); font-size: 1rem; font-weight: 650; line-height: 1.5;
  text-align: center; overflow-wrap: anywhere;
}
.currency-option:hover, .currency-option[aria-pressed='true'] { border-color: var(--var-primary); background: var(--var-tint); }
.issuer-hint { margin-bottom: 1rem; color: var(--ui-muted); line-height: 1.5; }
</style>

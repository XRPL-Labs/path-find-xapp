<template>
  <Dialog :open="active" top-aligned labelledby="currency-dialog-title" @close="close">
    <header class="dialog-header">
      <button v-if="issuerSelect" type="button" class="icon-button" aria-label="Back to currencies" @click="issuerSelect = false">
        <fa :icon="['fas', 'arrow-left']" />
      </button>
      <h2 id="currency-dialog-title">{{ issuerSelect ? $xapp.currencyCodeFormat(selectedCurrency) : $t('xapp.headers.select_currency') }}</h2>
      <button type="button" class="icon-button" :aria-label="$t('xapp.button.close')" @click="close"><span aria-hidden="true">✕</span></button>
    </header>
    <p v-if="issuerSelect" class="issuer-hint">{{ $t('xapp.headers.select_issuer') }}</p>
    <label for="currency-filter" class="sr-only">{{ $t('xapp.input.filter_currency') }}</label>
    <input id="currency-filter" class="currency-filter" type="search" v-model="filter" :placeholder="$t('xapp.input.filter_currency')" autocomplete="off" autocapitalize="none" spellcheck="false" aria-controls="currency-options" />
    <div class="currency-results">
      <ul id="currency-options" class="currency-list" v-if="!issuerSelect">
        <li v-for="entry in filteredCurrencies" :key="entry.key">
          <button type="button" class="currency-option" :aria-label="entry.name" :aria-pressed="currency === entry.code" @click="setCurrency(entry.code)">
            <TokenIdentity :currency="entry.code" :issuer="entry.issuer" :issuer-label="entry.assets.length > 1 ? `${entry.assets.length} issuers` : ''" />
          </button>
        </li>
      </ul>
      <ul id="currency-options" class="currency-list" v-else>
        <li v-for="entry in filteredIssuers" :key="entry.issuer">
          <button type="button" class="currency-option" :aria-label="entry.asset.issuerName" :aria-pressed="currency === selectedCurrency && issuer === entry.issuer" @click="setIssuer({ currency: selectedCurrency, issuer: entry.issuer })"><TokenIdentity :currency="selectedCurrency" :issuer="entry.issuer" /></button>
        </li>
      </ul>
      <p v-if="issuerSelect ? !filteredIssuers.length : !filteredCurrencies.length" class="filter-empty" role="status">{{ $t('xapp.headers.no_matching_currencies') }}</p>
    </div>
  </Dialog>
</template>
<script>
import Dialog from './Dialog.vue'
import TokenIdentity from './TokenIdentity.vue'
import { assetOrderKey, matchesAssetFilter } from '@/utils/currency-picker.js'
export default {
  components: { Dialog, TokenIdentity },
  props: ['currency', 'issuer', 'lines'],
  emits: ['currencyChange', 'openChange'],
  data: () => ({ active: false, issuerSelect: false, selectedCurrency: '', filter: '' }),
  watch: { active(value) { this.$emit('openChange', value) } },
  computed: {
    nativeCurrency() { return this.$xapp.getNetwork() === 'XAHAU' ? 'XAH' : 'XRP' },
    issuers() { return this.accountTrustlines[this.selectedCurrency] || {} },
    curatedOrder() { return this.$assets.curated().order },
    currencyEntries() {
      const native = this.$assets.get(this.nativeCurrency)
      const entries = [{ key: 'native', code: this.nativeCurrency, issuer: null, name: native.name, assets: [native], rank: -1 }]
      for (const code of Object.keys(this.accountTrustlines)) {
        const assets = Object.keys(this.accountTrustlines[code]).map(issuer => this.$assets.get(code, issuer))
        entries.push({ key: code, code, issuer: this.singleIssuer(code), assets,
          name: assets.length === 1 ? assets[0].name : this.$xapp.currencyCodeFormat(code),
          rank: Math.min(...assets.map(asset => this.curatedOrder[assetOrderKey(code, asset.issuer)] ?? Infinity)) })
      }
      return entries.sort((a, b) => (a.rank - b.rank) || a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true }) || a.code.localeCompare(b.code))
    },
    filteredCurrencies() { return this.currencyEntries.filter(entry => matchesAssetFilter(this.filter, entry.assets)) },
    filteredIssuers() {
      return Object.keys(this.issuers).map(issuer => ({ issuer, asset: this.$assets.get(this.selectedCurrency, issuer), rank: this.curatedOrder[assetOrderKey(this.selectedCurrency, issuer)] ?? Infinity }))
        .filter(entry => matchesAssetFilter(this.filter, [entry.asset]))
        .sort((a, b) => (a.rank - b.rank) || a.asset.issuerName.localeCompare(b.asset.issuerName, 'en', { sensitivity: 'base' }) || a.issuer.localeCompare(b.issuer))
    },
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
    open(active) { this.issuerSelect = false; this.filter = ''; this.active = active },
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
    this.$assets.curated()
  },
  beforeUnmount() { this.$emitter.off('select', this.open) }
}
</script>
<style scoped>
.currency-list { display: grid; gap: .375rem; list-style: none; margin: 0; padding: 0; }
.currency-results { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.currency-filter { flex-shrink: 0; display: block; width: 100%; min-height: 2.75rem; margin-bottom: .75rem; padding: .5rem .75rem; border: 1px solid var(--ui-border); border-radius: .5rem; background: var(--ui-soft); color: var(--var-txt-color); font-size: 1rem; }
.currency-filter:focus { border-color: var(--var-primary); outline: 2px solid var(--var-primary); outline-offset: 1px; }
.currency-filter::placeholder { color: var(--ui-muted); }
.filter-empty { padding: 1rem .5rem; color: var(--ui-muted); font-size: .9375rem; line-height: 1.5; text-align: center; }
.currency-list li { min-width: 0; }
.currency-option {
  display: flex; align-items: center; width: 100%; min-height: 2.75rem;
  padding: .375rem .75rem; border: 1px solid var(--ui-border); border-radius: .5rem;
  background: var(--ui-soft); font-size: 1rem; font-weight: 650; line-height: 1.5;
  text-align: center; overflow-wrap: anywhere;
}
.currency-option:hover, .currency-option[aria-pressed='true'] { border-color: var(--var-primary); background: var(--var-tint); }
.issuer-hint { flex-shrink: 0; margin-bottom: 1rem; color: var(--ui-muted); line-height: 1.5; }
</style>

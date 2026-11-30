<template>
  <Select @currencyChange="setCurrency" @openChange="currencySelectorOpen = $event" :currency="currency" :issuer="issuer" :lines="destinationtrustlines" />
  <main class="container">
    <section class="account section" aria-labelledby="account-heading">
      <div class="section-heading">
        <h3 id="account-heading">My account</h3>
        <button type="button" class="btn btn-sm btn-secondary switch" @click="signin()"><fa :icon="['fas', 'retweet']" rotation="90" /> Switch account</button>
      </div>
      <div class="account-address number">
        <span class="dot" :class="{ online }" role="img" :aria-label="online ? 'Connected to ledger' : 'Connecting to ledger'"></span>
        <span>{{ account }}</span>
      </div>
    </section>

    <section v-if="$xapp.getAccountData() === null" class="section signin">
      <h3>{{ $t('xapp.headers.unactivated_account') }}</h3>
      <button type="button" @click="signin()" class="btn btn-block btn-primary">{{ $t('xapp.button.account_not_found_login_button') }}</button>
    </section>
    <section v-else-if="error === $t('xapp.error.max_trustlines')" class="section signin">
      <h3>{{ $t('xapp.headers.max_trustlines') }}</h3>
      <p>{{ error }}</p>
      <button type="button" @click="signin()" class="btn btn-block btn-primary">{{ $t('xapp.button.max_trustlines') }}</button>
    </section>
    <section v-else-if="!destination" class="section destination">
      <h3>{{ $t('xapp.headers.select_destination') }}</h3>
      <button type="button" @click="selectDestination()" class="btn btn-block btn-primary">{{ $t('xapp.button.select_destination') }}</button>
    </section>
    <section v-else class="section receive">
      <h3 id="destination-heading">{{ $t('xapp.headers.select_destination') }}</h3>
      <button type="button" @click="selectDestination()" id="destination-selector" :class="{ 'input-error': destinationError }" aria-labelledby="destination-heading destination-name destination-address">
        <span class="destination-avatar" aria-hidden="true">
          <img v-if="failedDestinationAvatar !== destination" :src="`https://xaman.app/avatar/${destination}_180_50.png`" alt="" referrerpolicy="no-referrer" @error="failedDestinationAvatar = destination" />
          <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></svg>
        </span>
        <span class="destination-details">
          <span id="destination-name">{{ destinationName || 'Account' }}</span>
          <span id="destination-address" class="number">{{ destination }}</span>
        </span>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <h3><label for="receive-quantity">{{ $t('xapp.headers.receive') }}</label></h3>
      <div class="input">
        <div class="input-label" :class="{ 'input-error': quantityInputValidator || quantityInputError }">
          <input id="receive-quantity" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" :placeholder="$t('xapp.input.quantity')" v-model="quantityInput" @keydown="prevent" @keydown.enter="$event.target.blur()" :aria-invalid="!!(quantityInputValidator || quantityInputError)" aria-describedby="receive-currency-name" />
          <button id="receive-currency" type="button" class="currency-label" :aria-label="$t('xapp.button.select_currency')" aria-haspopup="dialog" :aria-expanded="currencySelectorOpen" @click="$emitter.emit('select', true)">
            <TokenIdentity id="receive-currency-name" :currency="currency" :issuer="issuer" compact />
            <svg class="currency-chevron" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path :d="currencySelectorOpen ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'" /></svg>
          </button>
        </div>
      </div>
    </section>

    <div v-if="destination && $xapp.getAccountData() !== null && !fetching && (quantity <= 0 || quantity === null)" class="empty-state" role="status">
      <div class="alert">{{ $t('xapp.headers.no_input') }}</div>
    </div>
    <div v-else-if="fetching" class="searching"><Spinner /></div>
    <section class="offer-list" v-else-if="Object.keys(offers).length > 0" aria-labelledby="offers-heading">
      <h3 id="offers-heading">{{ $t('xapp.headers.offers') }}</h3>
      <div class="payment-card" v-for="(items, code) in offers" :key="code">
        <div class="listitem" v-if="code === $xapp.getCurrency()">
          <div class="labelvalue">
            <TokenIdentity :currency="$xapp.getCurrency()" compact>
              <span class="number offer-amount">{{ $xapp.currencyFormat(items.source_amount, code) }}</span>
            </TokenIdentity>
          </div>
          <button type="button" class="btn btn-primary btn-sm" @click="pay(items)">{{ $t('xapp.button.pay_now') }}</button>
        </div>
        <template v-else>
          <div class="listitem" v-for="(item, sourceIssuer) in items" :key="sourceIssuer">
            <div class="labelvalue">
              <TokenIdentity :currency="item.source_amount.currency" :issuer="offerIssuer(item)" compact>
                <span class="number offer-amount">{{ $xapp.currencyFormat(item.source_amount.value, item.source_amount.currency) }}</span>
              </TokenIdentity>
            </div>
            <button type="button" class="btn btn-primary btn-sm" @click="pay(item)">{{ $t('xapp.button.pay_now') }}</button>
          </div>
        </template>
      </div>
    </section>
    <div v-else-if="destination" class="empty-state" role="status"><div class="alert">{{ $t('xapp.headers.no_offers') }}</div></div>
  </main>
</template>

<script>
import Select from '@/components/Select.vue'
import Spinner from './Spinner.vue'
import TokenIdentity from './TokenIdentity.vue'
import { getOfferIssuer } from '@/utils/assets.js'

export default {
  name: 'Trade',
  props: ['data'],
  components: {Select, Spinner, TokenIdentity},
  data() {
    return {
      quantity: null,
      online: false,
      InputQuantity: null,
      quantityInputError: false,
      destination: null,
      destinationError: false,
      destinationName: 'Me',
      failedDestinationAvatar: null,
      currencySelectorOpen: false,
      issuer: null,
      currency: this.$xapp.getNetwork() === 'XAHAU' ? 'XAH' : 'XRP',
      destinationtrustlines: [],
      fetching: false,
      offers: {},
      index: 0,
      error: null,
      searchTimeout: null,
      connectionInterval: null
    }
  },
  computed: {
    quantityInputValidator() {
      if (this.quantity < 0) return true
    },
    account() {
      return this.$xapp.getAccount()
    },
    quantityInput: {
      get() {
        return this.InputQuantity
      },
      set(value) {
        if (this.quantityInputError) this.quantityInputError = false
        value = this.parseValue(value)
        if (value === null) {
          this.closePathFind()
          this.offers = {}
          this.InputQuantity = null
          this.fetching = false
          return (this.quantity = null)
        }
        if (parseFloat(value) === 0) {
          this.closePathFind()
          this.offers = {}
          this.fetching = false
        }
        this.InputQuantity = value.toString()
        value = parseFloat(value)

        if ((this.currency === 'XRP' && this.$xapp.getNetwork() === 'XRPL') || (this.currency === 'XAH' && this.$xapp.getNetwork() === 'XAHAU')) {
          value = Math.trunc(value * 1_000_000)
        }
        if (this.quantity !== value) {
          this.quantity = value
          if (this.quantity <= 0 || isNaN(this.quantity)) return
          this.fetching = true
          clearTimeout(this.searchTimeout)
          const self = this
          this.searchTimeout = setTimeout(() => self.onQuantityChange(), 250)
        }
      }
    }
  },
  methods: {
    offerIssuer(option) { return getOfferIssuer(option, this.issuer) },
    async checkTrustlines(account) {
      const account_lines = await this.$rippled.send({
        command: 'account_lines',
        account: account
      })
      if(account_lines?.lines?.length >= 88 && account_lines?.lines?.length) {
        this.error = this.$t('xapp.error.max_trustlines')
      }
    },
    async onQuantityChange() {
      const closing = this.closePathFind()
      const searchIndex = this.index
      await closing
      if (searchIndex !== this.index) return
      if (Number.isFinite(this.quantity) && this.quantity > 0) {
        await this.createPathFind()
      }
      if (searchIndex === this.index) this.fetching = false
    },
    parseValue(value) {
      if (value === '' || !value) return null
      value = String(value)
      if (value === ',' || value === '.') return '0.'
      value = value.replace(/,/g, '.')
      if (!/^\d*\.?\d*$/.test(value)) return this.InputQuantity
      return value
    },
    prevent(e) {
      if (e.metaKey || e.ctrlKey) return
      const input = e.target.value
      if (e.key === 'ArrowLeft') return
      if (e.key === 'ArrowRight') return
      if ((e.key === ',' || e.key === '.') && (input.includes('.') || input.includes(','))) return e.preventDefault()
      if (!/^[0-9]$/i.test(e.key)) {
        switch (e.key) {
          case 'Home':
          case 'End':
          case 'Shift':
          case 'Control':
          case 'Escape':
          case 'Alt':
          case 'Meta':
          case 'Tab':
          case 'Backspace':
          case 'Delete':
          case 'Enter':
          case '.':
          case ',':
          case 'ArrowLeft':
          case 'ArrowRight':
            break
          default:
            console.log(`Prevent key: ${e.key}`)
            return e.preventDefault()
        }
      }
    },
    async pay(path) {
      let inputError = false
      if (!Number.isFinite(this.quantity) || this.quantity <= 0) {
        this.quantityInputError = true
        inputError = true
      }
      if (inputError) {
        return
      } else {
        this.quantityInputError = false
      }
      this.$emitter.emit('busy', true)

      const payment = {
        TransactionType: 'Payment',
        Account: this.account,
        Destination: this.destination,
        SendMax: path.source_amount,
        Amount: ((this.currency === 'XRP' && this.$xapp.getNetwork() === 'XRPL') || (this.currency === 'XAH' && this.$xapp.getNetwork() === 'XAHAU')) ? this.quantity.toString() : {currency: this.currency, value: this.quantity.toString(), issuer: this.issuer},
        Paths: path.paths_computed,
        Flags: 131072
      }
      try {
        const res = await this.$xapp.signPayload({
          user_token: this.$xapp.ott,
          txjson: payment
        })
        const txid = res.response.txid
        this.$xapp.openTxViewer(txid, this.account)
        this.quantityInput = null
      } catch (e) {
        console.log(e.message)
        if (e.error !== false) {
          this.$emitter.emit('modal', {
            type: 'error',
            title: this.$t('xapp.error.modal_title'),
            text: this.$t('xapp.error.sign_offer_create'),
            buttonText: this.$t('xapp.button.close')
          })
        }
      }
      this.$emitter.emit('busy', false)
    },
    async selectDestination() {
      this.$emitter.emit('busy', true)
      this.destinationError = false

      try {
        const result = await this.$xapp.destinationSelect()
        this.destination = result.destination.address
        this.destinationName = result.destination.name

        this.closePathFind()
        this.offers = {}
        this.InputQuantity = null
        this.quantity = null
      } catch (e) {
        if (e.error !== false) {
          this.$emitter.emit('modal', {
            type: 'error',
            title: this.$t('xapp.error.modal_title'),
            text: this.$t('xapp.error.signin'),
            buttonText: this.$t('xapp.button.close')
          })
        }
        this.$emitter.emit('busy', false)
        return
      }

      try {
        const account_lines = await this.$rippled.send({
          command: 'account_lines',
          account: this.destination
        })
        this.destinationtrustlines = account_lines.lines
        // A selected token must be available at the new destination.
        if (this.issuer && !this.destinationtrustlines?.some(line => line.currency === this.currency && line.account === this.issuer)) {
          this.setCurrency({ currency: this.$xapp.getCurrency(), issuer: null })
        }

        if (account_lines.error === 'actNotFound') {
          this.destinationError = true
          this.$emitter.emit('modal', {
            type: 'error',
            title: this.$t('xapp.error.modal_title'),
            text: this.$t(`ledger.request_data_response_ws.${account_lines.error}`),
            buttonText: this.$t('xapp.button.close')
          })
        }
      } catch (e) {
        this.$emitter.emit('modal', {
          type: 'error',
          title: this.$t('xapp.error.modal_title'),
          text: this.$t('xapp.error.account_lines'),
          buttonText: this.$t('xapp.button.close')
        })
      }
      this.$emitter.emit('busy', false)
    },
    setCurrency(obj) {
      if (this.currency === obj.currency && this.issuer === obj.issuer) return
      this.closePathFind()
      this.offers = {}
      this.InputQuantity = null
      this.quantity = null
      clearTimeout(this.searchTimeout)
      this.fetching = false
      this.currency = obj.currency
      this.issuer = obj.issuer
    },
    async signin() {
      this.$emitter.emit('busy', true)
      try {
        const result = await this.$xapp.signPayload({
          user_token: this.$xapp.ott,
          txjson: {
            TransactionType: 'SignIn'
          }
        })
        const account = result.response.account
        if (this.$xapp.getAccount() === account) throw {msg: 'Same account', error: false}

        this.closePathFind()
        this.offers = {}
        this.InputQuantity = null
        this.quantity = null
        this.error = null

        await this.$rippled.send({
          command: 'unsubscribe',
          accounts: [this.$xapp.getAccount()]
        })
        await this.setAccountData(account)
        await this.checkTrustlines(account)
        await this.$rippled.send({
          command: 'subscribe',
          accounts: [account]
        })
      } catch (e) {
        if (e.error !== false) {
          this.$emitter.emit('modal', {
            type: 'error',
            title: this.$t('xapp.error.modal_title'),
            text: this.$t('xapp.error.signin'),
            buttonText: this.$t('xapp.button.close')
          })
        }
      }
      this.$emitter.emit('busy', false)
    },
    async setAccountData(account) {
      const account_info = await this.$rippled.send({
        command: 'account_info',
        account: account
      })
      if (account_info.error === 'actNotFound') {
        this.$xapp.setAccountData(null)
        return this.$xapp.setAccount(account)
      }
      this.$xapp.setAccount(account)

      const account_data = {
        account: this.$xapp.getAccount(),
        account_data: account_info.account_data
      }
      this.$xapp.setAccountData(account_data)
    },
    parsePathFindData(path) {
      (path.alternatives || []).filter(r => {
        // Strip empty arrays
        return Array.isArray(r?.paths_computed) && r.paths_computed.length > 0
      }).forEach((element) => {
        if (typeof element.source_amount === 'string' || typeof element.source_amount === 'number') {
          this.offers[this.$xapp.getNetwork() === 'XAHAU' ? 'XAH' : 'XRP'] = element
        } else {
          this.offers[element.source_amount.currency] ||= {}
          this.offers[element.source_amount.currency][element.source_amount.issuer] = element
        }
      })

    },
    onPathFindUpdate(path) {
      if (path.id === this.index) this.parsePathFindData(path)
    },
    async createPathFind() {
      const searchIndex = this.index
      this.offers = {}
      const amount = this.quantity.toString()
      let command = {}
      if ((this.currency === 'XRP' && this.$xapp.getNetwork() === 'XRPL') || (this.currency === 'XAH' && this.$xapp.getNetwork() === 'XAHAU')) {
        command = {
          id: this.index,
          command: 'path_find',
          subcommand: 'create',
          source_account: this.account,
          destination_account: this.destination,
          destination_amount: amount
        }
      } else {
        command = {
          id: this.index,
          command: 'path_find',
          subcommand: 'create',
          source_account: this.account,
          destination_account: this.destination,
          destination_amount: {
            value: amount,
            currency: this.currency,
            issuer: this.issuer
          }
        }
      }

      try {
        const res = await this.$rippled.send(command)
        if (searchIndex !== this.index) return
        if (res.error) throw res
        this.parsePathFindData(res.result || res)
      } catch (e) {
        if (searchIndex !== this.index) return
        console.log(e.message, JSON.stringify(command, null, 2), this.currency, this.$xapp.getNetwork())
        if(e.hasOwnProperty('error_code') && e.hasOwnProperty('error_message')) {
          return this.$emitter.emit('modal', {
            type: 'error',
            title: this.$t('xapp.error.modal_title'),
            text: `${this.$t('xapp.error.path_find')} (${e.error_message} ${e.error_code})`,
            buttonText: this.$t('xapp.button.close')
          })
        }
        this.$emitter.emit('modal', {
          type: 'error',
          title: this.$t('xapp.error.modal_title'),
          text: this.$t('xapp.error.path_find'),
          buttonText: this.$t('xapp.button.close')
        })
      }
    },
    async closePathFind() {
      clearTimeout(this.searchTimeout)
      this.index++
      await this.$rippled.send({command: 'path_find', subcommand: 'close'})
    }
  },
  async mounted() {
    this.$xapp.setAccount(this.account)
    this.destination = this.account
    try {
      const account_lines = await this.$rippled.send({ command: 'account_lines', account: this.destination })
      this.destinationtrustlines = account_lines.lines
    } catch (e) {}
    await this.checkTrustlines(this.destination)
    this.online = this.$rippled.getState().online
    this.connectionInterval = setInterval(() => {
      this.online = this.$rippled.getState().online
    }, 1000)
    this.$rippled.on('path', this.onPathFindUpdate)
  },
  beforeUnmount() {
    clearTimeout(this.searchTimeout)
    clearInterval(this.connectionInterval)
    this.$rippled.off('path', this.onPathFindUpdate)
    this.closePathFind()
  }
}
</script>

<style scoped>
.container { width: 100%; max-width: 42rem; margin: 0 auto; padding: 0 1.25rem max(1rem, env(safe-area-inset-bottom)); }
.section { padding: 1rem 0; border-bottom: 1px solid var(--ui-border); }
.section-heading { display: flex; align-items: center; justify-content: space-between; gap: .75rem; }
.section h3, .offer-list h3 { font-size: 1rem; font-weight: 650; line-height: 1.5; letter-spacing: -.015em; }
.account-address { display: flex; align-items: center; justify-content: center; gap: .625rem; padding: .5rem .75rem; margin-top: .5rem; border: 1px solid var(--ui-border); border-radius: .5rem; background: var(--ui-soft); font-size: .8125rem; line-height: 1.5; }
.account-address > span:last-child { min-width: 0; overflow-wrap: anywhere; }
.dot { width: .5rem; height: .5rem; flex-shrink: 0; background: var(--var-red); border-radius: 50%; }
.dot.online { background: var(--var-green); }
.signin, .destination { display: grid; gap: 1rem; }
.signin p { color: var(--ui-muted); line-height: 1.5; }
#destination-selector { display: flex; align-items: center; gap: .5rem; width: 100%; padding: .625rem .75rem; margin: .5rem 0 1rem; background: var(--var-bg-color); border: 1px solid var(--ui-border); border-radius: .5rem; text-align: left; transition: border-color 150ms ease; }
#destination-selector:hover { border-color: var(--var-primary); }
#destination-selector > svg { width: 1rem; height: 1rem; flex-shrink: 0; color: var(--ui-muted); }
.destination-avatar { display: flex; align-items: center; justify-content: center; width: 2rem; height: 2rem; flex: 0 0 2rem; border-radius: 50%; background: var(--ui-soft); overflow: hidden; }
.destination-avatar img { display: block; width: 100%; height: 100%; object-fit: cover; }
.destination-avatar svg { width: 1.5rem; height: 1.5rem; color: var(--ui-muted); }
.destination-details { display: grid; flex: 1 1 auto; gap: .25rem; min-width: 0; }
#destination-name { font-size: 1.125rem; font-weight: 650; overflow-wrap: anywhere; }
#destination-address { font-size: .75rem; color: var(--ui-muted); line-height: 1.6; overflow-wrap: anywhere; }
.input { margin-top: .5rem; }
.input-label { display: flex; align-items: center; gap: .75rem; min-width: 0; padding: .25rem .375rem .25rem .75rem; border: 1px solid var(--ui-border); border-radius: .5rem; transition: border-color 150ms ease, box-shadow 150ms ease; }
.input-label:focus-within { border-color: var(--var-primary); box-shadow: 0 0 0 3px rgba(48,82,255,.12); }
.input-label input { width: 100%; min-width: 0; flex: 1 1 3ch; padding: 0; border: 0; outline: 0; color: var(--var-txt-color); background: transparent; font-size: 1.5rem; font-weight: 600; font-variant-numeric: tabular-nums; line-height: 1.4; }
.input-label input::placeholder { color: var(--ui-muted); font-size: 1rem; font-weight: 400; }
.currency-label { display: flex; align-items: center; justify-content: flex-end; gap: .375rem; flex: 0 1 auto; max-width: 70%; min-width: 0; min-height: 2.75rem; padding: .375rem .5rem; border: 1px solid var(--ui-border); border-radius: .375rem; background: var(--ui-soft); font-size: .9375rem; font-weight: 650; line-height: 1.5; overflow-wrap: anywhere; }
.currency-label:hover { border-color: var(--var-primary); }
.currency-label > .token-identity { flex: 0 1 auto; }
.currency-chevron { flex: 0 0 auto; color: var(--ui-muted); }
.empty-state, .searching, .offer-list { padding-top: 1rem; }
.searching { padding-bottom: 1rem; }
.offer-list h3 { margin-bottom: .5rem; }
.payment-card { margin-top: .5rem; padding: .625rem .75rem; border: 1px solid var(--ui-border); border-radius: .5rem; background: var(--ui-soft); }
.listitem { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: .75rem; }
.listitem + .listitem { margin-top: .625rem; padding-top: .625rem; border-top: 1px solid var(--ui-border); }
.labelvalue { min-width: 0; }
.offer-amount { display: block; min-width: 0; color: var(--var-primary); font-size: 1rem; font-weight: 700; line-height: 1.5; overflow-wrap: anywhere; }
@media (max-width: 359px) {
  .container { padding-left: 1rem; padding-right: 1rem; }
  .switch { font-size: .8125rem; padding-left: .625rem; padding-right: .625rem; }
}
</style>

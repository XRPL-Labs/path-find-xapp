<template>
  <div id="view" :style="$xapp.themeStyles"
    @pointerdown.capture="receiveInteractionGuard.pointerDown"
    @pointerup.capture="receiveInteractionGuard.pointerEnd"
    @pointercancel.capture="receiveInteractionGuard.pointerEnd"
    @click.capture="receiveInteractionGuard.click"
    @focusin.capture="receiveInteractionGuard.focusIn"
    @focusout.capture="receiveInteractionGuard.focusOut">
    <SpinnerModal v-if="busy" />
    <Trade v-if="ready" :data="data" />
    <Modal />
    <Alert />
    <div v-if="error" class="column h-100">
      <div id="failed-start" class="column">
        <fa :icon="['fas', 'exclamation-circle']" />
        <p>{{ error }}</p>
        <button v-if="$t('xapp.error.get_ott_data') === error || $t('xapp.error.subscribe_to_account') === error" @click="initialize()" class="btn btn-primary">{{ $t('xapp.button.try_again') }}</button>
        <button v-else-if="$t('xapp.error.version') === error" @click="close()" class="btn btn-primary">{{ $t('xapp.button.close') }}</button>
      </div>
    </div>
  </div>
</template>

<script>
import Trade from '@/components/Trade.vue'
import SpinnerModal from '@/components/SpinnerModal.vue'
import Alert from '@/components/Alert.vue'
import Modal from '@/components/Modal.vue'
import { createInputBlurGuard } from '@/utils/input-blur-guard.js'

export default {
  name: 'App',
  components: {
    Trade,
    SpinnerModal,
    Alert,
    Modal
  },
  data() {
    return {
      data: {},
      busy: true,
      ready: false,
      error: '',
      receiveInteractionGuard: createInputBlurGuard()
    }
  },
  created() {
    this.$emitter.on('busy', (boolean) => {
      this.busy = boolean
    })
  },
  async mounted() {
    await this.initialize()
  },
  methods: {
    async initialize() {
      this.error = ''
      try {
        await this.getTokenData()
        await this.subscribe()
      } catch (error) {
        this.busy = false
        this.error = error
      }
    },
    close() {
      try {
        this.$xapp.closeXapp()
      } catch (e) {}
    },
    versionCheck(v1, v2) {
      var v1parts = v1.split('.')
      var v2parts = v2.split('.')

      // First, validate both numbers are true version numbers
      function validateParts(parts) {
        for (var i = 0; i < parts.length; ++i) {
          if (!/^\d+$/.test(parts[i])) {
            return false
          }
        }
        return true
      }
      if (!validateParts(v1parts) || !validateParts(v2parts)) {
        return NaN
      }

      for (var i = 0; i < v1parts.length; ++i) {
        if (v2parts.length === i) {
          return 1
        }

        if (v1parts[i] === v2parts[i]) {
          continue
        }
        if (Number(v1parts[i]) > Number(v2parts[i])) {
          return 1
        }
        return -1
      }

      if (v1parts.length != v2parts.length) {
        return -1
      }

      return 0
    },
    async setAccountData() {
      const account_info = await this.$rippled.send({
        command: 'account_info',
        account: this.$xapp.getAccount()
      })
      if (account_info.error === 'actNotFound') return this.$xapp.setAccountData(null)

      const account_data = {
        account: this.$xapp.getAccount(),
        account_data: account_info.account_data
      }
      this.$xapp.setAccountData(account_data)
    },
    async getTokenData() {
      this.busy = true
      try {
          this.data = await this.$xapp.getTokenData()
          this.$xapp.setAccount(this.data.account)
      } catch(e) {
          console.log(e)
          throw this.$t('xapp.error.get_ott_data')
      }
      if (this.versionCheck(this.data.version, '2.2.5') < 0) {
          throw this.$t('xapp.error.version')
      }
    },
    async subscribe() {
      this.busy = true
      try {
        this.$xapp.setCurrency((this?.data?.nodetype || '').match(/xahau/i) ? 'XAH' : 'XRP')
        this.$xapp.setNetwork((this?.data?.nodetype || '').match(/xahau/i) ? 'XAHAU' : 'XRPL')
        const url = this.data.nodewss
        await this.$rippled.connect(url, {maxConnectionAttempts: 5})
        await this.setAccountData()
        await this.$rippled.send({
          command: 'subscribe',
          accounts: [this.data.account]
        })

        this.$rippled.on('transaction', (tx) => {
          this.setAccountData()
          this.$xapp.onTransaction(tx)
        })

        this.busy = false
        this.ready = true
        this.error = false
      } catch (e) {
        console.log(e)
        throw this.$t('xapp.error.subscribe_to_account')
      }
    }
  }
}
</script>

<template>
  <Dialog :open="active" labelledby="message-dialog-title" @close="active = false">
    <div class="column">
      <h2 id="message-dialog-title">{{ header }}</h2>
      <p class="message">{{ msg }}</p>
      <button type="button" class="btn btn-primary" @click="active = false">{{ buttonText }}</button>
    </div>
  </Dialog>
</template>
<script>
import Dialog from './Dialog.vue'
export default {
  components: { Dialog },
  data: () => ({ active: false, header: '', msg: '', buttonText: '' }),
  methods: {
    show(options) {
      this.header = options.title
      this.msg = options.text
      this.buttonText = options.buttonText
      this.active = true
    }
  },
  mounted() { this.$emitter.on('modal', this.show) },
  beforeUnmount() { this.$emitter.off('modal', this.show) }
}
</script>
<style scoped>
h2 { font-size: 1.25rem; }
.message { color: var(--ui-muted); line-height: 1.6; overflow-wrap: anywhere; }
</style>

<template>
  <div v-if="open" class="dialog-overlay" @click.self="$emit('close')">
    <section ref="panel" class="dialog-panel" role="dialog" aria-modal="true" :aria-labelledby="labelledby" tabindex="-1" @keydown="onKeydown">
      <slot />
    </section>
  </div>
</template>
<script>
export default {
  props: { open: Boolean, labelledby: String },
  emits: ['close'],
  data: () => ({ previousFocus: null, previousOverflow: '' }),
  watch: {
    open: {
      immediate: true,
      async handler(open) {
        if (open) {
          this.previousFocus = document.activeElement
          this.previousOverflow = document.body.style.overflow
          document.body.style.overflow = 'hidden'
          await this.$nextTick()
          if (this.open) (this.$refs.panel.querySelector('button') || this.$refs.panel).focus()
        } else { this.restoreFocus() }
      }
    }
  },
  beforeUnmount() { if (this.open) this.restoreFocus() },
  methods: {
    restoreFocus() {
      if (!this.previousFocus) return
      document.body.style.overflow = this.previousOverflow
      this.previousFocus.focus?.()
      this.previousFocus = null
    },
    onKeydown(event) {
      if (event.key === 'Escape') this.$emit('close')
      if (event.key !== 'Tab') return
      const buttons = [...this.$refs.panel.querySelectorAll('button:not(:disabled), [href], input, [tabindex="0"]')]
      const first = buttons[0]
      const last = buttons[buttons.length - 1]
      if (!first) return event.preventDefault()
      if (event.shiftKey && [first, this.$refs.panel].includes(document.activeElement)) {
        event.preventDefault(); last.focus()
      } else if (!event.shiftKey && [last, this.$refs.panel].includes(document.activeElement)) {
        event.preventDefault(); first.focus()
      }
    }
  }
}
</script>

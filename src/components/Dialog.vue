<template>
  <div v-if="open" class="dialog-overlay" :class="{ 'dialog-overlay-top': topAligned }" :style="viewportStyle" @click.self="$emit('close')">
    <section ref="panel" class="dialog-panel" role="dialog" aria-modal="true" :aria-labelledby="labelledby" tabindex="-1" @keydown="onKeydown">
      <slot />
    </section>
  </div>
</template>
<script>
export default {
  props: { open: Boolean, labelledby: String, topAligned: Boolean },
  emits: ['close'],
  data: () => ({ previousFocus: null, previousOverflow: '', viewportTop: 0, viewportHeight: 0 }),
  computed: {
    viewportStyle() {
      return this.topAligned ? { top: `${this.viewportTop}px`, height: `${this.viewportHeight}px`, bottom: 'auto' } : null
    }
  },
  watch: {
    open: {
      immediate: true,
      async handler(open) {
        if (open) {
          this.previousFocus = document.activeElement
          this.previousOverflow = document.body.style.overflow
          document.body.style.overflow = 'hidden'
          if (this.topAligned) this.trackViewport()
          await this.$nextTick()
          if (this.open) (this.$refs.panel.querySelector('button') || this.$refs.panel).focus()
        } else { this.stopTrackingViewport(); this.restoreFocus() }
      }
    }
  },
  beforeUnmount() { this.stopTrackingViewport(); if (this.open) this.restoreFocus() },
  methods: {
    updateViewport() {
      // Mobile keyboards can shrink/pan the visual viewport without resizing the page.
      this.viewportTop = window.visualViewport?.offsetTop || 0
      this.viewportHeight = window.visualViewport?.height || window.innerHeight
    },
    trackViewport() {
      this.updateViewport()
      window.addEventListener('resize', this.updateViewport)
      window.visualViewport?.addEventListener('resize', this.updateViewport)
      window.visualViewport?.addEventListener('scroll', this.updateViewport)
    },
    stopTrackingViewport() {
      window.removeEventListener('resize', this.updateViewport)
      window.visualViewport?.removeEventListener('resize', this.updateViewport)
      window.visualViewport?.removeEventListener('scroll', this.updateViewport)
    },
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

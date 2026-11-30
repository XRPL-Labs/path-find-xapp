// Consume the complete dismissal gesture before allowing another UI action.
// iOS can deliver its click after the keyboard changes the viewport.
export function createInputBlurGuard({ now = () => performance.now(), activeElement = () => document.activeElement, delay = 100 } = {}) {
  let blockedUntil = 0
  let consumeGesture = false
  const isInput = element => element?.id === 'receive-quantity'
  function stop(event) {
    if (event.cancelable) event.preventDefault()
    event.stopImmediatePropagation()
  }
  function blur(event, input) {
    consumeGesture = true
    blockedUntil = now() + delay
    stop(event)
    input.blur()
  }
  return {
    pointerDown(event) {
      if (now() < blockedUntil) {
        consumeGesture = true
        stop(event)
        return
      }
      consumeGesture = false
      const input = activeElement()
      if (isInput(input) && event.target !== input) blur(event, input)
    },
    pointerEnd(event) {
      if (consumeGesture) {
        blockedUntil = now() + delay
        stop(event)
      }
    },
    click(event) {
      // A keyboard activation after the cooldown is a new intentional action,
      // even if the browser omitted the cancelled pointer gesture's click.
      if (event.detail === 0 && now() >= blockedUntil) consumeGesture = false
      if (consumeGesture || now() < blockedUntil) {
        consumeGesture = false
        stop(event)
        return
      }
      const input = activeElement()
      if (isInput(input) && event.target !== input) blur(event, input)
    },
    focusIn(event) {
      if (isInput(event.target) && now() < blockedUntil) {
        event.target.blur()
        stop(event)
      }
    },
    focusOut(event) {
      if (isInput(event.target)) blockedUntil = now() + delay
    }
  }
}

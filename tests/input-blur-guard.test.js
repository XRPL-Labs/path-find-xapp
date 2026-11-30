import { expect, it, vi } from 'vitest'
import { createInputBlurGuard } from '../src/utils/input-blur-guard.js'

function setup() {
  let time = 0
  let active
  const input = { id: 'receive-quantity', blur: vi.fn(() => { active = null }) }
  active = input
  const guard = createInputBlurGuard({ now: () => time, activeElement: () => active })
  const event = target => ({ target, cancelable: true, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() })
  return { guard, input, event, at: value => { time = value }, focus: () => { active = input } }
}

it('leaves taps inside the focused amount input alone', () => {
  const { guard, input, event } = setup()
  const tap = event(input)
  guard.pointerDown(tap)
  expect(input.blur).not.toHaveBeenCalled()
  expect(tap.preventDefault).not.toHaveBeenCalled()
})
it('outside taps only blur and consume the complete gesture including a delayed click', () => {
  const { guard, input, event, at } = setup()
  const tap = event({ id: 'receive-currency' })
  guard.pointerDown(tap)
  expect(input.blur).toHaveBeenCalledOnce()
  expect(tap.preventDefault).toHaveBeenCalledOnce()
  expect(tap.stopImmediatePropagation).toHaveBeenCalledOnce()
  at(500)
  guard.pointerEnd(tap)
  at(1000)
  const click = event(tap.target)
  guard.click(click)
  expect(click.preventDefault).toHaveBeenCalledOnce()
})
it('blocks rapid taps for 100 ms, including an attempt to reopen the keyboard', () => {
  const { guard, input, event, at } = setup()
  const outside = event({})
  guard.pointerDown(outside)
  guard.pointerEnd(outside)
  guard.click(outside)
  at(99)
  const rapid = event(input)
  guard.pointerDown(rapid)
  expect(rapid.preventDefault).toHaveBeenCalledOnce()
})
it('allows a new intentional action after 100 ms', () => {
  const { guard, event, at } = setup()
  const outside = event({})
  guard.pointerDown(outside)
  guard.pointerEnd(outside)
  guard.click(outside)
  at(100)
  const next = event({ id: 'receive-currency' })
  guard.pointerDown(next)
  guard.click(next)
  expect(next.preventDefault).not.toHaveBeenCalled()
})
it('does not swallow the next intentional gesture if the browser omitted the dismissal click', () => {
  const { guard, event, at } = setup()
  const outside = event({})
  guard.pointerDown(outside)
  guard.pointerEnd(outside)
  at(101)
  const next = event({})
  guard.pointerDown(next)
  guard.click(next)
  expect(next.preventDefault).not.toHaveBeenCalled()
})
it('forces accidental refocus during the lock back to blur', () => {
  const { guard, input, event, at, focus } = setup()
  guard.pointerDown(event({}))
  at(50)
  focus()
  guard.focusIn(event(input))
  expect(input.blur).toHaveBeenCalledTimes(2)
})
it('applies the lock when the input blurs using Done or keyboard navigation', () => {
  const { guard, input, event, at } = setup()
  input.blur()
  guard.focusOut(event(input))
  at(99)
  const next = event({})
  guard.click(next)
  expect(next.preventDefault).toHaveBeenCalledOnce()
})
it('allows keyboard activation after the cooldown when a cancelled click was omitted', () => {
  const { guard, event, at } = setup()
  const outside = event({})
  guard.pointerDown(outside)
  guard.pointerEnd(outside)
  at(101)
  const keyboard = { ...event({}), detail: 0 }
  guard.click(keyboard)
  expect(keyboard.preventDefault).not.toHaveBeenCalled()
})

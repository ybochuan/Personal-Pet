import assert from 'node:assert/strict'
import { test } from 'node:test'
import { animateSettingsPanel } from '../src/settings-motion.ts'

function settingsPanel(reduced = false) {
  const animations = []
  const window = {
    matchMedia(query) {
      assert.equal(query, '(prefers-reduced-motion: reduce)')
      return { matches: reduced }
    },
  }
  let opacity = ''
  const element = Object.assign(new EventTarget(), {
    ownerDocument: { defaultView: window },
    style: {
      get opacity() { return opacity },
      set opacity(value) { opacity = String(value) },
    },
    animate(frames, options) {
      const animation = {
        frames,
        options,
        cancels: 0,
        playState: 'running',
        cancel() { this.cancels++; this.playState = 'idle' },
        finished: Promise.resolve(),
      }
      animations.push(animation)
      return animation
    },
  })
  return { element, animations }
}

test('settings panel uses opacity only, without loops or a persistent style', () => {
  const { element, animations } = settingsPanel()
  const cancel = animateSettingsPanel(element)
  assert.equal(animations.length, 1)
  const [animation] = animations
  assert.deepEqual(animation.frames, { opacity: [0.86, 1] })
  assert.equal(animation.options.duration, 140)
  assert.equal(animation.options.iterations, 1)
  cancel()
  cancel()
  assert.equal(animation.cancels, 1)
  assert.equal(element.style.opacity, '')
})

test('same-element rapid switches do not leave intersecting runs or allow stale cleanup', () => {
  const { element, animations } = settingsPanel()
  const oldCancel = animateSettingsPanel(element)
  const cancel = animateSettingsPanel(element)
  assert.equal(animations.length, 2)
  assert.equal(animations[0].cancels, 1)
  oldCancel()
  assert.equal(animations[1].cancels, 0)
  cancel()
  assert.equal(animations[1].cancels, 1)
})

test('settings animation is optional in reduced motion or without WAAPI', () => {
  const { element, animations } = settingsPanel(true)
  animateSettingsPanel(null)()
  animateSettingsPanel(element)()
  assert.equal(animations.length, 0)
  const missing = settingsPanel().element
  delete missing.animate
  animateSettingsPanel(missing)()
})

test('natural completion immediately restores the original inline opacity', () => {
  const { element, animations } = settingsPanel()
  element.style.opacity = '0.9'
  const cancel = animateSettingsPanel(element)
  animations[0].onfinish()
  assert.equal(element.style.opacity, '0.9')
  cancel()
  assert.equal(animations[0].cancels, 1)
})

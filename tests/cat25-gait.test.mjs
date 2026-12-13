import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cat25Locomotion } from '../src/cat25-gait.ts'

const modes = ['walk', 'turn', 'stop', 'look']
const at = (mode, t) => cat25Locomotion(mode, t, 1)

test('two full gait cycles match dock travel, with four leg swings readable at 12 Hz', () => {
  const swings = []
  for (let frame = 0; frame < 12; frame++) {
    const t = Math.min(frame / (12 * .88), 1)
    const { phase, stride } = at('walk', t)
    const distance = t * t * (3 - 2 * t)
    assert.ok(Math.abs(phase - ((.05 + 2 * distance) % 1)) < 1e-10)
    const leg = phase > .6 ? 'far' : phase > .1 && phase < .5 ? 'near' : null
    if (stride > .5 && leg && leg !== swings.at(-1)) swings.push(leg)
  }
  assert.deepEqual(swings, ['near', 'far', 'near', 'far'])
  assert.equal(at('walk', 0).weight, 0)
  assert.ok(at('walk', .06).gaze > at('walk', .06).stride)
  assert.equal(at('walk', .5).weight, 1)
  assert.equal(at('walk', .5).stride, 1)
  assert.ok(at('walk', .85).stride < at('walk', .75).stride)
  assert.equal(at('walk', 1).weight, 0)
  assert.equal(at('walk', 1).settle, 1)
})

test('turn changes facing only when the side view is fully hidden and pads are planted', () => {
  assert.equal(at('turn', 0).direction, 1)
  assert.equal(at('turn', 1).direction, -1)
  assert.equal(at('turn', 0).weight, 1)
  assert.equal(at('turn', 1).weight, 1)
  for (const t of [.46, .49, .5, .51, .54]) {
    assert.equal(at('turn', t).weight, 0)
    assert.equal(at('turn', t).stride, 0)
  }
  assert.ok(at('turn', .28).gaze < 0)
  assert.ok(at('turn', .28).lean > at('turn', .28).gaze)
})

test('a braking step lands before recovery; head search leads the body without foot motion', () => {
  const stop = t => at('stop', t)
  assert.ok(stop(0).stride > stop(.4).stride)
  assert.equal(stop(.72).stride, 0)
  assert.ok(stop(.72).settle < stop(1).settle)
  assert.ok(stop(.48).lean < 0)
  assert.equal(stop(1).lean, 0)
  assert.equal(stop(1).weight, 0)
  const look = t => at('look', t)
  assert.ok(look(.1).gaze > look(.1).lean && look(.24).lean > 0)
  assert.ok(look(.43).blink > .8)
  assert.ok(look(.66).gaze < 0 && look(.66).lean < 0)
  for (const t of [0, .13, .27, .43, .66, .83, 1]) assert.equal(look(t).stride, 0)
  assert.equal(look(1).gaze, 0)
})

test('all poses mirror across screen space, remain bounded, and reduced motion is static', () => {
  for (const mode of modes) {
    for (let i = 0; i <= 880; i++) {
      const t = i / 880
      const a = at(mode, t), b = cat25Locomotion(mode, t, -1)
      assert.equal(a.direction, -b.direction)
      for (const k of ['gaze', 'lean']) {
        assert.equal(a[k] + b[k], 0)
        assert.ok(Math.abs(a[k]) <= 1)
      }
      for (const k of ['phase', 'stride', 'weight', 'settle', 'blink']) {
        assert.equal(a[k], b[k])
        assert.ok(a[k] >= 0 && a[k] <= 1)
      }
      assert.ok(a.phase < 1)
    }
    for (const t of [-2, 0, .25, .45, .51, .9, 1, 3, NaN, Infinity]) {
      const reduced = cat25Locomotion(mode, t, 1, true)
      assert.deepEqual(reduced, cat25Locomotion(mode, 1, 1, true))
      assert.equal(reduced.stride + reduced.blink + Math.abs(reduced.lean), 0)
    }
    assert.deepEqual(at(mode, -1), at(mode, 0))
    assert.deepEqual(at(mode, 3), at(mode, 1))
    assert.deepEqual(at(mode, NaN), at(mode, 1))
  }
})

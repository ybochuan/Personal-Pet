import test from 'node:test'
import assert from 'node:assert/strict'

test('generated prop texture loads once, stays in its own tile, and restores canvas state', async () => {
  const api = await import('../src/cat25-prop-material.ts')
  const calls = []
  const ctx = {
    globalAlpha: 0.5, globalCompositeOperation: 'source-over',
    save() { calls.push('save'); this.saved = [this.globalAlpha, this.globalCompositeOperation] },
    clip() { calls.push('clip') },
    drawImage(...args) { calls.push([this.globalAlpha, this.globalCompositeOperation, ...args.slice(1)]) },
    restore() { calls.push('restore'); [this.globalAlpha, this.globalCompositeOperation] = this.saved },
  }
  api.paintPropMaterial(ctx, 'paper', 2, 3, 40, 50)
  assert.deepEqual(calls, [])
  let loads = 0
  globalThis.Image = class {
    naturalWidth = 512
    naturalHeight = 512
    set src(url) { assert.match(url, /cat25-materials\.webp$/); loads++; queueMicrotask(() => this.onload()) }
  }
  try {
    const ready = api.preloadPropMaterials('/assets/cat25-materials.webp')
    assert.equal(api.preloadPropMaterials(), ready)
    assert.equal(await ready, true)
    assert.equal(loads, 1)
    api.paintPropMaterial(ctx, 'scales', 2, 3, 40, 50)
    assert.deepEqual(calls, ['save', 'clip', [0.23, 'soft-light', 256, 128, 128, 128, 2, 3, 40, 50], 'restore'])
    api.paintPropMaterial(ctx, 'scales', 2, 3, -4, 50)
    assert.equal(calls.length, 4)
    assert.equal(ctx.globalAlpha, 0.5)
    assert.equal(ctx.globalCompositeOperation, 'source-over')
  } finally { delete globalThis.Image }
})

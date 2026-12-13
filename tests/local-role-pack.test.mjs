import test from 'node:test'
import assert from 'node:assert/strict'
import {
  validateLocalRoleManifest, assertLocalRoleSheet, localRoleFrame, localRoleLayout,
} from '../src/local-role-pack.ts'

function fixture() {
  return {
    version: 1, name: '本地角色', frameWidth: 96, frameHeight: 120, columns: 3, rows: 2,
    anchorX: 48, anchorY: 116,
    clips: {
      idle: {start: 0, count: 2, fps: 4, loop: true},
      tap: {start: 2, count: 4, fps: 10, loop: false},
    },
  }
}

test('a validated local sheet cannot be redirected or mutated after validation', () => {
  const raw = fixture()
  const pack = validateLocalRoleManifest(raw)
  assert.deepEqual(pack, raw)
  raw.clips.tap.start = 9
  assert.equal(pack.clips.tap.start, 2)
  assert.ok(Object.isFrozen(pack.clips.tap))
  assert.ok(Object.isFrozen(pack.clips) && Object.isFrozen(pack))
  assert.doesNotThrow(() => assertLocalRoleSheet(pack, 288, 240))
  for (const size of [[287,240], [288,241], [0,0]]) {
    assert.throws(() => assertLocalRoleSheet(pack, ...size))
  }
  const single = fixture()
  delete single.name
  single.columns = single.rows = 1
  single.clips = { idle: {start: 0, count: 1, fps: 1, loop: false} }
  assert.doesNotThrow(() => validateLocalRoleManifest(single))
})

test('malformed manifests, external paths, unbounded grids and invalid anchors are rejected', () => {
  for (const input of [null, [], 'invalid', 1, true]) {
    assert.throws(() => validateLocalRoleManifest(input))
  }
  for (const patch of [
    {version: 2}, {name: 'x'.repeat(65)}, {name:'\u202ehello'}, {name:' '},
    {url: 'https://example.invalid/sheet.webp'}, {src:'../sheet.webp'},
    {frameWidth: 1366}, {frameHeight: 2049}, {columns: 0}, {rows: 1.5},
    {columns: 65, rows: 64, frameWidth: 1, frameHeight: 1, anchorX: 0, anchorY: 1},
    {anchorX: -1}, {anchorX: 97}, {anchorY: 121}, {anchorY: NaN}, {clips:{}},
    {clips:{...fixture().clips, arbitrary: fixture().clips.idle}},
    {clips:{...fixture().clips, constructor: fixture().clips.idle}},
  ]) {
    assert.throws(() => validateLocalRoleManifest({...fixture(), ...patch}))
  }
})

test('a clip must contain only a bounded row-major range, speed and loop flag', () => {
  for (const patch of [
    {start:-1}, {start:3}, {count:0}, {count:2.5}, {count:5}, {fps:0},
    {fps:31}, {fps:'12'}, {fps:Infinity}, {loop: 1}, {command:'run'},
  ]) {
    const raw = fixture()
    Object.assign(raw.clips.tap, patch)
    assert.throws(() => validateLocalRoleManifest(raw))
  }
})

test('frame clock advances across rows, holds a one-shot to its boundary and loops idle', () => {
  const model = validateLocalRoleManifest(fixture())
  for (const [cue,ms,x,y,ended] of [
    ['tap',0,192,0,false], ['tap',99,192,0,false], ['tap',100,0,120,false],
    ['tap',399,192,120,false], ['tap',400,192,120,true],
    ['idle',250,96,0,false], ['idle',500,0,0,false],
    ['rain',750,96,0,false], ['constructor',250,96,0,false],
  ]) {
    const frame = localRoleFrame(model,cue,ms)
    assert.deepEqual([frame.x,frame.y,frame.ended], [x,y,ended])
  }
})

test('the same foot pivot fits the entire sheet, including off-centre anchors under motion', () => {
  for (const [anchorX,anchorY] of [[48,116],[48,120],[0,0],[96,70],[7,90]]) {
    const model = validateLocalRoleManifest({...fixture(),anchorX,anchorY})
    const {x,y,width,height} = localRoleLayout(model)
    assert.ok(width > 0 && height > 0)
    assert.ok(Math.abs(width/height - 0.8) < 1e-8)
    assert.ok(Math.abs(x + anchorX*width/96 - 81) < 1e-8)
    assert.ok(Math.abs(y + anchorY*height/120 - 142) < 1e-8)
    for (const dx of [x-81, x+width-81]) for (const dy of [y-142,y+height-142]) {
      for (const angle of [-Math.PI/60,0,Math.PI/60]) {
        const px = 81 + 1.02*(dx*Math.cos(angle)-dy*Math.sin(angle))
        const py = 142 + 1.02*(dy*Math.cos(angle)+dx*Math.sin(angle))
        assert.ok(px>=.02*width && px<=162-.02*width)
        assert.ok(py>=.02*height && py<=162-.02*height)
      }
    }
  }
})

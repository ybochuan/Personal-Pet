import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './fixture-host.mjs'
import previews from '../src/trust-previews.json' with {type:'json'}

test('preview follows native channels, cancellation and completion release the preview',async t=>{
 const x=fixture()
 await x.start()
 t.after(async()=>{
  await x.dispose()
  assert.deepEqual(x.forbidden,[])
  assert.deepEqual(x.errors,[])
  assert.equal(x.pending(),0)
 })
 const find=id=>x.find(n=>n.props['data-trust-preview']===id)
 for(const [key,data] of Object.entries(previews)){
  await x.click(find(key))
  await x.tick(110)
  assert.equal(find(key).props['aria-pressed'],true)
  const frame=x.frames.at(-1)
  assert.equal(frame.pupilScale,data.signals.pupilScale,key)
  if(data.phase==='calm')assert.equal(frame.earFold,data.signals.earFold,key)
 }
 await x.tick(3100)
 assert.equal(find('wary').props['aria-pressed'],false)
 await x.click(find('early'))
 await x.hide(true)
 assert.equal(find('early').props['aria-pressed'],false)
})

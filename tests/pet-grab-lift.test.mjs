import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {grabFrame} from '../src/pet-grab.ts'

const read=file=>readFileSync(new URL('../src/vendor/kurocat/'+file,import.meta.url),'utf8')
const window={}
for(const file of ['spec.js','renderer.js'])runInNewContext(read(file),{window,atob,TextEncoder})
const {KuroSpec,KuroRenderer}=window
const gradient=()=>({addColorStop(){}})
function draw(skin,pose){
 // Use the shipped renderer, not just the outgoing pose fields.
 const ctx=new Proxy({canvas:{width:360,height:320},globalAlpha:1,measureText:()=>({width:12}),
  createLinearGradient:gradient,createRadialGradient:gradient},
  {get:(obj,key)=>key in obj?obj[key]:()=>{}})
 return KuroRenderer.drawScene(ctx,skin,{...KuroRenderer.createDefaultState(),...pose},
   {hideDesk:true,whiteOutline:true,eyeScale:1.14})
}
for(const id of ['black','shorthair'])test(id+': a held cat lifts its hips and hangs below the head',()=>{
 const skin=KuroSpec.resolveSkin(JSON.parse(read(id+'.kurocat')))
 const resting=draw(skin,{})
 const held=draw(skin,grabFrame('held',400,1,false))
 assert.ok(resting.headCenter.y-held.headCenter.y>32)
 assert.ok(held.seatY<resting.seatY-10)
 assert.ok(held.seatY-held.headCenter.y>112)
 assert.ok(held.decoAnchors.tailTip.origin.y>held.seatY+30)
 const late=draw(skin,grabFrame('held',950,1,false))
 assert.notEqual(held.decoAnchors.tailTip.origin.x,late.decoAnchors.tailTip.origin.x)
})
test('pickup is opaque immediately, sways with the throw and disengages on release',()=>{
 for(const side of [-1,1]){
  const held=age=>grabFrame('held',age,side,false)
  assert.ok(held(0).scruffDrag>=.22)
  assert.ok(held(135).scruffSwing*side>.15)
  assert.ok(Math.abs(held(900).scruffSwing)<Math.abs(held(135).scruffSwing))
  assert.deepEqual(grabFrame('held',0,side,true),grabFrame('held',1800,side,true))
  for(const phase of ['flick','land'])assert.equal(grabFrame(phase,0,side,false).scruffDrag,0)
 }
})

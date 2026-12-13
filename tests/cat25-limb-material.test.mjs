import {drawCat25Side} from '../src/cat25-side.ts'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const source=(f)=>readFileSync(new URL('../src/vendor/kurocat/'+f,import.meta.url),'utf8')
const window={}
for(const file of ['spec.js','renderer.js'])runInNewContext(source(file),{window,atob,TextEncoder})
const {KuroRenderer:api,KuroSpec:spec}=window
const black=spec.resolveSkin(JSON.parse(source('black.kurocat')))
const shorthair=spec.resolveSkin(JSON.parse(source('shorthair.kurocat')))
function canvas(){
 const ops=[],stack=[]
 const shade=()=>({addColorStop(){}})
 const ctx=new Proxy({canvas:{width:360,height:320},globalAlpha:1,
  createLinearGradient:shade,createRadialGradient:shade,
  save(){stack.push(1)},restore(){assert.ok(stack.pop())}},{
  get:(o,k)=>k in o?o[k]:(...args)=>{ops.push([k,...args])}
 })
 return {ctx,ops,stack}
}
test('sit, reach, retract, keyboard and scruff use the shared limb material for all visible paws',()=>{
 for(const pose of [{},...([.18,.5,1,.5,.18,0].map(t=>({leftPaw:{x:164-86*t,y:235+18*t},leftPawActive:t>0,cat25MouseReach:t>0}))),
   {rightPaw:{x:217,y:255},rightPawActive:true},{scruffDrag:1,scruffSwing:.15}]){
  const {ctx,stack}=canvas(),paints=[]
  const draw=(kind)=>(scope,...p)=>{assert.equal(scope,ctx);assert.ok(p.every(Number.isFinite));paints.push([kind,...p]);return '#fff'}
  api.drawScene(ctx,black,{...api.createDefaultState(),...pose,cat25Coat:true},
    {whiteOutline:true,hideDesk:true,limbMaterial:{fur:draw('fur'),sock:draw('sock'),edge:'#322827',crease:'#695650'}})
  assert.ok(paints.filter(([k])=>k==='fur').length>=2,JSON.stringify(pose))
  assert.equal(paints.filter(([k])=>k==='sock').length,4,JSON.stringify(pose))
  assert.equal(stack.length,0)
 }
})
test('non-black skins do not use the black limb material',()=>{
 const {ctx}=canvas(),reject=()=>assert.fail('changed another skin')
 api.drawScene(ctx,shorthair,{...api.createDefaultState(),cat25Coat:true},
   {hideDesk:true,limbMaterial:{fur:reject,sock:reject}})
})

test('near and far paws share an ivory gradient instead of a flat grey overlay',()=>{
 const {ctx}=canvas(),gradients=[]
 ctx.createRadialGradient=(...args)=>{
  const stops=[];gradients.push(stops)
  return {addColorStop(at,color){stops.push([at,color])}}
 }
 for(const direction of [-1,1]){
  gradients.length=0
  drawCat25Side(ctx,{direction,view:1,phase:.2,stride:.8,settle:0,blink:0,gaze:0,lean:0})
  const front=gradients.filter(stops=>stops[0]?.[1]==='#fffdf7')
  const far=gradients.filter(stops=>stops[0]?.[1]==='#fff8ef')
  assert.equal(front.length,2)
  assert.equal(far.length,2)
  assert.ok([...front,...far].every(stops=>stops.length===4))
 }
})

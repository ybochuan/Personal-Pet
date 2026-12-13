import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import test from 'node:test'
import assert from 'node:assert/strict'
import {windowEdgeFrame} from '../src/window-edge-acting.ts'
import {drawWindowTopGrip} from '../src/edge-character-pose.ts'
import {blendMotionLayer} from '../src/motion-layer.ts'
const read=name=>readFileSync(new URL('../src/vendor/kurocat/'+name,import.meta.url),'utf8')
const window={}
for(const name of ['spec.js','renderer.js'])runInNewContext(read(name),{window,atob,TextEncoder})
const renderer=window.KuroRenderer
const skin=window.KuroSpec.resolveSkin(JSON.parse(read('black.kurocat')))

function inspect(frame,tail=0){
 const traces=[],clips=[],tips=[]
 let depth=0
 const gradient=()=>({addColorStop(){}})
 const ctx=new Proxy({canvas:{width:360,height:320},globalAlpha:1,
  measureText:()=>({width:12}),createLinearGradient:gradient,createRadialGradient:gradient,
  save:()=>depth++,restore:()=>depth--,rect:(...v)=>clips.push(v),
  bezierCurveTo:(...v)=>traces.push(v),
 },{get:(o,k)=>k in o?o[k]:()=>{}})
 const base={...renderer.createDefaultState(),tailPhase:tail,cat25Coat:true}
 const state=frame?blendMotionLayer(base,frame.cat,frame.weight):base
 const anchor=renderer.drawScene(ctx,skin,state,{hideDesk:true,whiteOutline:true,eyeScale:1.14})
 ctx.translate=(x,y)=>tips.push([x,y])
 if(frame)drawWindowTopGrip(ctx,frame)
 assert.equal(depth,0)
 return {traces,clips,tips,x:anchor.headCenter.x,y:anchor.headCenter.y+(frame?.rigOffsetY??0)}
}

test('top grip draws no curling tail, body, or old paws, while the ordinary tail still moves',()=>{
 assert.notDeepEqual(inspect(null,0).traces,inspect(null,2.4).traces)
 for(const side of ['left','right'])for(const ms of [0,230,660,1400,2450]){
   const frame=windowEdgeFrame({kind:'top',side,contact:{u:.51,v:.76}},ms)
   const a=inspect(frame,0),b=inspect(frame,2.4)
   assert.deepEqual(a.traces,b.traces,'tail motion must not affect the window pose')
   assert.ok(a.clips.some(([x,y,w,h])=>x===0&&y===0&&w===360&&h+frame.rigOffsetY===.76*320))
 }
})
test('from the first frame the face stays above its two anchored paws, including edge supports and still mode',()=>{
 for(const still of [false,true])for(const u of [.4,.51,.62])for(const y of [225,248,272]){
  for(const ms of [0,70,195,355,650,1380,1960,2480,15920]){
   const a=inspect(windowEdgeFrame({kind:'top',side:'left',contact:{u,v:y/320}},ms,still))
   assert.deepEqual(a.tips,[[u*360-22,y],[u*360+22,y]])
   assert.ok(Math.abs(a.x-u*360)<5)
   assert.ok(y-a.y>=22&&y-a.y<38,'no eye clipping or disconnected chin')
  }
 }
})

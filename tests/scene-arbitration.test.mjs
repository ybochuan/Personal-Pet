// Run with node --test. Compile the actual Vue SFC and mount it into a
// deterministic canvas host. No WebView, timers, native events, or screenshots.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {runInNewContext} from 'node:vm'

const root=resolve(process.env.PET_QA_ROOT??fileURLToPath(new URL('../',import.meta.url)))
const require=createRequire(join(root,'package.json'))
const {compileScript,parse}=require('vue/compiler-sfc')
const {createRenderer,h,shallowReactive,nextTick}=require('vue')
const filename=join(root,'src/KuroCanvas.vue')
const {descriptor,errors}=parse(readFileSync(filename,'utf8'),{filename})
assert.deepEqual(errors,[])
const component=compileScript(descriptor,{id:'pet-arbitration',inlineTemplate:true})
const code=require('esbuild').buildSync({
 stdin:{contents:component.content,loader:'ts',resolveDir:join(root,'src')},
 format:'cjs',platform:'node',bundle:true,write:false,external:['vue'],
 loader:{'.kurocat':'text'},
}).outputFiles[0].text

const noop=()=>{}
const ops={get(o,k){return k in o?o[k]:noop}}
const gradient=()=>({addColorStop:noop})
function canvasNode(){
 const el={dataset:{},width:0,height:0}
 const ctx=new Proxy({canvas:el,globalAlpha:1,measureText:()=>({width:25}),
   createLinearGradient:gradient,createRadialGradient:gradient},ops)
 el.getContext=()=>ctx
 return el
}

function mount(patch={},opts={}){
 let now=1000,key=0,canvas,last
 const raf=new Map(),receipts=[],occasions=[]
 const reduced={matches:!!opts.reduced,addEventListener:noop,removeEventListener:noop}
 const window={devicePixelRatio:opts.dpr??1,matchMedia:()=>reduced}
 const document={hidden:false,createElement:canvasNode}
 const module={exports:{}}
 runInNewContext(code,{module,require,window,document,performance:{now:()=>now},
   requestAnimationFrame:fn=>{raf.set(++key,fn);return key},
   cancelAnimationFrame:id=>raf.delete(id),
   Path2D:class{constructor(){return new Proxy({},ops)}},Image:class{},atob,TextEncoder})
 // Observe the actual final rig at the draw boundary; leave real drawing, motion,
 // physics, skin resolution, Vue watchers and the component's event logic intact.
 const draw=window.KuroRenderer.drawScene
 window.KuroRenderer.drawScene=(ctx,skin,rig,desk)=>{
   const anchor=draw(ctx,skin,rig,desk)
   last={rig:structuredClone(rig),desk,anchor,main:ctx.canvas===canvas}
   return anchor
 }
 const props=shallowReactive({pose:'idle',x:0,y:0,skin:'black',cueRun:1,
   quiet:false,paused:false,eco:false,...patch,
   onTrustReceipt:(...args)=>receipts.push(args),onOccasionShown:event=>occasions.push(event.id)})
 const renderer=createRenderer({
   createElement:()=>canvas=canvasNode(),insert:noop,remove:noop,patchProp:noop,
   parentNode:noop,nextSibling:noop,setScopeId:noop,
 })
 const app=renderer.createApp({render:()=>h(module.exports.default,{...props})})
 app.mount({})
 async function advance(change={},frames=1){
   Object.assign(props,change)
   await nextTick()
   for(let n=0;n<frames;n++){
     now+=40
     const batch=[...raf.values()]
     raf.clear()
     for(const draw of batch)draw(now)
     await nextTick()
   }
 }
 return {canvas,document,receipts,occasions,advance,get last(){return last},
   get now(){return now},get queued(){return raf.size},stop(){app.unmount();assert.equal(raf.size,0)}}
}

const approach={
 trustSnapshot:{enabled:true,paused:false,phase:'calm',tier:'close',signals:{earFold:.13,pupilScale:1}},
 trustIntent:{kind:'approach',id:'sample',epoch:4,started:760},
}
const edge={event:{kind:'perch',side:'right',contact:{u:.70,v:.625}},started:260}
const foreground={event:{window:'move',side:'left',cue:null},started:440}
const typing={keyActive:true,nativeTyping:true,eventCue:'typing',pose:'type',keySerial:5}
const occasion={id:'holiday-new-year',source:'live',key:'a',started:720,phase:'day'}
const weatherScene={id:'light-rain',code:61,isDay:true,intensity:'light',serial:1,origin:'live',duration:3600}
const grab={phase:'held',started:790,direction:1}

test('trust receipts require a visible actual frame and stay single-shot',async()=>{
 const p=mount(approach)
 assert.ok(p.last.rig.bodyShiftX>0)
 await p.advance({},8)
 assert.deepEqual(p.receipts,[['intent','sample']])
 p.stop()
})

test('perch owns the screen contact instead of foreground and trust; typing then owns the paws',async()=>{
 for(const [skin,dpr] of [['black',1],['shorthair',1.5],['black',2]]){
   const p=mount({...approach,skin,windowCue:foreground,physicalEdgeCue:edge},{dpr})
   assert.equal(p.canvas.dataset.windowStage,'perch')
   assert.ok(Math.abs(p.last.rig.rightPaw.x-252)<.01)
   assert.ok(Math.abs(p.last.rig.rightPaw.y-200)<.01)
   await p.advance(typing)
   assert.equal(p.last.desk.hideKeyboard,false)
   assert.equal(p.canvas.dataset.windowStage,undefined)
   assert.equal(p.canvas.width,360*dpr)
   assert.equal(p.canvas.height,320*dpr)
   assert.deepEqual(p.receipts,[])
   p.stop()
 }
})

test('a held cat owns both paws, not the keyboard, window or trust layer',()=>{
 const p=mount({...approach,...typing,grab,windowCue:foreground,physicalEdgeCue:edge})
 assert.equal(p.canvas.dataset.grabStage,'held')
 assert.equal(p.last.desk.hideDesk,true)
 assert.ok(p.last.rig.leftPaw.y<225&&p.last.rig.rightPaw.y<225)
 assert.equal(p.canvas.dataset.windowStage,undefined)
 assert.deepEqual(p.receipts,[])
 p.stop()
})

for(const [name,competing] of [['weather',{weatherScene}],['occasion',{occasion}]]){
 test(name+' cannot replace a held cat or consume a display receipt',async()=>{
   const p=mount({...approach,...competing,grab})
   await p.advance({},5)
   assert.equal(p.canvas.dataset.grabStage,'held')
   assert.equal(p.last.main,true)
   assert.deepEqual(p.occasions,[])
   assert.deepEqual(p.receipts,[])
   p.stop()
 })
 test(name+' covers the old window without leaving stale visible stages',async()=>{
   const p=mount({...approach,windowCue:foreground})
   assert.ok(p.canvas.dataset.windowStage)
   await p.advance({windowCue:undefined,...competing},6)
   assert.equal(p.last.main,false)
   assert.equal(p.canvas.dataset.windowStage,undefined)
   assert.deepEqual(p.receipts,[])
   if(name==='occasion')assert.deepEqual(p.occasions,[occasion.id])
   p.stop()
 })
}

test('care theatre acknowledges a completed action, not hidden or grabbed frames',async()=>{
 const care={cue:'pounce',pose:'pounce',trustCare:{kind:'play',id:71}}
 for(const block of ['none','hidden','grab']){
   const p=mount({...care,windowCue:foreground})
   await p.advance({},22)
   assert.deepEqual(p.receipts,[])
   p.document.hidden=block==='hidden'
   await p.advance(block==='grab'?{grab:{...grab,started:p.now}}:{},28)
   assert.deepEqual(p.receipts,block==='none'?[['care',71]]:[],block)
   p.stop()
 }
})

test('reduced motion freezes one representative frame; quiet cancels scene signals',async()=>{
 const p=mount({...approach,windowCue:foreground},{reduced:true,dpr:2})
 assert.ok(p.canvas.dataset.windowStage)
 assert.equal(p.queued,0)
 await p.advance({quiet:true,windowCue:undefined},3)
 assert.equal(p.canvas.dataset.windowStage,undefined)
 assert.equal(p.last.desk.hideDesk,true)
 assert.deepEqual(p.receipts,[])
 assert.equal(p.queued,0)
 assert.deepEqual([p.canvas.width,p.canvas.height],[720,640])
 p.stop()
})

test('pausing cancels RAF and clears stage labels without replaying the prior scene',async()=>{
 for(const [name,props] of [['grabStage',{grab}],['windowStage',{windowCue:foreground}],['occasion',{occasion}]]){
   const p=mount(props)
   assert.ok(p.canvas.dataset[name],name)
   await p.advance({paused:true})
   assert.equal(p.queued,0)
   assert.equal(p.canvas.dataset[name],undefined)
   await p.advance({paused:false,grab:undefined,windowCue:undefined,occasion:undefined})
   assert.equal(p.canvas.dataset[name],undefined)
   assert.deepEqual(p.receipts,[])
   p.stop()
 }
})

test('the just-released mouse must not cover a direct petting response',()=>{
 const pointer={start:360,at:420,x:.23,y:-.14,buttons:0,
   left:{down:360,up:420},right:{down:-Infinity,up:-Infinity}}
 const mouse=mount({pointer})
 assert.equal(mouse.last.desk.hideMouse,false)
 mouse.stop()
 // 580ms after releasing the left button: the short affectionate bow is at
 // its apex, but the native pointer prop otherwise remains for 1450ms.
 const p=mount({pointer,trustSnapshot:approach.trustSnapshot,trustTouch:{started:420,delayMs:220}})
 assert.ok(p.last.rig.petHead>.2,'pointer tail replaced the petting pose')
 assert.ok(p.last.rig.bodyShiftX>2)
 assert.deepEqual(p.receipts,[])
 p.stop()
})

test('an expired approach is not replayed after grab, keyboard, and window contact yield to idle',async()=>{
 const intent={...approach.trustIntent,id:'interrupted',started:1000}
 const p=mount({...approach,...typing,grab,trustIntent:intent})
 await p.advance({},4)
 assert.equal(p.canvas.dataset.grabStage,'held')
 await p.advance({grab:undefined},4)
 assert.equal(p.last.desk.hideKeyboard,false)
 await p.advance({keyActive:false,nativeTyping:false,eventCue:undefined,pose:'idle',physicalEdgeCue:{...edge,started:p.now-740}},7)
 assert.ok(p.canvas.dataset.windowStage)
 await p.advance({physicalEdgeCue:undefined},8)
 assert.deepEqual(p.receipts,[])
 await p.advance({trustIntent:{...intent,started:p.now,id:'fresh'}},10)
 assert.deepEqual(p.receipts,[['intent','fresh']])
 p.stop()
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseWindowCue,windowDurationMs,windowFrame,drawWindowProp} from '../src/window-choreography.ts'

const sample=(window,side='left',cue='site-changed')=>({window,side,cue})
const categories=['site-changed','office-word','office-excel','office-slides','typing','thinking','messenger','search','explorer']
const nearby=['move','resize','maximize','restore']
const finite=['activate',...nearby,'ambient','close']

test('only known anonymous native window events are accepted; clearing is never closing',()=>{
 for(const kind of ['activate',...nearby,'fullscreen','clear']){
  const signal=sample(kind,null,null)
  assert.deepEqual(parseWindowCue(signal),signal)
 }
 for(const cue of categories)assert.deepEqual(parseWindowCue(sample('activate',null,cue)),sample('activate',null,cue))
 for(const invalid of [null,{},[],sample('close'),sample('ambient'),sample(null),sample('move','top'),sample('activate',null,'__proto__'),
   sample('activate',null,'not-a-category'),{...sample('resize'),title:'unexpected'}])assert.equal(parseWindowCue(invalid),null)
 assert.equal(windowFrame(sample('clear'),0),null)
 for(const kind of nearby)assert.equal(windowFrame(sample(kind,null),600),null)
})

test('glance precedes the badge, which the near paw touches then puts away',()=>{
 const frame=ms=>windowFrame(sample('activate'),ms)
 assert.ok(frame(180).cat.eyeGazeX<-.5)
 assert.equal(frame(180).prop?.alpha??0,0)
 const tap=frame(790)
 assert.ok(tap.prop.alpha>.9 && tap.cat.leftPawActive)
 assert.ok(Math.hypot(tap.cat.leftPaw.x-tap.prop.x,tap.cat.leftPaw.y-tap.prop.y)<37)
 assert.equal(frame(1680).cat.leftPawActive,false)
 assert.equal(frame(1680).prop?.alpha??0,0)
})

test('nearby drag uses mirrored two-step sidestep, return and recenter; resize has a smaller brace',()=>{
 const frame=(kind,ms,side='left')=>windowFrame(sample(kind,side),ms).cat
 const left=frame('move',620),right=frame('move',620,'right')
 assert.ok(left.eyeGazeX<0 && left.bodyShiftX>14 && right.eyeGazeX>0)
 assert.equal(left.bodyShiftX,-right.bodyShiftX)
 assert.ok(frame('move',300).rightPaw.y<frame('move',300).leftPaw.y)
 assert.ok(frame('move',560).rightPaw.y>frame('move',560).leftPaw.y)
 assert.ok(frame('move',1480).bodyShiftX<left.bodyShiftX/2)
 assert.ok(Math.abs(frame('move',1790).bodyShiftX)<.1)
 assert.ok(frame('resize',620).bodyShiftX<left.bodyShiftX)
 assert.ok(frame('resize',620).leftPawActive)
 assert.ok(frame('maximize',620).headOffsetY>0 && frame('restore',620).headOffsetY<0)
})

test('quiet sustained work has distinct category cues without implying task completion',()=>{
 const frames=categories.map(cue=>windowFrame(sample('ambient',null,cue),1320))
 assert.equal(new Set(frames.map(f=>f.prop.kind)).size,categories.length)
 assert.ok(new Set(frames.map(f=>f.cat.headPitch)).size>=4)
 assert.ok(frames.every(f=>Math.abs(f.cat.bodyShiftX)<=6))
 assert.equal(windowFrame(sample('ambient',null,null),400),null)
 assert.equal(windowFrame(sample('ambient',null,'answer-ready'),400),null)
 const close=t=>windowFrame(sample('close'),t)
 assert.ok(close(720).prop.x>close(230).prop.x)
 assert.ok(close(720).prop.y>close(230).prop.y)
 assert.equal(close(1420).prop?.alpha??0,0)
})

test('fullscreen rests without a prop or repeated antics until cleared',()=>{
 const cue=sample('fullscreen',null,null)
 assert.equal(windowDurationMs(cue),Infinity)
 const rest=windowFrame(cue,3000)
 assert.ok(rest.cat.lieIntensity>.65 && rest.cat.sleepiness>.6)
 assert.equal(rest.prop,null)
 assert.deepEqual(rest,windowFrame(cue,3_600_000))
})

test('one reduced-motion still per cue; the real timeout still wins',()=>{
 for(const kind of [...finite,'fullscreen']){
  const cue=sample(kind)
  const first=windowFrame(cue,0,true)
  assert.ok(first)
  assert.deepEqual(first,windowFrame(cue,1200,true))
  assert.equal(first.cat.bodyShiftX,0)
  for(const ms of [-1,NaN,Infinity,windowDurationMs(cue)])assert.equal(windowFrame(cue,ms,true),null)
 }
})

test('frames use only existing Kuro pose keys and preserve the desktop scale',async()=>{
 globalThis.window={}
 await import('../src/vendor/kurocat/spec.js')
 await import('../src/vendor/kurocat/renderer.js')
 const defaults=window.KuroRenderer.createDefaultState()
 for(const kind of finite)for(const side of ['left','right'])for(let ms=0;ms<windowDurationMs(sample(kind));ms+=37){
  const {cat,prop}=windowFrame(sample(kind,side),ms)
  assert.ok(!('bodySquash' in cat))
  for(const [key,value] of Object.entries(cat)){
   assert.ok(Object.hasOwn(defaults,key),key)
   if(typeof value==='object')assert.ok(value.x>=50 && value.x<=310 && value.y>=140 && value.y<=260)
   if(typeof value==='number')assert.ok(Number.isFinite(value))
  }
  assert.ok(Math.abs(cat.headYaw)<=1 && Math.abs(cat.eyeGazeX)<=1 && Math.abs(cat.bodyShiftX)<=24)
  if(prop)assert.ok(prop.x>=40 && prop.x<=320 && prop.y>=145 && prop.y<=278 && prop.alpha>=0 && prop.alpha<=1)
 }
})

test('badge painting stays in the local 360 × 320 rig and restores canvas state',()=>{
 for(const cue of categories){
  let depth=0,ink=0
  const c=new Proxy({canvas:{width:720,height:640},globalAlpha:1,
   save(){depth++},restore(){depth--},setTransform(...args){assert.deepEqual(args,[2,0,0,2,0,0])},
   fill(){ink++},stroke(){ink++}}, {get:(obj,key)=>obj[key]??(()=>{})})
  drawWindowProp(c,windowFrame(sample('ambient','right',cue),1200))
  assert.ok(ink>=2)
  assert.equal(depth,0)
 }
})

test('native fullscreen and clear packets remain valid when accompanied by the legacy clear cue',()=>{
 const frame={window:'fullscreen',cue:'context-clear',side:null}
 assert.equal(parseWindowCue(frame)?.window,'fullscreen')
 assert.equal(parseWindowCue({...frame,window:'clear'})?.window,'clear')
 assert.equal(parseWindowCue({...frame,window:'move',side:'right'}),null)
})

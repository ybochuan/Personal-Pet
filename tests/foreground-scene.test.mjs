import {test} from 'node:test'
import {strict as a} from 'node:assert'
import {demoEventPlans,eventPose} from '../src/kuro-motion.ts'
import {foregroundScene,contextInterval,pendingForegroundFresh} from '../src/foreground-scene.ts'

const fresh={allowed:true,ageMs:0,idleMs:1000}
const scene=(id,overrides={})=>foregroundScene(id,demoEventPlans,{...fresh,...overrides})

test('native categories name the cause, keep the original choreography and do not claim user actions',()=>{
 for(const [id,pose,ms,line] of [
  ['site-changed','notice',2850,'前台 · 浏览器'],
  ['thinking','focus',3950,'前台 · 智能助手'],
  ['typing','type',2850,'前台 · 编辑器'],
  ['search','focus',3100,'前台 · 知识库'],
 ]){
  a.deepEqual(scene(id),{id,pose,ms,line})
 }
 a.ok(eventPose(scene('site-changed').id,.7).yaw<-.6)
 a.ok(eventPose(scene('typing').id,.4).paw>.5)
 a.ok(eventPose(scene('thinking').id,.7).tilt>.2)
 a.ok(eventPose(scene('search').id,.4).paw>.45)
})
test('native playback rejects other manual IDs, inherited keys, objects and missing responses',()=>{
 for(const id of ['click','copy','paste','download','save','file-opened','answer-ready','app-switch',
  'task.running','task.finished','task.failed','toString','__proto__','constructor','editor','',
  null,undefined,42,true,['search'],{toString(){throw Error('must not coerce')}}]){
   a.equal(scene(id),null)
 }
})
test('an interrupted request or a response older than one ordinary sample cannot be replayed',()=>{
 a.equal(contextInterval(false),1800)
 a.equal(contextInterval(true),4600)
 a.equal(scene('typing',{allowed:false}),null)
 for(const ageMs of [-1,NaN,Infinity,1800,4600])a.equal(scene('search',{ageMs}),null)
 a.equal(scene('search',{ageMs:1799}).id,'search')
 a.equal(scene('typing').id,'typing')
})
test('a complete scene must fit before drowsiness; duration is specific to the chosen action',()=>{
 a.equal(scene('thinking',{idleMs:176049}).id,'thinking')
 a.equal(scene('thinking',{idleMs:176050}),null)
 a.equal(scene('typing',{idleMs:176050}).id,'typing')
 for(const idleMs of [-1,NaN,Infinity,177150,180000,480000])a.equal(scene('typing',{idleMs}),null)
})

test('new discrete foreground cues retain different props and a single short playback window',()=>{
 for(const id of ['office-word','office-excel','office-slides','messenger','explorer']){
  a.equal(scene(id).id,id)
  a.ok(demoEventPlans[id].prop)
 }
 a.equal(new Set(['office-word','office-excel','office-slides','messenger','explorer'].map(id=>demoEventPlans[id].prop)).size,5)
 a.equal(pendingForegroundFresh(10,6509),true)
 a.equal(pendingForegroundFresh(10,6510),false)
 a.equal(pendingForegroundFresh(10,9),false)
})

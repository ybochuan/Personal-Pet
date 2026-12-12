import {test} from 'node:test'
import {strict as a} from 'node:assert'
import {createAmbientContextCue} from '../src/ambient-context-cue.ts'
import {foregroundScene} from '../src/foreground-scene.ts'
import {demoEventPlans} from '../src/kuro-motion.ts'

function setup(cue='office-word') {
  const gate=createAmbientContextCue()
  const sample=(now,idleMs=100,flags={})=>gate.sample({cue,enabled:true,now,idleMs,...flags})
  const use=(start=0)=>{
    for(let t=start;t<=start+18000;t+=3000)a.equal(sample(t),null)
  }
  return {gate,sample,use}
}

test('uses an existing foreground choreography only on a short pause after sustained activity',()=>{
  for(const cue of ['site-changed','thinking','typing','search','office-word','office-excel','office-slides','messenger','explorer']){
    const {sample,use}=setup(cue)
    use()
    a.equal(sample(19500,2500),null)
    a.equal(sample(21000,1900),null)
    const id=sample(24000,4900)
    a.equal(id,cue)
    a.equal(foregroundScene(id,demoEventPlans,{allowed:true,ageMs:0,idleMs:4900}).id,cue)
    a.equal(sample(24000,4900),null)
  }
})

test('the clock alone, an isolated click, a long pause or continuous input never causes playback',()=>{
  const {sample}=setup()
  for(let t=0;t<=150000;t+=3000)a.equal(sample(t,t),null)
  a.equal(sample(153000,2500),null)
  for(let t=156000;t<=300000;t+=3000)a.equal(sample(t,10),null)
  a.equal(sample(310000,10010),null)
})

test('invalid samples, loss of consent or foreground, and long sampling gaps drop the observation',()=>{
  for(const flags of [{enabled:false},{enabled:undefined},{hidden:true},{quiet:true},{fullscreen:true},
      {cue:null},{cue:'context-clear'},{cue:'toString'},{cue:'office-excel'},{cue:'click'},
      {now:NaN},{idleMs:-1},{idleMs:Infinity},{now:500},{now:48000}]){
    const {sample,use}=setup()
    use()
    a.equal(sample(21000,3100,flags),null)
    a.equal(sample(24000,6100),null)
  }
})

test('typing or another scene consumes the opportunity rather than queuing it',()=>{
  for(const flags of [{typing:true},{busy:true}]){
    const {sample,use}=setup()
    use()
    a.equal(sample(21000,3100,flags),null)
    a.equal(sample(24000,6100),null)
    a.equal(sample(27000,300),null)
    a.equal(sample(30000,3300),'office-word')
  }
})

test('scene interruptions and actual play enforce 120s across resets, no catching up from prior activity',()=>{
  for(const interrupt of [true,false]){
    const {gate,sample,use}=setup()
    use()
    if(interrupt)gate.interrupt(21000)
    else a.equal(sample(21000,3100),'office-word')
    gate.reset()
    for(let t=24000;t<141000;t+=3000)a.equal(sample(t,t%6000?3100:100),null)
    a.equal(sample(141000,3100),null)
    a.equal(sample(144000,0),null)
    a.equal(sample(147000,3000),'office-word')
  }
})

test('a long idle interval between sparse polls does not count as sustained use',()=>{
  const {sample}=setup()
  for(const [t,idle] of [[0,0],[4600,4600],[9200,200],[13800,4800],[18400,0],[23000,4600]]) {
    a.equal(sample(t,idle),null)
  }
})

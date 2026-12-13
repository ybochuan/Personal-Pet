import test from 'node:test'
import {windowEdgeFrame} from '../src/window-edge-acting.ts'
import {cat25Locomotion} from '../src/cat25-gait.ts'
import assert from 'node:assert/strict'
import {trustSide,trustFace,trustRender,trustTouchDelay,trustTouchAt,retreatBegin,retreatFrame} from '../src/trust-visual.ts'

const base = Object.freeze({
  earFold:0, pupilScale:1, tailPhase:12, headYaw:0, bodyShiftX:0, blinkProgress:0,
  bodySquash:1, leftPawActive:false, rightPawActive:false, time:456,
})
const snapshot = {
  enabled:true, paused:false, phase:'calm', tier:'accepted',
  signals:{earFold:.23,pupilScale:1.05,tailSpeed:.85,orientation:.05,rhythm:.95,delayMs:380},
}
const draw = (now,opts={},s=snapshot) => trustRender(base,s,{now,dt:.05,direction:1,...opts})
const intent = (kind,started=0) => ({kind,started})
const almost = (actual,want) => assert.ok(Math.abs(actual-want)<1e-8,actual+' != '+want)

test('off, preempted and locked inputs never start a new action',()=>{
  for(const s of [null,undefined,{...snapshot,enabled:false}])
    assert.equal(trustRender(base,s,{now:400,dt:.05,intent:intent('probe')}),base)
  assert.equal(draw(190,{retreat:{started:0},blocked:true}),base)
  const paused={...snapshot,paused:true}
  assert.deepEqual(draw(380,{retreat:{started:0}},paused),draw(380,{},paused))
  assert.equal(draw(380,{},paused).earFold,.23)
  assert.equal(draw(380,{intent:intent('neutral')},null),base)
  assert.ok(draw(380,{intent:intent('neutral')},{enabled:false,paused:false}).bodyShiftX>0)
})

test('only tail increment changes; bounded signals never resize or retime canvas',()=>{
  const p=draw(120)
  almost(p.tailPhase,12+.15*(.85-1))
  assert.equal(p.pupilScale,1.05)
  assert.equal(p.earFold,.23)
  const y=draw(120,{direction:-1})
  assert.ok(p.headYaw>0 && y.headYaw<0)
  const bad=draw(200,{}, {...snapshot,signals:{earFold:12,pupilScale:16,tailSpeed:-2,orientation:-7,rhythm:Infinity}})
  assert.ok(bad.earFold<=1 && bad.pupilScale<=1.55 && bad.tailPhase>=11.85)
  assert.ok(bad.headYaw>=-1 && bad.headYaw<=1 && Math.abs(bad.bodyShiftX)<8)
  assert.equal(bad.time,456)
  assert.equal(bad.bodySquash,1)
  assert.equal(base.tailPhase,12)
})

test('touch: first draw confirms without affection, ear bridge is strictly above 800, stale timers expire',()=>{
  assert.deepEqual(['wary','observing','accepted','close','attached'].map(tier=>
    trustTouchDelay({enabled:true,tier,phase:'calm'})), [1050,700,380,220,140])
  assert.equal(trustTouchDelay({enabled:true,tier:'wary',phase:'early'}),1200)
  assert.equal(trustTouchDelay({enabled:true,tier:'accepted',phase:'repair',progress:.5}),428)
  assert.equal(trustTouchDelay({...snapshot,phase:'startled'}),0)
  assert.equal(trustTouchDelay({...snapshot,signals:{delayMs:1}}),80)
  assert.equal(trustTouchDelay({...snapshot,signals:{delayMs:1600}}),1200)
  assert.ok(trustTouchAt(0,1200).confirm>0)
  assert.ok(trustTouchAt(65,1200).confirm>0)
  assert.equal(trustTouchAt(499,1200).bridge,0)
  assert.equal(trustTouchAt(500,800).bridge,0)
  assert.ok(trustTouchAt(500,801).bridge>0)
  assert.equal(trustTouchAt(379,380).ready,false)
  assert.equal(trustTouchAt(380,380).ready,true)
  assert.equal(trustTouchAt(1200,1200).ready,true)
  assert.equal(trustTouchAt(1201,1200).ready,false)
  const tap=draw(30,{touch:{started:0,delayMs:1100}})
  assert.ok(Math.abs(tap.earTwitch)>0 && !tap.petHead)
  assert.ok(Math.abs(draw(510,{touch:{started:0,delayMs:1100}}).earTwitch)>0)
})

test('quiet milestones and bottom relaxation differ without active motion',()=>{
  const a=draw(460,{intent:intent('glance')})
  const b=draw(460,{intent:intent('blink')})
  const c=draw(460,{intent:intent('tilt')})
  assert.ok(a.earTwitch>0 && a.blinkProgress===0)
  assert.ok(b.blinkProgress>.5 && !b.headTilt)
  assert.ok(c.blinkProgress>.5 && c.headTilt>.06)
  assert.equal(c.bodyShiftX,0)
  const bottom={...snapshot,tier:'wary',signals:{earFold:.65}}
  const fold=ms=>draw(ms,{intent:intent('bottom')},bottom).earFold
  almost(fold(0),.65); almost(fold(300),.60); almost(fold(2300),.60)
  assert.ok(fold(2550)>.60 && fold(2550)<.65)
  almost(fold(2800),.65)
})

test('probe/lean and withdrawal are canvas-local, transient and mutually exclusive',()=>{
  const probe={intent:intent('probe'),catWidth:100}
  almost(draw(410,probe).bodyShiftX,3)
  almost(draw(410,{...probe,direction:-1}).bodyShiftX,-3)
  assert.equal(draw(900,probe).bodyShiftX,0)
  assert.equal(draw(410,{...probe,reduced:true}).bodyShiftX,0)
  const startled={...snapshot,phase:'startled',signals:{earFold:1,orientation:-1}}
  const retreat=draw(200,{...probe,retreat:{started:0}},startled)
  assert.ok(retreat.bodyShiftX<=-4 && retreat.bodyShiftX>=-8)
  assert.ok(retreat.headYaw<0 && !retreat.petHead)
  assert.equal(retreat.bodySquash,1)
  const lean=draw(490,{intent:intent('lean')},{...snapshot,tier:'attached'})
  assert.ok(lean.bodyShiftX>3 && lean.bodyShiftX<8)
  const defended=draw(490,{intent:intent('lean')},startled)
  assert.ok(defended.bodyShiftX<=0 && !defended.petHead)
})

const key={epoch:9,episodeId:2,retreatId:'r',groupId:'source'}
const start = (before=base)=>retreatBegin({...key,started:0,direction:1,catWidth:100},before)
const step = (prev,now,more={})=>retreatFrame(prev,{
  ...key,now,visible:true,painted:true,unobscured:true,bodyShiftX:-4,earFold:0,...more,
})

test('a command or two draws are not evidence; third draw at 150ms acknowledges exactly once',()=>{
  let t=start()
  for (const ms of [0,100]) {
    const {next,receipt}=step(t,ms)
    assert.equal(receipt,null)
    t=next
  }
  const early=step(t,149)
  assert.equal(early.receipt,null)
  const done=step(t,150)
  assert.deepEqual(done.receipt,key)
  assert.equal(done.next,null)
  assert.equal(step(done.next,225).receipt,null)
})

test('ear fold evidence is an increase, not a large pose; compare to first actual frame if no baseline',()=>{
  let t=retreatBegin({...key,started:0,direction:1,catWidth:100})
  const active=(ms,earFold)=> {
    const x=step(t,ms,{earFold,bodyShiftX:0}); t=x.next;return x.receipt
  }
  assert.equal(active(0,.6),null)
  assert.equal(active(75,.749),null)
  assert.equal(active(150,.749),null)
  assert.equal(active(225,.75),null)
  assert.equal(active(300,.75),null)
  assert.deepEqual(active(375,.75),key)
})

test('long frame, unknown visibility, clear, covered, identity mismatch and replay each discard evidence',()=>{
  for(const [at,extra] of [
    [101,{}],[0,{}],[75,{visible:false}],[75,{unobscured:undefined}],[75,{unobscured:false}],
    [75,{painted:false}],[75,{epoch:10}],[75,{episodeId:7}],[75,{retreatId:'other'}],
    [75,{groupId:'other'}],[75,{bodyShiftX:NaN}],
  ]){
    const t=step(start(),0).next
    const res=step(t,at,extra)
    assert.equal(res.next,null)
    assert.equal(res.receipt,null)
    assert.equal(step(res.next,150).receipt,null)
  }
  assert.equal(retreatFrame(step(start(),0).next,null).next,null)
})

test('partial movement, leaning towards the user and non-contiguous evidence do not count',()=>{
  for(const x of [-3.999,4,0]) {
    let t=start()
    for (const ms of [0,75,150,225]) {
      const s=step(t,ms,{bodyShiftX:ms===75?x:-4,earFold:.1499})
      assert.equal(s.receipt,null)
      t=s.next
    }
  }
})

test('rendered retreat can be acknowledged while a later overlay cannot',()=>{
  const startled={...snapshot,phase:'startled',signals:{earFold:.8,orientation:-1}}
  let t=start(),masked=start()
  for(const ms of [0,75,150,225]){
    const final=draw(ms,{retreat:{started:0},catWidth:100},startled)
    const frame=step(t,ms,{earFold:final.earFold,bodyShiftX:final.bodyShiftX})
    const occluded=step(masked,ms,{earFold:0,bodyShiftX:0})
    assert.equal(occluded.receipt,null)
    t=frame.next;masked=occluded.next
    if (frame.receipt) { assert.deepEqual(frame.receipt,key);return }
  }
  assert.fail('no retreat receipt from actual final render')
})

test('every supported daily intent releases all its channels and scales only its own time',()=>{
  for(const kind of ['paw','yawn','chase','knead','blink','belly']){
    const opts={intent:intent(kind)}
    const pose=draw(480,opts)
    assert.notDeepEqual(pose,draw(480),kind+' has no beat')
    assert.deepEqual(draw(1420,opts),draw(1420),kind+' replays a stale pose')
    assert.equal(pose.time,base.time)
    assert.deepEqual(draw(460,{...opts,direction:0},snapshot).time,base.time)
  }
  const fast={...snapshot,signals:{...snapshot.signals,rhythm:1.4}}
  assert.ok(draw(200,{intent:intent('blink')},fast).blinkProgress>draw(200,{intent:intent('blink')}).blinkProgress)
  assert.equal(draw(220,{intent:intent('probe')},fast).bodyShiftX,draw(220,{intent:intent('probe')}).bodyShiftX)
})

test('ear threshold equality survives decimal rounding and extra frames cannot rescue an expired action',()=>{
  let t=start({...base,earFold:.55})
  for (const ms of [0,75])t=step(t,ms,{earFold:.70,bodyShiftX:0}).next
  assert.deepEqual(step(t,150,{earFold:.70,bodyShiftX:0}).receipt,key)
  let expired=start()
  for(let ms=0;ms<=1100;ms+=100)expired=step(expired,ms,{bodyShiftX:0}).next
  assert.equal(step(expired,1200).next,null)
})

test('rightward retreat from a left touch uses signed displacement and a verified baseline',()=>{
  const origin={bodyShiftX:2,earFold:.55}
  let t=retreatBegin({...key,started:0,direction:-1,catWidth:100},origin)
  origin.bodyShiftX=45
  for(const ms of [0,75])t=step(t,ms,{bodyShiftX:6,earFold:0}).next
  assert.deepEqual(step(t,150,{bodyShiftX:6,earFold:0}).receipt,key)
  assert.equal(retreatBegin({...key,started:0,catWidth:0}),null)
})
test('the same touch makes each calm tier readable even without a label',()=>{
  const read=tier=>draw(650,{touch:{started:0,delayMs:380}}, {...snapshot,tier})
  const [w,o,a,c,h]=['wary','observing','accepted','close','attached'].map(read)
  assert.ok(w.bodyShiftX< -1 && w.nearPaw!==true)
  assert.ok(o.rightPawActive && o.rightPaw.y<225)
  assert.ok(a.blinkProgress>.35 && a.bodyShiftX===0 && !a.petHead)
  assert.ok(c.petHead>.12 && c.bodyShiftX>1)
  assert.ok(h.petHead>c.petHead && Math.abs(h.headTilt)>Math.abs(c.headTilt??0))
  assert.ok([w,o,a,c,h].every(f=>f.bodySquash===1))
})
test('defensive silhouettes and earned recovery are separate from calm affection',()=>{
  const read=(phase,progress=0)=>draw(630,{touch:{started:0,delayMs:380}}, {...snapshot,tier:'attached',phase,progress})
  assert.ok(read('early').bodyShiftX<read('middle').bodyShiftX)
  assert.notEqual(read('middle').headTilt,read('late').headTilt)
  assert.ok(read('early').bodyShiftX<0)
  assert.ok(read('early').headOffsetY>read('middle').headOffsetY && read('early').rightPaw.y<read('middle').rightPaw.y)
  assert.ok(!read('late').rightPawActive)
  assert.ok(read('repair',.1).headYaw<read('repair',.9).headYaw)
  assert.ok(!read('middle').petHead && !read('waiting').petHead)
  assert.equal(draw(650,{touch:{started:0,delayMs:380},reduced:true},{...snapshot,tier:'attached'}).bodyShiftX,0)
})

test('late repair allows a gentle user-led rub only at close or above',()=>{
 const touch={started:0,delayMs:200}
 const pose=(tier,progress)=>draw(540,{touch},{...snapshot,tier,phase:'repair',progress})
 assert.ok(pose('close',.95).petHead>0)
 assert.ok(!pose('close',.6).petHead)
 assert.ok(!pose('accepted',.95).petHead)
 assert.ok(!draw(540,{intent:intent('lean')},{...snapshot,tier:'attached',phase:'repair',progress:.95}).petHead)
})

test('12 fps uses the last visible pose, never the hidden underlying rig as retreat evidence',async()=>{
 const {retreatBaseline}=await import('../src/trust-visual.ts')
 const before={at:100,bodyShiftX:-5,earFold:1}
 assert.equal(retreatBaseline(before,201),undefined)
 assert.equal(retreatBaseline(before,99),undefined)
 for(const shift of [-5,-10]){
  let trace=retreatBegin({...key,started:180,catWidth:100},retreatBaseline(before,180))
  let acknowledgements=0
  for(const now of [183,266,349,432]){
   const result=step(trace,now,{bodyShiftX:shift,earFold:1})
   trace=result.next
   if(result.receipt)acknowledgements++
  }
  assert.equal(acknowledgements,shift===-5?0:1)
 }
})

test('all ten preview frames have native signal channels and obey competing animation blocks',async()=>{
 const {default:frames}=await import('../src/trust-previews.json',{with:{type:'json'}})
 assert.equal(Object.keys(frames).length,10)
 for(const data of Object.values(frames)){
  const s={...data,enabled:true}
  assert.equal(trustTouchDelay(s),data.signals.delayMs)
  assert.equal(draw(500,{blocked:true,touch:{started:0}},s),base)
  const still=draw(0,{reduced:true},s)
  assert.equal(still.earFold,s.signals.earFold)
  assert.equal(still.pupilScale,s.signals.pupilScale)
 }
})

test('contact side survives center jitter and mirrors recoil and greeting',()=>{
 for(const d of [-1,1]){
  const direction=trustSide(50+d*20,0,100,-d)
  assert.equal(direction,d)
  assert.equal(trustSide(52,0,100,d),d)
  const touch={started:0,delayMs:140}
  assert.ok(draw(475,{touch,direction},{...snapshot,tier:'attached'}).bodyShiftX*d>5)
  assert.ok(draw(180,{direction,retreat:{started:0}},{...snapshot,phase:'startled'}).bodyShiftX*d< -5)
 }
})
test('supported gaze blends without taking over contact geometry',()=>{
 const s={...snapshot,signals:{orientation:-.9,earFold:.8,pupilScale:1.4}}
 const pose=Object.freeze({...base,eyeGazeX:0,windowTop:true,leftPaw:{x:1,y:8}})
 const right=trustFace(pose,s,1,.5)
 const left=trustFace(pose,s,-1,.5)
 assert.ok(right.eyeGazeX<0 && right.eyeGazeX===-left.eyeGazeX)
 assert.ok(right.earFold>0 && right.earFold<.8)
 assert.equal(right.leftPaw,pose.leftPaw)
 assert.equal(right.bodyShiftX,0)
 assert.equal(trustFace(pose,s,1,0),pose)
 for(const off of [undefined,{...s,paused:true},{...s,enabled:false}])assert.equal(trustFace(pose,off,1,1),pose)
})
test('repair opens in stages and a bottom glance follows the ear without stepping',()=>{
 const at=p=>draw(475,{touch:{started:0,delayMs:140}},{...snapshot,tier:'close',phase:'repair',progress:p})
 assert.ok(at(.32).headTilt>at(.1).headTilt)
 assert.ok(at(.5).blinkProgress>at(.3).blinkProgress)
 assert.ok(at(.7).bodyShiftX>2)
 assert.ok(at(.65).blinkProgress<at(.75).blinkProgress-.4)
 assert.ok(at(.65).headTilt>at(.75).headTilt+.12)
 assert.deepEqual(at(.75),draw(475,{touch:{started:0,delayMs:140}},{...snapshot,tier:'close',phase:'waiting',progress:.75}))
 assert.ok(at(.9).petHead>0 && !at(.7).petHead)
 const bottom=t=>draw(t,{intent:intent('bottom')},{...snapshot,tier:'wary',signals:{earFold:.65}})
 assert.ok(bottom(420).eyeGazeX>0 && bottom(420).headOffsetY<0)
 assert.equal(bottom(420).bodyShiftX,0)
 assert.equal(bottom(2800).headOffsetY,undefined)
})
test('approach variants are repeatable, return to rest and leave probes alone',()=>{
 const at=(id,now=490,kind='approach')=>draw(now,{intent:{id,kind,started:0}},{...snapshot,tier:'close'})
 assert.deepEqual(at('a'),at('a'))
 assert.notDeepEqual(at('a'),at('b'))
 assert.deepEqual(at('a',1320),at('b',1320))
 assert.deepEqual(at('a',410,'probe'),at('b',410,'probe'))
})

test('window top keeps both toes planted and locomotion gaze stays bounded through turns',()=>{
 const s={...snapshot,signals:{orientation:-.96,earFold:.9,pupilScale:1.42}}
 for(const dir of [-1,1]){
  const cue={kind:'top',side:dir<0?'left':'right',contact:{u:.5+dir*.09,v:225/320}}
  for(const age of [100,810,1450,2240]){
   const {cat,weight}=windowEdgeFrame(cue,age)
   const face=trustFace(Object.freeze(cat),s,dir,weight)
   const withoutFace=({eyeGazeX,earFold,pupilScale,...rest})=>rest
   assert.deepEqual(withoutFace(face),withoutFace(cat))
   assert.notEqual(face.earFold,cat.earFold)
  }
  for(const mode of ['walk','turn'])for(let frame=0;frame<=100;frame++){
   const gait=cat25Locomotion(mode,frame/100,dir)
   const face=trustFace({eyeGazeX:gait.gaze},s,dir,1)
   assert.ok(Math.abs(face.eyeGazeX)<=1)
   assert.ok(Math.abs(face.eyeGazeX-gait.gaze)<.85)
  }
 }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {trustRender,trustTouchDelay,trustTouchAt,retreatBegin,retreatFrame} from '../src/trust-visual.ts'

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

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {taskFrame} from '../src/occasion-tasks.ts'

const tasks=['created','soon','due','batch','overdue','snoozed','syncing','done','failed','changed']
const frame=(name,t,reduced=false)=>taskFrame('todo-'+name,t,'day',reduced)

// Capture only the two prop passes, without a browser or a real reminder source.
function sample(name,t,reduced=false){
 const f=frame(name,t,reduced)
 const ops=[],stack=[],state={globalAlpha:.8}
 const ctx=new Proxy(state,{
  get(o,k){
   if(k in o)return o[k]
   return (...args)=>{
    assert.ok(!['fillText','strokeText','clearRect','setTransform','resetTransform','drawImage'].includes(k))
    for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v))
    if(k==='save')stack.push({...o})
    if(k==='restore'){
     assert.ok(stack.length)
     for(const key in o)delete o[key]
     Object.assign(o,stack.pop())
    }
    ops.push([k,...args])
    if(k==='createLinearGradient')return {addColorStop:(...pair)=>ops.push(['stop',...pair])}
   }
  },
  set(o,k,v){
   if(k==='globalAlpha')assert.ok(v>=0&&v<=.8)
   if(typeof v==='number')assert.ok(Number.isFinite(v))
   ops.push([k,v?.addColorStop?'gradient':v]);o[k]=v;return true
  }
 })
 for(const layer of ['behind','front']){
  f.paint(ctx,layer)
  assert.equal(stack.length,0)
  assert.deepEqual(state,{globalAlpha:.8})
 }
 return {pose:f.pose,ops}
}

test('ten standalone reminders; no holiday preludes, unknown events or inherited IDs',()=>{
 for(const bad of ['constructor','__proto__','todo','todo-unknown','holiday-spring','task.finished']){
  assert.equal(taskFrame(bad,50,'day',false),undefined)
 }
 for(const phase of ['7d','3d','1d'])assert.equal(taskFrame('todo-done',500,phase,false),undefined)
 assert.equal(frame('created',0).ms,2300)
 assert.equal(frame('done',0).ms,3800)
 const stills=new Set()
 for(const name of tasks){
  const {ms}=frame(name,0)
  const still=sample(name,0,true)
  assert.deepEqual(still,sample(name,ms-1,true))
  assert.ok(still.ops.some(([op])=>op==='fill'))
  stills.add(JSON.stringify(still.ops))
  assert.notDeepEqual(sample(name,ms*.35).ops,sample(name,ms*.7).ops,name)
  assert.deepEqual(sample(name,ms*.35),sample(name,ms*.35))
 }
 assert.equal(stills.size,10)
})

test('fixed rig, bounded motion and no lingering props or stretched paws',()=>{
 for(const name of tasks){
  const {ms}=frame(name,0)
  for(const t of [0,ms]){
   const {pose,ops}=sample(name,t)
   assert.deepEqual(ops,[])
   assert.deepEqual(pose.leftPaw,{x:164,y:235})
   assert.deepEqual(pose.rightPaw,{x:204,y:235})
   assert.ok(!pose.leftPawActive&&!pose.rightPawActive)
  }
  for(let t=0;t<ms;t+=40){
   const {pose}=sample(name,t)
   assert.equal(pose.bodySquash,1)
   assert.equal(pose.bodyShiftX,0)
   for(const v of Object.values(pose))if(typeof v==='number')assert.ok(Number.isFinite(v))
   for(const p of [pose.leftPaw,pose.rightPaw])assert.ok(p.x>=90&&p.x<=275&&p.y>=175&&p.y<=285)
  }
 }
})

test('new note is pulled out blank, pen contact leaves two strokes, then a stamp',()=>{
 const lines=t=>sample('created',t).ops.filter(([op,color])=>op==='strokeStyle'&&color==='#50658a').length
 assert.equal(lines(590),0)
 assert.equal(lines(800),1)
 assert.equal(lines(1400),2)
 const print=t=>sample('created',t).ops.some(([op,color])=>op==='fillStyle'&&color==='#ca7660')
 assert.equal(print(1620),false)
 assert.equal(print(2000),true)
})

test('watch gaze leads the paw; the due bell waits until touched; snooze nods after winding',()=>{
 const glance=frame('soon',110).pose
 assert.ok(glance.eyeGazeX<0&&glance.leftPaw.y===235)
 assert.ok(frame('soon',800).pose.leftPaw.y<215)
 const swung=t=>sample('due',t).ops.some(([op,r])=>op==='rotate'&&Math.abs(r)>.01)
 assert.equal(swung(900),false)
 assert.ok(frame('due',1100).pose.rightPaw.x>=230)
 assert.equal(swung(1230),true)
 assert.ok(frame('snoozed',1840).pose.headOffsetY>frame('snoozed',1000).pose.headOffsetY)
})

test('no completion ink on pending, failed, changed or any other unconfirmed card',()=>{
 const check=(name,t)=>sample(name,t).ops.some(([op,color])=>op==='strokeStyle'&&color==='#14795c')
 for(const name of tasks.filter(n=>n!=='done')){
  for(let t=0;t<frame(name,0).ms;t+=80)assert.equal(check(name,t),false)
 }
 assert.equal(check('done',130),false)
 assert.equal(check('done',1000),true)
 assert.ok(frame('done',3070).pose.rightPaw.y<210)
 assert.ok(Math.abs(frame('failed',1200).pose.headTilt)>.12)
})

test('soon: first glance, then wrist lifted; second paw catches, pulls and pins the note',()=>{
 const glance=frame('soon',160).pose,lift=frame('soon',680).pose
 assert.ok(glance.eyeGazeX<-.8)
 assert.deepEqual(glance.leftPaw,{x:164,y:235})
 assert.deepEqual(glance.rightPaw,{x:204,y:235})
 assert.ok(lift.leftPaw.x<130&&lift.leftPaw.y<195)
 const pinned=sample('soon',1560)
 const watch=pinned.ops.find(([op,x,y,r])=>op==='arc'&&r===23)
 assert.equal(watch[1],pinned.pose.leftPaw.x)
 assert.equal(watch[2],pinned.pose.leftPaw.y+9)
 const note=t=>sample('soon',t).ops.find(([op,x,y,w,h])=>op==='roundRect'&&w===80&&h===51)
 assert.deepEqual(note(360),note(800))
 assert.ok(note(1210)[1]<note(800)[1]&&note(1560)[2]>note(1210)[2])
 for(const t of [840,1050,1210,1560,1920]){
  const [,x,y]=note(t),paw=frame('soon',t).pose.rightPaw
  assert.ok(paw.x>x+50&&paw.x<x+80&&Math.abs(paw.y-y)<=10)
 }
 assert.equal(pinned.ops.some(([op])=>op==='rotate'),false)
})

test('due: push, strike the left lip, recoil, then a decreasing bell swing with a lagging clapper',()=>{
 const angles=t=>sample('due',t).ops.filter(([op])=>op==='rotate').map(([,r])=>r)
 const contact=frame('due',1100).pose.rightPaw
 const [,pivotX,pivotY]=sample('due',1100).ops.find(([op])=>op==='translate')
 assert.ok(Math.hypot(contact.x-(pivotX-25),contact.y-(pivotY+35))<=7)
 assert.ok(frame('due',870).pose.rightPaw.x<contact.x-14)
 assert.ok(frame('due',1270).pose.rightPaw.x<contact.x-14)
 for(const t of [0,670,1030,1100])assert.ok(angles(t).every(r=>!r))
 const [strike,clapper]=angles(1200),[returning]=angles(1400),[last]=angles(1600)
 assert.ok(strike<-.35&&clapper>0)
 assert.ok(returning>.1&&returning<Math.abs(strike))
 assert.ok(last<0&&-last<returning)
 assert.ok(angles(2100).every(r=>!r))
 assert.ok(sample('due',0,true).ops.some(([op,r])=>op==='rotate'&&Math.abs(r)>.3))
})

test('done: imprint on contact only; keep it on the filed card, then exhale and recover',()=>{
 const seal=t=>sample('done',t).ops.some(([op,color])=>op==='fillStyle'&&color==='#ca7660')
 assert.equal(seal(1429),false)
 for(const t of [1430,1760,2150,2690,3210])assert.equal(seal(t),true)
 assert.ok(frame('done',1430).pose.rightPaw.y>frame('done',1810).pose.rightPaw.y+12)
 const paper=t=>sample('done',t).ops.find(([op,x])=>op==='translate'&&x===180)
 assert.ok(paper(3210)[2]>paper(2150)[2]+23)
 const rest=frame('done',3210).pose
 assert.ok(rest.petHead>.45&&rest.yawnAmount>.03&&rest.earFold>.1)
 assert.equal(frame('done',2150).pose.yawnAmount,0)
 const still=sample('done',0,true)
 assert.ok(still.ops.some(([op,color])=>op==='fillStyle'&&color==='#ca7660'))
 assert.ok(still.ops.some(([op,color])=>op==='strokeStyle'&&color==='#14795c'))
 for(const status of ['soon','due','done']){
  const end=frame(status,frame(status,0).ms).pose
  for(const key of ['headOffsetY','eyeGazeY','earTwitch','tailFlickX','blinkProgress','petHead','earFold','yawnAmount']){
   assert.equal(Math.abs(end[key]),0,status+' '+key)
  }
 }
})

test('sync: one readable scan across three dots, then look up and wait without confirming',()=>{
 const dots=t=>sample('syncing',t).ops.filter(([op,x])=>op==='arc'&&[168,184,200].includes(x))
 const biggest=t=>dots(t).reduce((a,b)=>a[3]>=b[3]?a:b)[1]
 const pose=t=>frame('syncing',t).pose
 assert.deepEqual([750,1150,1590].map(biggest),[168,184,200])
 assert.ok(pose(910).eyeGazeX>pose(750).eyeGazeX+.12)
 assert.ok(pose(1420).eyeGazeX>pose(1150).eyeGazeX+.12)
 assert.deepEqual(pose(750).leftPaw,pose(1930).leftPaw)
 assert.deepEqual(pose(750).rightPaw,pose(1930).rightPaw)
 assert.ok(pose(1990).eyeGazeY<pose(1590).eyeGazeY-.3)
 assert.equal(new Set(dots(2080).map(d=>d[3])).size,1)
 for(let t=0;t<2400;t+=40){
  const p=pose(t)
  assert.equal(p.petHead,0)
  assert.equal(p.yawnAmount,0)
  assert.equal(p.earFold,0)
 }
})

test('sync failure: only mark the break after the two plugs separate, then inspect without retrying',()=>{
 const disconnected=t=>sample('failed',t).ops.some(([op,color])=>op==='strokeStyle'&&color==='#cf6e60')
 const p=t=>frame('failed',t).pose
 assert.equal(disconnected(520),false)
 assert.equal(disconnected(980),true)
 assert.ok(p(840).rightPaw.x>p(560).rightPaw.x+6)
 assert.ok(p(840).rightPaw.y<p(560).rightPaw.y-5)
 assert.deepEqual(p(1250).rightPaw,p(1800).rightPaw)
 assert.ok(p(1180).headTilt<-.15)
 assert.equal(p(1180).petHead,0)
})

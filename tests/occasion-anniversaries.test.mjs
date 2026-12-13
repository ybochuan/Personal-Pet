import assert from 'node:assert/strict'
import test from 'node:test'
import {previewStories} from '../src/kuro-stories.ts'
import {anniversaryFrame} from '../src/occasion-anniversaries.ts'

const durations={birthday:6200,together:6400,family:5600,'pet-home':6600,milestone:5800,memorial:6000,quiet:6000}
const frame=(kind,ms,phase='day',reduced=false,tap)=>anniversaryFrame('anniversary-'+kind,ms,phase,reduced,tap)

// Inspect actual canvas instructions on each side of the cat, not a screenshot hash.
function commands({paint}){
 const out=[],stack=[],state={globalAlpha:.85}
 const ctx=new Proxy(state,{
  get(obj,key){
   if(key in obj)return obj[key]
   return (...args)=>{
    assert.ok(!['fillText','strokeText','clearRect','setTransform','resetTransform','drawImage'].includes(key),key)
    for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v),key)
    if(key==='save')stack.push({...obj})
    if(key==='restore'){
     assert.ok(stack.length)
     for(const k of Object.keys(obj))delete obj[k]
     Object.assign(obj,stack.pop())
    }
    out.push([key,...args])
    if(key==='createLinearGradient')return {addColorStop:(...pair)=>out.push(['stop',...pair])}
    if(key==='createRadialGradient')return {addColorStop:(...pair)=>out.push(['stop',...pair])}
   }
  },
  set(obj,key,value){out.push([key,value?.addColorStop?'gradient':value]);obj[key]=value;return true}
 })
 for(const layer of ['behind','front']){
  out.push([layer])
  paint(ctx,layer)
  assert.deepEqual(state,{globalAlpha:.85})
  assert.equal(stack.length,0)
 }
 return out
}

test('only the seven anniversary stories get custom frames; no fallback for unrelated cues',()=>{
 const ids=previewStories.filter(s=>s.id.startsWith('anniversary-')).map(s=>s.id)
 assert.deepEqual(ids.sort(),Object.keys(durations).map(k=>'anniversary-'+k).sort())
 for(const kind in durations)assert.equal(frame(kind,0).ms,durations[kind])
 for(const id of ['holiday-christmas','task-due','anniversary-unknown','constructor'])assert.equal(anniversaryFrame(id,1000,'day',false),undefined)
})

test('each preparation is a distinct, text-free illustration; reduced motion pins the entire frame',()=>{
 const stills=new Set()
 for(const kind in durations)for(const [phase,ms] of Object.entries({'7d':2000,'3d':2600,'1d':2300,day:durations[kind]})){
  const a=frame(kind,0,phase,true),b=frame(kind,ms,phase,true)
  assert.equal(a.ms,ms)
  assert.deepEqual(a.pose,b.pose)
  const still=commands(a)
  assert.deepEqual(still,commands(b))
  assert.ok(still.some(([op])=>op==='fill'),kind)
  stills.add(JSON.stringify(still))
  const animated=new Set()
  for(let i=0;i<=10;i++){
   const f=frame(kind,ms*i/10,phase)
   for(const p of [f.pose.leftPaw,f.pose.rightPaw])assert.ok(p.x>0&&p.x<360&&p.y>0&&p.y<320,kind)
   animated.add(JSON.stringify(commands(f)))
  }
  assert.ok(animated.size>=3,kind+phase)
 }
 assert.equal(stills.size,28)
})

const lit=f=>commands(f).some(([key])=>key==='createRadialGradient')
test('birthday: look down and steady the candle, then look up and wait without blowing unasked',()=>{
 const brace=frame('birthday',2000).pose
 assert.ok(brace.leftPaw.x<140&&brace.leftPaw.y>225)
 assert.ok(brace.rightPaw.y<202&&brace.rightPaw.x<220)
 assert.ok(brace.eyeGazeY>.6)
 for(const ms of [0,2000,3050,3700,4900,5740,6200]){
  const f=frame('birthday',ms)
  assert.ok(lit(f))
  assert.equal(f.pose.yawnAmount,0)
  if(ms>=3050&&ms<=5740){
   assert.ok(f.pose.eyeGazeY<.1&&f.pose.headPitch<brace.headPitch)
   assert.ok(f.pose.blinkProgress<.5&&f.pose.headOffsetY<brace.headOffsetY)
  }
 }
})

test('birthday: a deliberate tap triggers lean, breath, bending flame, smoke, squint and release even at the last allowed instant',()=>{
 for(const start of [3050,4370,5740]){
  const sample=fraction=>{
   const elapsed=fraction*Math.min(1000,6200-start)
   return frame('birthday',start+elapsed,'day',false,elapsed)
  }
  const wait=sample(0),blow=sample(.25),smoke=sample(.56),rest=sample(1)
  assert.deepEqual(wait.pose,frame('birthday',start).pose)
  assert.ok(blow.pose.headOffsetY>wait.pose.headOffsetY+10&&blow.pose.yawnAmount>.03)
  assert.deepEqual(blow.pose.leftPaw,wait.pose.leftPaw)
  assert.deepEqual(blow.pose.rightPaw,wait.pose.rightPaw)
  assert.ok(lit(blow)&&commands(blow).some(([op,r])=>op==='rotate'&&r>.7))
  assert.ok(!lit(smoke)&&!lit(rest))
  const curves=f=>commands(f).filter(([op])=>op==='bezierCurveTo').length
  assert.ok(curves(smoke)>curves(rest),'only a brief wisp after the flame goes out')
  assert.ok(smoke.pose.blinkProgress>.55&&rest.pose.blinkProgress<.1)
  const smiles=f=>commands(f).filter(([op])=>op==='quadraticCurveTo').length
  assert.ok(smiles(smoke)>smiles(rest),'a short happy expression, not the default sleepy eyelids')
  assert.equal(rest.pose.yawnAmount,0)
  assert.ok(rest.pose.headOffsetY<blow.pose.headOffsetY-8)
 }
})

test('birthday: reduced motion tap switches directly from a lit to a still unlit cake',()=>{
 const before=frame('birthday',0,'day',true),after=frame('birthday',0,'day',true,0)
 assert.ok(lit(before)&&!lit(after))
 assert.deepEqual(after.pose,before.pose)
 assert.deepEqual(commands(after),commands(frame('birthday',6150,'day',true,6150)))
})

test('album spine stays put while tickets slide together; the family seal and milestone mark follow a press',()=>{
 const album=t=>frame('together',t).pose
 assert.deepEqual(album(1200).leftPaw,album(2300).leftPaw)
 assert.ok(album(1200).rightPaw.x>album(2300).rightPaw.x+20)
 for(const [id,contact] of [['family',3300],['milestone',3000]]){
  const before=frame(id,contact-950),down=frame(id,contact),after=frame(id,contact+950)
  assert.ok(down.pose.rightPaw.y>before.pose.rightPaw.y+8,id)
  assert.ok(down.pose.rightPaw.y>after.pose.rightPaw.y+8,id)
  assert.notDeepEqual(commands(before),commands(after))
 }
})

test('crate: head dips behind the rim, paws appear one by one, then face rises at constant scale',()=>{
 const pose=ms=>frame('pet-home',ms).pose
 assert.ok(pose(2200).headOffsetY>70)
 assert.ok(pose(2950).leftPaw.y<pose(2950).rightPaw.y-30)
 assert.ok(pose(3600).rightPaw.y<186)
 assert.ok(pose(4600).headOffsetY<28)
 for(const t of [2200,2950,3600,4600])assert.equal(pose(t).bodySquash,1)
})

test('memorial tap is only a nod; quiet day is not a celebration or a birthday trigger',()=>{
 for(const kind of ['memorial','quiet']){
  const ordinary=frame(kind,5000),tapped=frame(kind,5000,'day',false,340)
  assert.deepEqual(commands(tapped),commands(ordinary))
  if(kind==='memorial')assert.ok(tapped.pose.headPitch>ordinary.pose.headPitch)
  else assert.deepEqual(tapped.pose,ordinary.pose)
  assert.ok(ordinary.pose.tailFlickY>0)
 }
})

test('pressing hides the seal and award until the paw and stamp lift, not just until contact',()=>{
 const visible=(kind,t,x,y)=>commands(frame(kind,t)).some(([op,cx,cy])=>op==='ellipse'&&cx===x&&cy===y)
 assert.equal(visible('family',3300,0,18),false)
 assert.equal(visible('family',4000,0,18),true)
 assert.equal(visible('milestone',3000,212,247),false)
 assert.equal(visible('milestone',3980,212,247),true)
})

test('the box covers tucked paws on both sides while the ears are peeking out',()=>{
 for(const ms of [2080,2280,2460]){
  const {pose}=frame('pet-home',ms)
  assert.ok(pose.leftPaw.x>=128&&pose.rightPaw.x<=240)
 }
})

test('pet-home tomorrow: pin a corner, reach along the rolled edge, smooth the last crease, inspect',()=>{
 const sheet=t=>frame('pet-home',t,'1d')
 const blanket=t=>commands(sheet(t)).find(([op,x,y,w,h])=>op==='roundRect'&&h===30)
 const fixed=blanket(380)[1]
 assert.ok(sheet(320).pose.eyeGazeX>sheet(0).pose.eyeGazeX+.2)
 assert.deepEqual(sheet(320).pose.rightPaw,sheet(0).pose.rightPaw)
 for(const t of [410,670,880,1100,1240]){
  const [,x,y,w]=blanket(t)
  assert.equal(x,fixed)
  const {leftPaw:l,rightPaw:r}=sheet(t).pose
  assert.ok(Math.abs(l.x-x)<6&&Math.abs(l.y-y)<7)
  assert.ok(Math.abs(r.x-(x+w))<7&&Math.abs(r.y-y)<7)
 }
 assert.ok(blanket(1240)[3]-blanket(380)[3]>45)
 assert.deepEqual(blanket(1240),blanket(2110))
 assert.ok(sheet(1750).pose.rightPaw.x<sheet(1240).pose.rightPaw.x-28)
 assert.ok(sheet(1750).pose.rightPaw.y>sheet(1240).pose.rightPaw.y+9)
 assert.ok(sheet(2180).pose.headTilt>.08)
 assert.deepEqual(sheet(2180).pose.leftPaw,sheet(440).pose.leftPaw)
})

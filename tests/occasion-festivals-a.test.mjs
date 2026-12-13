import {test} from 'node:test'
import assert from 'node:assert/strict'
import {previewStories} from '../src/kuro-stories.ts'
import {festivalAFrame} from '../src/occasion-festivals-a.ts'

const durations={'new-year':5200,'spring-eve':6400,spring:5800,lantern:6600,longtaitou:5400,
 qingming:7200,labor:6000,children:4800,'dragon-boat':7000,qixi:5800}
const sample=(id,t,phase='day',still=false)=>festivalAFrame('holiday-'+id,t,phase,still)

// Record actual drawing operations, not a second state machine mirroring the scene.
function record(frame){
 const calls=[],stack=[]
 const ctx=new Proxy({globalAlpha:1},{
  get(obj,key){
   if(key in obj)return obj[key]
   return (...args)=>{
    assert.ok(!['clearRect','reset','resetTransform','setTransform','drawImage'].includes(key))
    for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n),key)
    if(key==='save')stack.push({...obj})
    if(key==='restore'){assert.ok(stack.length);Object.assign(obj,stack.pop())}
    calls.push([key,...args])
    if(key==='createLinearGradient')return {addColorStop:(...pair)=>calls.push(['stop',...pair])}
   }
  },
  set(obj,k,v){calls.push([k,v?.addColorStop?'gradient':v]);obj[k]=v;return true}
 })
 for(const layer of ['behind','front']){
  frame.paint(ctx,layer)
  assert.equal(stack.length,0)
  assert.equal(ctx.globalAlpha,1)
 }
 return calls
}

test('first ten real stories have independent day, material, assembly and check sequences',()=>{
 const ids=Object.keys(durations)
 assert.deepEqual(previewStories.filter(s=>s.group==='节日').slice(0,10).map(s=>s.id),ids.map(id=>'holiday-'+id))
 for(const invalid of ['holiday-ghost','holiday-christmas','constructor','toString','__proto__',''])assert.equal(festivalAFrame(invalid,0,'day',false),undefined)
 const scenes=new Set()
 for(const id of ids){
  for(const [phase,ms] of Object.entries({day:durations[id],'7d':2000,'3d':2600,'1d':2300})){
   const signatures=new Set(),poses=new Set()
   for(let i=0;i<=20;i++){
    const f=sample(id,ms*i/20,phase)
    assert.equal(f.ms,ms)
    for(const point of [f.pose.leftPaw,f.pose.rightPaw]){
     assert.ok(point.x>12&&point.x<348&&point.y>12&&point.y<308)
    }
    for(const v of Object.values(f.pose))if(typeof v==='number')assert.ok(Number.isFinite(v))
    signatures.add(JSON.stringify(record(f)));poses.add(JSON.stringify(f.pose))
   }
   assert.ok(signatures.size>=4,id+' '+phase)
   assert.ok(poses.size>=4,id+' '+phase)
   const still=sample(id,0,phase,true),late=sample(id,ms-1,phase,true)
   assert.deepEqual(still.pose,late.pose)
   assert.deepEqual(record(still),record(late))
   assert.ok(record(still).length>10)
   scenes.add(JSON.stringify(record(sample(id,ms*.64,phase))))
  }
 }
 assert.equal(scenes.size,40)
})

test('rice goes into the leaf, gets covered by the flap, then a knot tightens between bracing paws',()=>{
 const has=(ms,color,phase)=>record(sample('dragon-boat',ms,phase)).some(([,v])=>v===color)
 assert.equal(has(900,'#fff4d4'),false)
 assert.equal(has(2450,'#fff4d4'),true)
 assert.equal(has(4250,'#fff4d4'),false)
 assert.equal(has(4400,'#ff9367'),false)
 assert.equal(has(6500,'#ff9367'),true)
 for(const phase of ['7d','3d','1d'])assert.equal(has(2050,'#ff9367',phase),false)
 const {leftPaw,rightPaw}=sample('dragon-boat',6900).pose
 assert.ok(leftPaw.x<184&&rightPaw.x>184&&Math.abs(leftPaw.y-rightPaw.y)<3)
})

test('seal lifts off paper before revealing the print; no holiday reveal in a prelude',()=>{
 const labels=(id,t,phase)=>record(sample(id,t,phase)).filter(([op])=>op==='fillText').map(([,txt])=>txt)
 assert.deepEqual(labels('spring-eve',4050),[])
 assert.ok(labels('spring-eve',5200).includes('福'))
 assert.ok(labels('new-year',4800).includes(String(new Date().getFullYear())))
 for(const phase of ['7d','3d','1d']){
  for(const id of ['new-year','spring-eve','spring','lantern','qingming'])assert.deepEqual(labels(id,1600,phase),[])
  assert.ok(!JSON.stringify(record(sample('lantern',1800,phase))).includes('#ffe082'))
 }
})

test('lantern capture stops free swing; remembrance is uncaptioned, muted and rests with eyes closed',()=>{
 const right=t=>sample('lantern',t).pose.rightPaw
 assert.deepEqual(right(4920),right(5200))
 assert.notDeepEqual(right(3800),right(5200))
 assert.equal(sample('qingming',6800).pose.blinkProgress,1)
 for(let t=0;t<7200;t+=170){
  const f=sample('qingming',t)
  assert.ok(!record(f).some(([op])=>op==='fillText'))
  assert.equal(f.pose.yawnAmount,0)
 }
})

test('bubble rests on its target, pops after contact and is retained for reduced motion',()=>{
 const at=(ms,still=false)=>record(sample('children',ms,'day',still))
  .some(([op,x,y,rx])=>op==='ellipse'&&x===184&&y>=133&&y<=139&&rx>8)
 assert.equal(at(1300),false)
 assert.equal(at(2600),true)
 assert.equal(at(3050),false)
 assert.equal(at(4500,true),true)
})

test('stationary paws keep their own skin. The two star tips lift clear of the eye line',()=>{
 const clipped=record(sample('spring',1560))
 assert.ok(clipped.filter(([op,x,y,rx])=>op==='ellipse'&&rx===7.1&&y<210).length>=2)
 for(let t=4450;t<=5450;t+=20){
  const stars=record(sample('qixi',t)).filter(([op,,,r])=>op==='ellipse'&&r===2)
  assert.equal(stars.length,2)
  for(const [,x,y] of stars){
   if(y<148&&y>95)assert.ok(x<128||x>240,'star over eyes at '+t)
  }
 }
})

test('bench moves only on contact, stays still after repair and never spawns sleep letters',()=>{
 const bench=t=>record(sample('labor',t)).find(([op])=>op==='rotate')[1]
 assert.equal(bench(390),0)
 assert.notEqual(bench(720),0)
 assert.equal(bench(3200),0)
 assert.equal(bench(5900),0)
 assert.ok(sample('labor',5900).pose.lieIntensity<=.5)
})

test('dragon boat looks before reaching, braces one side and carries the other leaf tip',()=>{
 const frame=t=>sample('dragon-boat',t),rest=frame(0).pose,look=frame(185).pose
 assert.deepEqual([rest.leftPaw,rest.rightPaw],[{x:164,y:235},{x:204,y:235}])
 assert.ok(look.eyeGazeX<-.58&&look.eyeGazeY>.6)
 assert.deepEqual([look.leftPaw,look.rightPaw],[rest.leftPaw,rest.rightPaw])
 assert.ok(frame(620).pose.bodyShiftX< -3)
 const brace=frame(3130).pose.leftPaw
 assert.ok(brace.x<160&&brace.y>221)
 for(const t of [3160,3320,3560,3790,3980]){
  const f=frame(t),tip=f.pose.rightPaw
  assert.deepEqual(f.pose.leftPaw,brace)
  assert.ok(record(f).some(([op,,,x,y])=>op==='quadraticCurveTo'&&x===tip.x&&y===tip.y),'tip not at paw '+t)
 }
 assert.ok(frame(3130).pose.rightPaw.x-frame(3980).pose.rightPaw.x>35)
 assert.ok(frame(5220).pose.pupilScale>1.2&&frame(5220).pose.yawnAmount>.18)
})

test('dragon boat tightens the cord first, releases both pads for inspection and holds the reduced keyframe',()=>{
 const shot=t=>sample('dragon-boat',t)
 const widths=t=>{
  const path=record(shot(t))
  const cord=path.find(([op,x,y,,,a])=>op==='ellipse'&&x===0&&y===1&&a===0)
  const panel=path.findIndex(([op,color])=>op==='fillStyle'&&color==='#4e9352')
  const edge=path.slice(0,panel).findLast(([op])=>op==='moveTo')
  return {cord:cord[3],leaf:Math.abs(edge[1])}
 }
 const loose=widths(5390),taut=widths(5820),tied=widths(6140)
 assert.ok(loose.cord-taut.cord>=6)
 assert.equal(loose.leaf,taut.leaf)
 assert.ok(taut.leaf-tied.leaf>2)
 const release=shot(6530).pose,inspect=shot(6730).pose
 assert.ok(release.rightPaw.x-release.leftPaw.x>82&&release.leftPaw.y<230&&release.rightPaw.y<230)
 assert.ok(inspect.headOffsetY>7&&Math.abs(inspect.headTilt)>.19&&inspect.eyeGazeY>.78)
 assert.deepEqual([shot(7000).pose.leftPaw,shot(7000).pose.rightPaw],[{x:164,y:235},{x:204,y:235}])
 const still=sample('dragon-boat',0,'day',true)
 assert.ok(record(still).some(([op,value])=>op==='fillStyle'&&value==='#ff9367'))
 assert.ok(still.pose.rightPaw.x-still.pose.leftPaw.x<65&&still.pose.leftPaw.y>235)
})

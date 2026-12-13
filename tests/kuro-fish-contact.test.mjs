import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fishPose,fishMeal,pondCatch,lineFishing,biteHollows,theatreFrame,sceneBeat,theatreCues} from '../src/kuro-motion.ts'
import {drawSceneProps} from '../src/kuro-props.ts'

globalThis.Path2D=class{moveTo(){}quadraticCurveTo(){}closePath(){}rect(){}arc(){}}
function marks(id,t){
 const ops=[],stack=[]
 const c=new Proxy({canvas:{width:720,height:640},globalAlpha:1,
  save(){stack.push(this.globalAlpha)},restore(){this.globalAlpha=stack.pop()},
  createLinearGradient(){return {addColorStop(){}}},
 },{get:(o,k)=>o[k]??((...args)=>{
   for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n))
   ops.push([k,...args])
 })})
 drawSceneProps(c,id,t)
 assert.equal(stack.length,0);assert.equal(c.globalAlpha,1)
 return ops
}

test('meal: eyes arrive first; the open jaw reaches each physical cut before chewing or swallowing',()=>{
 for(const [i,t] of [.67,1.53,2.39].entries()){
  const {headYaw:yaw,headPitch:pitch,headOffsetY:drop,yawnAmount:mouth}=fishPose('eatFish',t)
  const lie=theatreFrame('eatFish',t).lie,cut=biteHollows[i]
  // Standard Kuro head projection at 360x320. No incidental spring lag allowed at contact.
  const x=184+yaw*7.5+30.2*Math.sin(yaw*.5)
  const y=126+drop+4.8*pitch+60*lie*lie*(3-2*lie)+(16+mouth*2.4)*Math.cos(.36*pitch)+30.2*Math.cos(yaw*.5)*Math.sin(.36*pitch)
  assert.ok(Math.hypot(x-180-1.1*cut.x,y-247-1.1*cut.y)<4,'missed bite '+i)
  assert.ok(mouth>.25&&fishMeal(t-.001).bites===i&&fishMeal(t).bites===i+1)
  assert.ok(fishPose('eatFish',t+.07).yawnAmount<.05)
  assert.ok(fishPose('eatFish',t+.16).yawnAmount>.1)
  assert.equal(fishMeal(t+.16).swallow,0)
 }
 assert.ok(fishPose('eatFish',.17).eyeGazeX<-.4)
 assert.ok(fishMeal(3).swallow>.9&&fishPose('eatFish',3).petHead>.45)
})

test('pond: aim then strike; no splash before contact, lift the same gold fish and lower it back',()=>{
 const cat=t=>fishPose('catchFish',t)
 assert.ok(cat(.49).eyeGazeX<-.4&&!cat(.49).leftPawActive)
 assert.ok(cat(.7).leftPaw.y<222)
 assert.equal(sceneBeat('catchFish',.87).splash,0)
 assert.deepEqual(cat(.87).leftPaw,{x:127,y:237})
 const drops=t=>marks('catchFish',t).filter(([op,,,rx,ry])=>op==='ellipse'&&ry>rx)
 assert.equal(drops(.86).length,0);assert.ok(drops(1.08).length>=4)
 for(const t of [.87,1.1,1.35,1.6,2.4,3.12]){
  const p=cat(t).leftPaw,fish=pondCatch(t)
  assert.ok(Math.hypot(fish.x-p.x,fish.y-p.y)<=11)
  assert.ok(marks('catchFish',t).some(([op,x,y])=>op==='translate'&&x===fish.x&&y===fish.y))
 }
 assert.ok(pondCatch(1.89).y<213&&pondCatch(3.58).y>242)
})

test('rod: a floating bobber sinks first, then tight line and mouth lift as one, never a paw catch',()=>{
 const wait=lineFishing(1.1),sink=lineFishing(1.79),raised=lineFishing(2.77)
 assert.ok(wait.dip===0&&sink.dip>.9&&sink.lureY>wait.lureY+10)
 assert.ok(sink.lift===0&&raised.lift===1&&raised.lureY<sink.lureY-90)
 assert.ok(raised.angle>.8&&raised.tipY<wait.tipY-40)
 for(const t of [1.6,1.79,2.25,2.6,3.4]){
  const f=lineFishing(t),paw=fishPose('fish',t).leftPaw
  assert.deepEqual(paw,f.grip)
  assert.ok(Math.hypot(paw.x-f.x,paw.y-f.y)>42)
  const x=f.x-.82*(23.5*Math.cos(f.angle)+2*Math.sin(f.angle))
  const y=f.y+.82*(2*Math.cos(f.angle)-23.5*Math.sin(f.angle))
  assert.ok(Math.hypot(f.lureX-x,f.lureY-y)<.01)
  const ops=marks('fish',t)
  assert.ok(ops.some(([op,x,y])=>op==='moveTo'&&x===paw.x&&y===paw.y))
  assert.ok(ops.some(([op,x,y])=>op==='translate'&&x===f.x&&y===f.y))
 }
})

test('fish overrides never own seat or scale, and retire without touching other cues',()=>{
 for(const {id,ms} of theatreCues){
  if(!['eatFish','catchFish','fish'].includes(id)){assert.equal(fishPose(id,1.1),undefined);continue}
  assert.equal(fishPose(id,0),undefined);assert.equal(fishPose(id,ms/1000),undefined)
  for(const hz of [12,30])for(let i=1;i<hz*ms/1000;i++){
   const t=i/hz,p=fishPose(id,t)
   if(!p)continue
   assert.ok(!('bodySquash'in p)&&!('bodyShiftX'in p))
   assert.ok(Math.abs(p.eyeGazeX)<=1&&Math.abs(p.eyeGazeY)<=1)
   for(const paw of [p.leftPaw,p.rightPaw])assert.ok(paw.x>=100&&paw.x<=255&&paw.y>=160&&paw.y<=266)
   marks(id,t)
  }
 }
})

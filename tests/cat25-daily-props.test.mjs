import {test} from 'node:test'
import {strict as a} from 'node:assert'
import {drawSceneProps} from '../src/kuro-props.ts'
import {bookLeaf, lineFishing, pondCatch} from '../src/kuro-motion.ts'

globalThis.Path2D = class {moveTo(){} quadraticCurveTo(){} closePath(){} rect(){} arc(){}}

// Inspect the paint actually used by each draw, rather than merely counting gradients created.
function inks(cue,t){
 const marks=[],stack=[]
 const c=new Proxy({
  canvas:{width:720,height:640},globalAlpha:1,
  createLinearGradient(...axis){
   return {axis,stops:[],addColorStop(at,color){this.stops.push([at,color])}}
  },
  save(){stack.push([this.globalAlpha,this.fillStyle,this.strokeStyle])},
  restore(){[this.globalAlpha,this.fillStyle,this.strokeStyle]=stack.pop()},
  fill(){if(this.fillStyle?.stops)marks.push(this.fillStyle)},
  stroke(){if(this.strokeStyle?.stops)marks.push(this.strokeStyle)},
 },{get:(obj,k)=>obj[k]??(()=>{})})
 drawSceneProps(c,cue,t)
 a.equal(stack.length,0);a.equal(c.globalAlpha,1)
 for(const {axis,stops} of marks){
  a.ok(axis.every(Number.isFinite));a.ok(axis[0]!==axis[2]||axis[1]!==axis[3])
  a.ok(new Set(stops.map(s=>s[1])).size>=2)
 }
 return marks.map(m=>m.axis)
}

test('paper has separate gutter highlights and a curling leaf whose lighting follows its free corner',()=>{
 const spread=inks('read',1)
 a.ok(spread.some(([x,,,y])=>x===126&&y===230))
 a.ok(spread.some(([x,,,y])=>x===179&&y===218))
 for(const t of [.67,.96,1.15,1.47]){
  const {x,y}=bookLeaf(t)
  a.ok(inks('turnPage',t).some(([a,b,c,d])=>a===179&&b===230&&c===x&&d===y))
 }
})

test('the laptop has a metal shell, separate glass layer and a thickness underneath the deck',()=>{
 for(const t of [.2,1.2,2.4]){
  const m=inks('browse',t)
  for(const y of [204,212,288])a.ok(m.some(([,top])=>top===y))
 }
})

test('meal keeps the glazed rim, central well and tail even after the fillet has been eaten',()=>{
 for(const t of [.21,.75,1.6,2.55]){
  const m=inks('eatFish',t)
  for(const y of [235,239])a.ok(m.some(([,top])=>top===y))
  a.ok(m.some(([x])=>x===19))
 }
})

test('water reflects light at the surface; fish cast shadows following the catch, float highlight tracks the lure',()=>{
 for(const t of [.4,.84,1.68,2.75,3.3]){
  const pond=inks('catchFish',t),rod=inks('fish',t)
  for(const m of [pond,rod])a.ok(m.some(([,y,,bottom])=>y===228&&bottom===286))
  const p=pondCatch(t),f=lineFishing(t)
  a.ok(pond.some(([x])=>x===p.x-20))
  a.ok(rod.some(([x,y])=>x===f.lureX-5&&y===f.lureY-15))
 }
})

test('the refracted band leaves the fish as it breaks the surface and returns on release',()=>{
 const wet=(cue,t)=>inks(cue,t).some(([x,y,x2,y2])=>x===-10&&y===-12&&x2===-4&&y2===10)
 a.ok(wet('catchFish',.6));a.ok(!wet('catchFish',1.93));a.ok(wet('catchFish',3.59))
 a.ok(wet('fish',1.72));a.ok(!wet('fish',2.77))
 a.ok(!wet('eatFish',.4))
})

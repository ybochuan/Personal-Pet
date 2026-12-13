import {test} from 'node:test'
import {strict as a} from 'node:assert'
import {drawSceneProps,drawDemoEvent} from '../src/kuro-props.ts'
import {theatreCues,sceneKind,demoEventPlans} from '../src/kuro-motion.ts'

// Record the renderer's drawing commands at the same timestamps used on the canvas.
// Node has no native Path2D; the fish clipping operations are recorded at c.clip.
globalThis.Path2D=class {moveTo(){} quadraticCurveTo(){} closePath(){} rect(){} arc(){}}
function frame(id,t){
 const marks=[],stack=[]
 const c=new Proxy({canvas:{width:720,height:640},globalAlpha:1,
  createLinearGradient(){return {addColorStop(){}}},
  save(){stack.push(this.globalAlpha)},restore(){this.globalAlpha=stack.pop()},
 },{get:(obj,k)=>obj[k]??((...args)=>{
   a.ok(args.every(x=>typeof x!=='number'||Number.isFinite(x)),id+' '+k+' has non-finite geometry')
   marks.push([k,...args,obj.globalAlpha])
 })})
 ;(sceneKind(id)?drawSceneProps:drawDemoEvent)(c,id,t)
 a.equal(stack.length,0)
 a.equal(c.globalAlpha,1)
 return marks
}
const ops=(marks,name)=>marks.filter(m=>m[0]===name)

test('props enter and retire before cue changes, leaving keyboard rendering to the native cat',()=>{
 const cues=[...theatreCues.filter(x=>sceneKind(x.id)),...Object.entries(demoEventPlans).map(([id,v])=>({id,...v}))]
 for(const {id,ms} of cues){
  const ink=t=>frame(id,t).filter(([k])=>['stroke','fill','fillRect'].includes(k))
  if(id==='typing'){a.deepEqual(ink(1),[]);continue}
  a.ok(ink(.9).some(m=>m.at(-1)===1),id)
  for(const t of [.035,ms/1000-.035])a.ok(ink(t).every(m=>m.at(-1)<.5),id+' @ '+t)
 }
})

test('reading shifts the focus mark; a turned leaf reveals a different spread instead of snapping back',()=>{
 a.notDeepEqual(frame('read',.5),frame('read',1.8))
 a.notDeepEqual(frame('turnPage',.4),frame('turnPage',1.8))
 a.notDeepEqual(frame('turnPage',.84),frame('turnPage',1.13))
 a.notDeepEqual(frame('browse',.4),frame('browse',1.45))
 a.notDeepEqual(frame('browse',1.45),frame('browse',2.5))
})

test('the link visibly depresses under the pointer; only loading shows a turning arc, then a page settles',()=>{
 const buttons=t=>ops(frame('click',t),'roundRect').filter(([,x,y,w,h])=>y>203&&w>80&&h>=16)
 const aim=buttons(.28)[0],tap=buttons(.43)[0]
 a.ok(tap[2]>aim[2])
 a.equal(buttons(.83).length,0)
 const arc=t=>ops(frame('click',t),'arc').filter(([,x,y,r,s,e])=>r>5&&e-s<2*Math.PI)
 a.notDeepEqual(arc(.74),arc(.98))
 a.equal(arc(1.4).length,0)
 a.notDeepEqual(frame('click',1.12),frame('click',1.48))
})

test('three bites hold the fish in place and leave crumbs at successive jaw contacts',()=>{
 const meals=[.4,.74,1.60,2.46].map(t=>frame('eatFish',t))
 for(const marks of meals){
  a.deepEqual(ops(marks,'scale'),ops(meals[0],'scale'))
  a.deepEqual(ops(marks,'translate'),ops(meals[0],'translate'))
 }
 a.deepEqual(meals.map(marks=>ops(marks,'clip').filter(m=>m.includes('evenodd')).length),[0,1,2,0])
 const locations=meals.slice(1).map(marks=>ops(marks,'arc').find(([,x,y])=>x>140&&y>205)?.[1])
 a.ok(locations[0]<locations[1]&&locations[1]<locations[2])
})

test('caught fish stays in the paw; a fish approaches the float before it lifts rather than materializing midair',()=>{
 const fish=(id,t)=>ops(frame(id,t),'translate').find(([,x])=>x>70)
 const held=fish('catchFish',2.1)
 a.ok(held[1]>120&&held[1]<160&&held[2]>200&&held[2]<240)
 a.equal(held[1],fish('catchFish',2.8)[1])
 const swimming=fish('fish',1.2),hooked=fish('fish',1.88),raised=fish('fish',2.63)
 a.ok(swimming&&hooked&&raised)
 a.ok(swimming[1]>hooked[1]&&raised[2]<hooked[2]-50)
})

test('save folds before confirmation, download lands, slides build and thought pauses before the idea',()=>{
 a.notDeepEqual(frame('save',.27),frame('save',.57))
 a.notDeepEqual(frame('download',1.88),frame('download',2.34))
 a.notDeepEqual(frame('office-slides',.71),frame('office-slides',1.51))
 a.notDeepEqual(frame('office-word',.93),frame('office-word',1.54))
 a.notDeepEqual(frame('office-excel',.88),frame('office-excel',1.54))
 a.deepEqual(frame('thinking',2.31),frame('thinking',2.39))
 a.notDeepEqual(frame('thinking',2.51),frame('thinking',2.81))
})

test('chat clears the eyes, the reply arrives after typing, and the file peeks out of the folder',()=>{
 const bubbles=t=>ops(frame('messenger',t),'roundRect').filter(([,x,y,w])=>w>30)
 a.equal(bubbles(.31).length,1)
 a.equal(bubbles(1.22).length,2)
 for(const [,x,y,w] of bubbles(1.22)){
  a.ok(x>225&&x+w<=320,'bubble overlaps the cat or leaves the stage')
 }
 const paper=t=>ops(frame('explorer',t),'roundRect').find(([,x,y,w])=>x>=165&&w>=38)
 a.ok(paper(1.45)[2]<192,'the page should rise above the folder tab')
})

test('copy lifts the top sheet at the left paw and both opened files stay inside the folder base',()=>{
 const sheet=(id,t)=>ops(frame(id,t),'roundRect').filter(([,x,y,w,h])=>w>35&&h>45)
 const [original,copy]=sheet('copy',1.1)
 a.ok(copy[1]<original[1]&&copy[2]<original[2])
 a.ok(copy[1]<=130&&copy[1]+copy[3]>=130&&Math.abs(copy[2]-191)<9)
 a.ok(sheet('file-opened',.27).every(([,x,y,w,h])=>y+h<=272))
})

test('the answer and search result focus unfold rather than displaying every row at once',()=>{
 const rows=t=>ops(frame('answer-ready',t),'lineTo').filter(([,x,y])=>x>=230&&y<190)
 a.ok(rows(.58).length<rows(1.2).length)
 a.notDeepEqual(frame('search',1.13),frame('search',1.87))
})

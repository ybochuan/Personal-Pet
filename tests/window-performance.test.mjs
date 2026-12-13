import {test} from 'node:test'
import assert from 'node:assert/strict'
import {windowFrame,windowDurationMs,drawWindowProp} from '../src/window-choreography.ts'
import {APP_PORTAL,appPortalFrame} from '../src/app-portal.ts'

const cue=(window,side='left',cue='office-word')=>({window,side,cue})
const categories=['site-changed','office-word','office-excel','office-slides','messenger','explorer','typing','thinking','search']
const windows=['activate','move','resize','maximize','restore','ambient','close']
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6, a+' ≠ '+b)

test('window and portal poses ease in and out independently of a still frame or a persistent tuck',()=>{
 for(const id of [...windows,'fullscreen','portal']){
  const portal=id==='portal'
  const ms=portal?APP_PORTAL.ms:windowDurationMs(cue(id))
  const at=(t,r=false)=>portal?appPortalFrame(t/1000,r):windowFrame(cue(id),t,r)
  assert.equal(at(0).weight,0,id)
  assert.ok(at(65).weight>0&&at(65).weight<1,id)
  assert.equal(at(200).weight,1,id)
  assert.equal(at(0,true).weight,1,id)
  if(id==='fullscreen'){
   assert.equal(at(3600000).weight,1)
   continue
  }
  assert.equal(at(ms-220).weight,1,id)
  assert.ok(at(ms-70).weight>0&&at(ms-70).weight<1,id)
  assert.ok(at(ms-1).weight<.001,id)
  assert.equal(at(ms-1,true).weight,1,id)
  assert.equal(at(ms),null)
 }
})

test('a sidestep loads the supporting leg before departure and slides neither planted paw',()=>{
 const cat=t=>windowFrame(cue('move'),t).cat
 assert.ok(cat(150).bodyShiftX<0)
 assert.deepEqual(cat(150).rightPaw,{x:204,y:235})
 let last=cat(0)
 for(let t=5;t<1800;t+=5){
  const current=cat(t)
  assert.ok(current.leftPaw.y===235||current.rightPaw.y===235,'no airborne pair at '+t)
  for(const paw of ['leftPaw','rightPaw']){
   if(current[paw].y===235&&last[paw].y===235)near(current[paw].x,last[paw].x)
   // Kuro's inactive paw follows the seat; pin it explicitly when the seat moves.
   if(current.bodyShiftX!==0)assert.ok(current[paw+'Active'])
  }
  last=current
 }
 assert.deepEqual(last.leftPaw,cat(0).leftPaw)
 assert.deepEqual(last.rightPaw,cat(0).rightPaw)
})

test('bracing, ducking and peeking keep their supporting paw nailed down',()=>{
 for(const kind of ['resize','maximize','restore']){
  const event=cue(kind)
  for(let t=0;t<windowDurationMs(event);t+=29){
   const {cat}=windowFrame(event,t)
   assert.deepEqual(cat.rightPaw,{x:204,y:235})
   if(kind!=='resize') assert.deepEqual(cat.leftPaw,{x:164,y:235})
   if(cat.bodyShiftX)assert.ok(cat.rightPawActive)
  }
 }
})

test('window approaches reflect about the rig seat, swapping the moving and supporting paws',()=>{
 for(const kind of windows)for(const category of categories){
  const left=cue(kind,'left',category),right=cue(kind,'right',category)
  for(let t=0;t<windowDurationMs(left);t+=83){
   const a=windowFrame(left,t),b=windowFrame(right,t)
   for(const key of ['bodyShiftX','bodyTilt','headYaw','headTilt','eyeGazeX','earTwitch','tailFlickX'])near(a.cat[key],-b.cat[key])
   near(a.cat.leftPaw.x+b.cat.rightPaw.x,368)
   near(a.cat.leftPaw.y,b.cat.rightPaw.y)
   near(a.cat.rightPaw.x+b.cat.leftPaw.x,368)
   near(a.cat.rightPaw.y,b.cat.leftPaw.y)
   if(a.prop){
    near(a.prop.x+b.prop.x,368)
    near(a.prop.y,b.prop.y)
    near(a.prop.angle,-b.prop.angle)
   }
  }
 }
})

test('each application gesture keeps a grip on the near edge while its badge changes',()=>{
 for(const kind of ['activate','ambient','close'])for(const category of categories){
  const event=cue(kind,'left',category)
  let contact=0
  for(let t=0;t<windowDurationMs(event);t+=17){
   const {cat,prop}=windowFrame(event,t)
   if(prop.turn<=0||prop.turn>=1)continue
   contact++
   assert.ok(prop.alpha>.95)
   const dx=cat.leftPaw.x-prop.x,dy=cat.leftPaw.y-prop.y
   // 54-wide card + paw radius; contact in the card frame, not screen coordinates.
   near(dx*Math.cos(prop.angle)+dy*Math.sin(prop.angle),29)
   near(dy*Math.cos(prop.angle)-dx*Math.sin(prop.angle),0)
   assert.deepEqual(cat.rightPaw,{x:204,y:235})
  }
  assert.ok(contact>20,kind+' '+category)
 }
})

test('opening a tab, flipping a page, nudging cells, drawing a curtain and lifting an envelope have distinct paw paths',()=>{
 for(const kind of ['activate','ambient']){
  const times=kind==='activate'?[700,850,1000]:[1130,1440,1800]
  const paths=categories.slice(0,5).map(category=>times.flatMap(t=>{
   const {x,y}=windowFrame(cue(kind,'left',category),t).cat.leftPaw
   return [Math.round(x),Math.round(y)]
  }).join(','))
  assert.equal(new Set(paths).size,5)
 }
})

test('portal paw carries the rotated icon from the rim until it fades, before returning home',()=>{
 assert.ok(appPortalFrame(.18).cat.bodyShiftX>0)
 for(let t=1360;t<3200;t+=10){
  const {cat,icon}=appPortalFrame(t/1000)
  if(!icon.alpha)continue
  assert.equal(cat.leftPawActive,true)
  const dx=cat.leftPaw.x-icon.x,dy=cat.leftPaw.y-icon.y
  const grip=dx*Math.cos(icon.angle)+dy*Math.sin(icon.angle)-31*icon.scale
  assert.ok(grip>=0&&grip<6,'paw left the icon at '+t)
  assert.ok(Math.abs(dy*Math.cos(icon.angle)-dx*Math.sin(icon.angle))<2)
 }
 assert.equal(appPortalFrame(3.4).cat.leftPawActive,false)
 assert.equal(appPortalFrame(2,true).cat.bodyShiftX,0)
})

test('the category artwork moves inside a stationary card and folds back on tidy',()=>{
 function draw(cue,stage,turn){
  const path=[]
  const pen=new Proxy({canvas:{width:360,height:320},globalAlpha:1},
   {get:(obj,k)=>obj[k]??((...args)=>path.push([k,...args]))})
  drawWindowProp(pen,{stage,prop:{kind:cue,x:90,y:210,alpha:1,angle:0,turn}})
  return path
 }
 for(const category of categories){
  const folded=draw(category,'greet',0),opening=draw(category,'greet',.4),open=draw(category,'greet',1)
  assert.notDeepEqual(folded,opening,category)
  assert.notDeepEqual(opening,open,category)
  assert.deepEqual(draw(category,'tidy',0),open,category)
  assert.deepEqual(draw(category,'tidy',1),folded,category)
 }
})

test('the portal rim reacts to both dips and settles before the icon is presented',()=>{
 const rim=t=>appPortalFrame(t).opening
 assert.ok(rim(.85)<rim(.58))
 assert.ok(rim(.85)<rim(1.05))
 assert.ok(rim(1.33)<rim(1.05))
 assert.ok(rim(1.33)<rim(1.92))
 assert.equal(rim(2.8),0)
})

test('badge gestures leave a visible forearm beyond the torso without clipping the card',()=>{
 for(const window of ['activate','ambient'])for(const category of categories)for(const side of ['left','right']){
  const event=cue(window,side,category)
  for(let t=0;t<windowDurationMs(event);t+=29){
   const {cat,prop}=windowFrame(event,t)
   if(prop.alpha>0)assert.ok(prop.x>=35&&prop.x<=325)
   if(prop.turn<=0||prop.turn>=1)continue
   const paw=side==='left'?cat.leftPaw:cat.rightPaw
   // ~50 px torso half-width on both shipped skins, plus one paw of clear reach.
   assert.ok(Math.abs(paw.x-(184+cat.bodyShiftX))>=60,window+' '+category)
  }
 }
})

test('right-side prop work clears the tail tip on the shipped rigs throughout a sway',async()=>{
 globalThis.window={}
 await import('../src/vendor/kurocat/spec.js')
 await import('../src/vendor/kurocat/renderer.js')
 const {readFileSync}=await import('node:fs')
 const {KuroSpec,KuroRenderer}=window
 for(const name of ['black','shorthair']){
  const skin=KuroSpec.resolveSkin(JSON.parse(readFileSync(new URL('../src/vendor/kurocat/'+name+'.kurocat',import.meta.url),'utf8')))
  for(const kind of ['activate','ambient'])for(const category of categories){
   const event=cue(kind,'right',category)
   for(let t=0;t<windowDurationMs(event);t+=47){
    const {cat,prop}=windowFrame(event,t)
    if(prop.turn<=0||prop.turn>=1)continue
    for(const tailPhase of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
     const tip=KuroRenderer.mapPointToCanvas({x:100,y:0},'tail',skin,184+cat.bodyShiftX,226,null,{...cat,tailPhase})
     assert.ok(Math.hypot(tip.x-cat.rightPaw.x,tip.y-cat.rightPaw.y)>14,name+' '+kind+' '+category+' '+t)
    }
   }
  }
 }
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {festivalBFrame as frame} from '../src/occasion-festivals-b.ts'
import {calendarHolidays} from '../src/pet-calendar.ts'

const lengths = {
  ghost:6000, 'mid-autumn':6400, national:6500, 'double-ninth':6200, laba:5600,
  'winter-solstice':6500, valentine:5800, halloween:6000, 'christmas-eve':5600, christmas:6000,
}
const phases = { '7d':2000, '3d':2600, '1d':2300, day:0 }
const fixtures = {
  ghost:'08-27','mid-autumn':'09-25',national:'10-01','double-ninth':'10-18',laba:'01-26',
  valentine:'02-14',halloween:'10-31','christmas-eve':'12-24',christmas:'12-25',
}
test('local-calendar IDs and preview IDs resolve to the same B scene; no fallback story',()=>{
  for(const [key,md] of Object.entries(fixtures)){
    const id = calendarHolidays('2026-'+md).find(h=>h.id===key)?.id
    assert.equal(id,key)
    assert.deepEqual(frame(id,700,'day',false).pose, frame('holiday-'+key,700,'day',false).pose)
  }
  assert.equal(frame('holiday-qixi',0,'day',false),undefined)
  assert.equal(frame('toString',0,'day',false),undefined)
})

// Observe vector geometry without a browser, sprite files, screenshots or a real clock.
function render(f){
  const ops=[]
  let depth=0
  const ctx = new Proxy({},{
    set(o,k,v){ops.push([k,v?.addColorStop?'gradient':v]);o[k]=v;return true},
    get(o,k){
      if(k in o) return o[k]
      return (...a)=>{
        if(k==='save')depth++
        if(k==='restore')assert.ok(--depth>=0)
        assert.ok(a.every(x=>typeof x!=='number'||Number.isFinite(x)),String(k))
        assert.ok(!['drawImage','fillText','strokeText','clearRect'].includes(k))
        ops.push([k,...a])
    if(k==='createLinearGradient')return {addColorStop:(...pair)=>ops.push(['stop',...pair])}
      }
    }
  })
  for(const layer of ['behind','front']){f.paint(ctx,layer);assert.equal(depth,0)}
  return ops
}
test('40 distinct still compositions; motion never leaks into reduced frames or Zhongyuan',()=>{
  const drawings=new Set()
  for(const [id,duration] of Object.entries(lengths)) for(const [stage,sec] of Object.entries(phases)){
    const ms=sec||duration
    const still=frame(id,0,stage,true), later=frame(id,ms*.74,stage,true)
    assert.equal(still.ms,ms)
    assert.deepEqual(still.pose,later.pose)
    const drawing=render(still)
    assert.deepEqual(drawing,render(later))
    assert.ok(drawing.length>20)
    drawings.add(JSON.stringify(drawing))
    const poses = new Set()
    for(let i=0;i<=20;i++){
      const f=frame(id,ms*i/20,stage,false)
      const {leftPaw,rightPaw}=f.pose
      for(const p of [leftPaw,rightPaw]) assert.ok(p.x>0&&p.x<360&&p.y>0&&p.y<320)
      poses.add(JSON.stringify([leftPaw,rightPaw,f.pose.headTilt,f.pose.eyeGazeX]))
      if(id==='ghost'){assert.deepEqual(drawing,render(f)); assert.deepEqual(f.pose,still.pose)}
      else render(f)
    }
    if(id!=='ghost')assert.ok(poses.size>3,id+'/'+stage)
  }
  assert.equal(drawings.size,40)
})
test('cake is lifted intact, two cut yolks appear after splitting, only one half is put down',()=>{
  const shot=t=>frame('mid-autumn',t,'day',false)
  const yolks=f=>render(f).filter(([op,color])=>op==='fillStyle'&&color==='#ffaf34').length
  const rest=shot(800).pose, held=shot(1820).pose, split=shot(3800).pose, offered=shot(6100).pose
  assert.ok(held.leftPaw.y < rest.leftPaw.y-25)
  assert.equal(yolks(shot(2300)),0)
  assert.equal(yolks(shot(3800)),2)
  assert.ok(split.rightPaw.x-split.leftPaw.x > held.rightPaw.x-held.leftPaw.x+18)
  // The left paw withdraws after setting down its half, but that pastry must not follow it.
  const halves=t=>render(shot(t)).filter(([op],i,ops)=>op==='translate'&&ops[i+2]?.[0]==='scale')
  assert.equal(halves(6100).length,2)
  const [onPlate,inHand]=halves(6100)
  assert.deepEqual(onPlate,halves(5070)[0])
  assert.ok(onPlate[2]-inHand[2] > 20)
  assert.ok(offered.leftPaw.y < onPlate[2]-12)
  assert.ok(Math.abs(offered.rightPaw.y-inHand[2]) < 10)
  for(const phase of ['7d','3d','1d']) assert.equal(yolks(frame('mid-autumn',9999,phase,false)),0)
})
test('portrait waits for countdown and blink; pumpkin tail shadow stops at paw contact',()=>{
  assert.equal(frame('national',3900,'day',false).pose.blinkProgress,1)
  const tail=t=>frame('halloween',t,'day',false).pose
  assert.notDeepEqual(tail(1100).tailTip,tail(1750).tailTip)
  assert.deepEqual(tail(3850).tailTip,tail(5390).tailTip)
  assert.ok(Math.hypot(tail(3850).rightPaw.x-tail(3850).tailTip.x,tail(3850).rightPaw.y-tail(3850).tailTip.y)<8)
})
test('kneading precedes release, catch ripple and bowl grip; gift box conceals rather than scales the cat',()=>{
  const sol=t=>frame('winter-solstice',t,'day',false).pose
  assert.ok((sol(1600).leftPaw.y-sol(1600).rightPaw.y)*(sol(1850).leftPaw.y-sol(1850).rightPaw.y)<0)
  assert.ok(sol(3800).rightPaw.x-sol(3800).leftPaw.x>50)
  assert.ok(sol(6100).rightPaw.x-sol(6100).leftPaw.x>75)
  const gift=frame('christmas',5400,'day',false)
  assert.ok(gift.pose.headOffsetY>28)
  assert.equal(gift.pose.bodySquash,1)
  assert.equal(gift.pose.tailTyping,1)
})

test('paper cannot emerge before the shutter; friendship note never trips native sleep glyphs',()=>{
  const paper=t=>render(frame('national',t,'day',false)).some(([op,col])=>op==='fillStyle'&&col==='#fffaf0')
  assert.equal(paper(3900),false)
  assert.equal(paper(4580),true)
  for(let t=0;t<=5800;t+=100){
    const {lieIntensity,sleepiness}=frame('valentine',t,'day',false).pose
    assert.ok(lieIntensity<=.5&&sleepiness<=.5)
  }
})
test('rice ball fall starts after separation, lands before splash and is occluded by the near lip',()=>{
  function events(t){
    const ops=render(frame('winter-solstice',t,'day',false))
    const dough=ops.findIndex(([op,col])=>op==='fillStyle'&&col==='#fff0d5')
    const lip=ops.findIndex(([op,col])=>op==='fillStyle'&&col==='#d4efed')
    assert.ok(dough>0&&lip>dough)
    return {y:ops[dough-1][2],splash:ops.some(([op,,,rx,ry])=>op==='ellipse'&&rx===2.5&&ry===4)}
  }
  assert.deepEqual(events(3250),{y:190,splash:false})
  assert.ok(events(3670).y>190)
  assert.equal(events(3770).splash,false)
  assert.equal(events(4040).splash,true)
  assert.equal(events(5600).splash,false)
})

test('the mooncake stays braced until the rolling cut reaches the lower rim; proud eyes follow the offer',()=>{
  const shot=t=>frame('holiday-mid-autumn',t,'day',false)
  const score=f=>render(f).findIndex(([op,col])=>op==='strokeStyle'&&col==='#843919')
  const charge=shot(2470),stroke=shot(2840),finish=shot(3100),release=shot(3400)
  assert.ok(charge.pose.eyeGazeY>.72)
  assert.equal(score(charge),-1)
  assert.ok(score(stroke)>0)
  assert.ok(stroke.pose.rightPaw.y>charge.pose.rightPaw.y+10)
  assert.ok(finish.pose.rightPaw.y>stroke.pose.rightPaw.y+12)
  for(const f of [stroke,finish,release]){
    assert.deepEqual(f.pose.leftPaw,charge.pose.leftPaw)
    assert.ok(!render(f).some(([op,col])=>op==='fillStyle'&&col==='#ffaf34'))
  }
  assert.ok(shot(5960).pose.petHead>.45)
  assert.equal(shot(4000).pose.petHead,0)
})

test('pumpkin lights locally before ears prick; recoil, curious lean and tail capture are staggered',()=>{
  const shot=t=>frame('holiday-halloween',t,'day',false)
  const warm=t=>render(shot(t)).some(([op,col])=>op==='fillStyle'&&col==='#fff288')
  assert.equal(warm(330),false)
  assert.equal(warm(900),true)
  const lamp=shot(900).pose, ears=shot(1240).pose, recoil=shot(1820).pose, peek=shot(2630).pose
  assert.equal(lamp.earTwitch,0)
  assert.ok(ears.earTwitch>1)
  assert.equal(ears.bodyShiftX,0)
  assert.equal(ears.headOffsetY,0)
  assert.ok(recoil.bodyShiftX < -8 && recoil.headOffsetY > 8)
  assert.ok(peek.bodyShiftX>4 && peek.headOffsetY<0 && peek.eyeGazeX>.68)
  assert.ok(lamp.leftPaw.y<recoil.leftPaw.y)
  const silhouette=t=>render(shot(t)).find(([op])=>op==='bezierCurveTo')
  assert.notDeepEqual(silhouette(900),silhouette(1900))
  assert.deepEqual(silhouette(3800),silhouette(5000))
})
test('the polished cues share geometry and poses between calendar and theatre at full and reduced motion',()=>{
  for(const id of ['mid-autumn','halloween'])for(const reduced of [false,true])for(const t of [0,1230,2410,2830,3350,3960,5520,6000]){
    const a=frame(id,t,'day',reduced),b=frame('holiday-'+id,t,'day',reduced)
    assert.deepEqual(a.pose,b.pose)
    assert.deepEqual(render(a),render(b))
    assert.equal(a.pose.bodySquash,1)
  }
})

test('solstice: roll in shrinking strokes, stop for inspection, then look down before releasing',()=>{
  const shot=t=>frame('winter-solstice',t,'day',false)
  const paws=t=>shot(t).pose
  const distance=t=>Math.abs(paws(t).leftPaw.y-paws(t).rightPaw.y)
  const width=t=>{
    const ops=render(shot(t))
    const i=ops.findIndex(([op,color])=>op==='fillStyle'&&color==='#fff0d5')
    return ops[i-1][3]
  }
  assert.ok(distance(700)>distance(1530)&&distance(1530)>distance(2440))
  assert.equal(distance(2120),0)
  assert.equal(distance(2220),0)
  assert.equal(width(2120),width(2220))
  assert.ok(width(700)>width(2120)&&width(2120)>width(2990))
  assert.ok(paws(2190).headTilt>.1)
  for(let t=380;t<=3040;t+=40){
    const {leftPaw:l,rightPaw:r}=paws(t)
    assert.equal(l.y+r.y,380)
    assert.ok(Math.hypot(l.x-184,l.y-190)-width(t)<6.2,'pads reach the dough at '+t)
  }
  assert.ok(paws(3020).eyeGazeY>paws(2700).eyeGazeY+.2)
  assert.equal(paws(3020).rightPaw.x,paws(2940).rightPaw.x)
  const held=render(shot(1530))
  const vapour=held.findIndex(([op,col])=>op==='strokeStyle'&&col==='#fff8eae0')
  assert.ok(vapour>0&&vapour<held.findIndex(([op,col])=>op==='fillStyle'&&col==='#fff0d5'))
})

import assert from 'node:assert/strict'
import test from 'node:test'
import {drawWeatherFair, weatherFairPose,fairWeatherVariant} from '../src/weather-fair-fx.ts'

const ids=['sunny','clear-night','passing-cloud','overcast','sunset','wind','hot','humid','cold','forecast-cold','uv','breeze']
test('UV and regular wind are explicit variants only',()=>{
 assert.equal(fairWeatherVariant('hot','light'),'uv')
 assert.equal(fairWeatherVariant('hot','heavy'),'hot')
 assert.equal(fairWeatherVariant('wind','moderate'),'breeze')
 assert.equal(fairWeatherVariant('wind','heavy'),'wind')
 assert.equal(fairWeatherVariant('sunny','light'),'sunny')
 assert.deepEqual(weatherFairPose('wind',.4,'moderate'),weatherFairPose('breeze',.4))
 assert.deepEqual(weatherFairPose('hot',.4,'light'),weatherFairPose('uv',.4))
 assert.notEqual(render('sunny',.43,360,320,'light'),render('sunny',.43,360,320,'moderate'))
})
globalThis.Path2D = class {
 constructor(d=''){assert.doesNotMatch(d,/NaN|undefined|Infinity/);this.d=d}
 ellipse(...args){assert.ok(args.every(Number.isFinite));this.geometry=args}
 rect(...args){assert.ok(args.every(Number.isFinite));this.geometry=args}
}

// A command stream check, not a replacement for pixel QA on the original skins.
function render(id,t,w=360,h=320,intensity){
 const commands=[], stack=[]
 const values={globalAlpha:.83, lineWidth:5}
 const c=new Proxy(values,{get(obj,k){
   if(k in obj) return obj[k]
   return (...args)=>{
    for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n))
    if(k==='save')stack.push({...obj})
    if(k==='restore'){assert.ok(stack.length);for(const key in obj) delete obj[key];Object.assign(obj,stack.pop())}
    assert.ok(!['clearRect','fillText','strokeText','drawImage','setTransform','resetTransform'].includes(k))
    commands.push([k,...args])
    if(k==='createLinearGradient'||k==='createRadialGradient')return {addColorStop:(...x)=>commands.push(['stop',...x])}
   }
 },set(obj,k,v){if(k==='globalAlpha')assert.ok(v>=0&&v<=.83);commands.push([k,v]);obj[k]=v;return true}})
 for(const layer of ['back','front']){
   assert.equal(drawWeatherFair(c,id,t,w,h,layer,intensity),ids.includes(id))
   assert.equal(stack.length,0);assert.deepEqual(values,{globalAlpha:.83,lineWidth:5})
 }
 return JSON.stringify(commands)
}

test('12 cues: both passes, input alpha and transform preserved, scaled once, deterministic, no residue',()=>{
 const frames=new Set()
 for(const id of ids){
  const mid=render(id,.5)
  frames.add(mid)
  assert.ok(mid.includes('"fill"'))
  assert.equal(mid,render(id,.5))
  assert.notEqual(mid,render(id,.31))
  assert.match(render(id,.5,720,640),/\["scale",2,2\]/)
  for(const t of [0,1])assert.equal(render(id,t),'[]')
  for(let i=0;i<=100;i++)render(id,i/100)
 }
 assert.equal(frames.size,ids.length)
 for(const id of ['rain','unknown','constructor','__proto__']){
   assert.equal(render(id,.4),'[]')
   assert.equal(weatherFairPose(id,.4),undefined)
 }
})
test('native Kuro pose has finite values; restore rest coordinates, no squash, keep one paw planted',()=>{
 for(const id of ids){
  for(let i=0;i<=100;i++){
   const p=weatherFairPose(id,i/100)
   assert.ok(p)
   assert.doesNotMatch(JSON.stringify(p),/null/)
   assert.equal(p.bodySquash??1,1)
   assert.ok(p.lieIntensity<=.5) // renderer's sleep badge is text
   assert.ok(!p.leftPawActive||!p.rightPawActive||Math.max(p.leftPaw.y,p.rightPaw.y)===235||id==='cold')
   if(i===0||i===100){
    assert.deepEqual(p.leftPaw,{x:164,y:235});assert.deepEqual(p.rightPaw,{x:204,y:235})
    assert.ok(!p.leftPawActive&&!p.rightPawActive)
    for(const k of ['headYaw','headOffsetY','bodyShiftX','lieIntensity','blinkProgress','tailFlickY'])assert.equal(Math.abs(p[k]),0)
   }
  }
 }
})
test('distinct beats: daytime tap, night wrap, cloud landing, one gust catch, forecast coat not shivering',()=>{
 assert.ok(weatherFairPose('sunny',.3).leftPaw.x<135)
 assert.ok(weatherFairPose('clear-night',.7).tailTyping>.8)
 assert.ok(weatherFairPose('passing-cloud',.42).leftPaw.y<226)
 assert.ok(!weatherFairPose('passing-cloud',.75).leftPawActive)
 assert.ok(!weatherFairPose('overcast',.42).leftPawActive)
 assert.ok(weatherFairPose('wind',.65).rightPaw.x>=242)
 const coat=weatherFairPose('forecast-cold',.52)
 assert.ok(coat.leftPaw.x<125&&coat.leftPaw.y<200)
 assert.equal(coat.earTwitch,0)
 assert.ok(weatherFairPose('cold',.52).rightPaw.x<198)
})

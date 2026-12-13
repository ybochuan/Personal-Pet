import test from 'node:test'
import assert from 'node:assert/strict'
import {drawWeatherFair} from '../src/weather-fair-fx.ts'
import {drawWeatherRain} from '../src/weather-rain-fx.ts'
import {drawWeatherSnow} from '../src/weather-snow-fx.ts'
import {drawPetWardrobe} from '../src/kuro-wardrobe.ts'

globalThis.Path2D=class {ellipse(){} rect(){}}

// Check paint actually used, not just the number of gradients created.
function paints(render){
 const stack=[], applied=[]
 const canvas={width:720,height:640}, state={globalAlpha:.43,canvas}
 const recorder=new Proxy(state,{get(o,k){
   if(k in o)return o[k]
   return (...args)=>{
     for(const arg of args)if(typeof arg==='number')assert.ok(Number.isFinite(arg), k)
     if(k==='save')stack.push({...o})
     if(k==='restore'){
       assert.ok(stack.length)
       for(const key in o)delete o[key]
       Object.assign(o,stack.pop())
     }
     if(k==='createLinearGradient'||k==='createRadialGradient')
       return {stops:[],addColorStop(u,color){assert.ok(u>=0&&u<=1);this.stops.push([u,color])}}
     if(k==='fill'||k==='stroke'||k==='fillRect'){
       const paint=k==='stroke'?o.strokeStyle:o.fillStyle
       assert.ok(o.globalAlpha<=.43&&o.globalAlpha>=0,'fade must propagate to all props')
       if(paint?.stops&&o.globalAlpha>0)applied.push(paint.stops)
     }
   }
 }})
 render(recorder)
 assert.deepEqual(state,{globalAlpha:.43,canvas})
 assert.equal(stack.length,0)
 return applied.filter(list=>new Set(list.map(([,color])=>color)).size>=3)
}

test('ambient hat, scarf and rain canopy have directional material and respect parent opacity',()=>{
 for(const outfit of ['sunhat','scarf','plain']){
   const draw=time=>paints(c=>drawPetWardrobe(c,{headCenter:{x:184,y:126}},{outfit,prop:outfit==='plain'?'umbrella':null},time,true))
   assert.ok(draw(0).length>=2,outfit)
   assert.deepEqual(draw(8),draw(0))
 }
})
test('theatre props have local highlights, midtones and occlusion even without bitmap materials',()=>{
 const groups=[
  [drawWeatherFair,['sunny','clear-night','overcast','sunset','wind','breeze','uv','humid','hot','cold','forecast-cold']],
  [drawWeatherRain,['light-rain','rain','heavy-rain','rain-showers','fog','drizzle','freezing-rain','forecast-rain','rain-clears']],
  [drawWeatherSnow,['snow','snow-grains','heavy-snow','hail','severe-thunder','forecast-snow','light-snow']],
 ]
 for(const [draw,ids] of groups)for(const id of ids){
   const sample=t=>paints(c=>{for(const layer of ['back','front'])draw(c,id,t,720,640,layer,'heavy',true)})
   assert.ok(sample(id==='heavy-rain'?.7:.46).length>0,id)
   assert.deepEqual(sample(1),[],id)
 }
})

test('weather atlas feeds its eight surfaces, while spray and snow particles do not each draw a bitmap',async t=>{
 const {preloadPropMaterials}=await import('../src/cat25-prop-material.ts')
 const old=globalThis.Image
 t.after(()=>{if(old)globalThis.Image=old;else delete globalThis.Image})
 globalThis.Image=class {
   naturalWidth=1024;naturalHeight=512
   set src(value){this.url=value;this.onload()}
 }
 assert.ok(await preloadPropMaterials('base.webp','weather.webp'))
 const check=(id,t,expected)=>{
   const tiles=new Set()
   let calls=0
   paints(c=>{
     const image=(img,sx,sy,sw,sh,x,y,w,h)=>{
       assert.ok(w>0&&h>0)
       if(img.url.includes('weather')){
         calls++
         tiles.add(Math.floor(sx/256)+Math.floor(sy/256)*4)
       }
     }
     c.drawImage=image
     for(const layer of ['back','front']){
       for(const paint of [drawWeatherFair,drawWeatherRain,drawWeatherSnow])paint(c,id,t,720,640,layer,'heavy',true)
     }
     delete c.drawImage
   })
   for(const index of expected)assert.ok(tiles.has(index),id+' missing weather tile '+index)
   assert.ok(calls<=5,id+' over-budget')
 }
 check('light-rain',.53,[0,1])
 check('freezing-rain',.53,[2])
 check('snow-showers',.5,[3])
 check('wind',.52,[4])
 check('forecast-snow',.48,[5])
 check('hail',.44,[6])
 check('passing-cloud',.52,[7])
})

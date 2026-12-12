import {createRequire} from 'node:module'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'

const require=createRequire(resolve(process.env.PET_PLAYWRIGHT_ROOT??process.cwd(),'package.json'))
const {chromium}=require('playwright')
const native=!!process.env.PET_CDP_PORT
if(native&&!/^\d{1,5}$/.test(process.env.PET_CDP_PORT))throw Error('Expected an isolated test port')
const browser=native?await chromium.connectOverCDP('http://127.0.0.1:'+process.env.PET_CDP_PORT):
  await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking']})
const prefix=native?'native':'edge'
const dir='mouse-proof'
mkdirSync(dir,{recursive:true})
const report={mode:prefix}
try {
 const p=native?browser.contexts()[0].pages().find(page=>page.url().includes('tauri.localhost')):await browser.newPage({viewport:{width:1280,height:860},deviceScaleFactor:2})
 p.setDefaultTimeout(7000)
 const remote=[],errors=[]
 p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().includes('tauri.localhost'))remote.push(r.url())})
 p.on('pageerror',e=>errors.push(e.message))
 if(!native)await p.goto(pathToFileURL(resolve('Personal Pet.html')).href)
 await p.waitForSelector('#pet canvas')
 await p.waitForTimeout(320)
 assert.equal(await p.title(),'Personal Pet')
 if(!native)assert.equal(await p.locator('.brand').innerText(),'Personal Pet')
 await p.evaluate(()=>{
   const api=window.KuroRenderer
   const draw=api.drawScene
   api.drawScene=function(ctx,skin,s,o){
     const result=draw.call(this,ctx,skin,s,o)
     window.frame={x:s.leftPaw.x,y:s.leftPaw.y, dx:s.mouseOffsetX,dy:s.mouseOffsetY,opacity:s.mouseOpacity,left:s.mousePressLeft,right:s.mousePressRight,
       gaze:s.eyeGazeX,show:!o.hideDesk&&!o.hideMouse,active:!!s.leftPawActive}
     return result
   }
 })
 const pet=p.locator('#pet')
 const {x,y,width,height}=await pet.boundingBox()
 const move=async(a,b)=>{
   await p.mouse.move(x+width*a,y+height*b)
   await p.waitForFunction(sign=>window.frame?.active&&Math.abs(window.frame.x-78-window.frame.dx)<.1&&window.frame.opacity===1&&window.frame.dx*sign>3&&window.frame.gaze*sign>.16,Math.sign(a-.5))
   await p.waitForTimeout(140)
 }
 async function snap(key) {
   const f=await p.evaluate(()=>{
     const canvas=document.querySelector('#pet canvas')
     const W=canvas.width,H=canvas.height
     const data=canvas.getContext('2d').getImageData(0,0,W,H).data
     let mint=0,honey=0
     for(let i=0;i<data.length;i+=4){
       if(data[i+3]<220)continue
       if(Math.abs(data[i]-80)<4&&Math.abs(data[i+1]-203)<4&&Math.abs(data[i+2]-183)<4)mint++
       if(Math.abs(data[i]-255)<4&&Math.abs(data[i+1]-163)<4&&Math.abs(data[i+2]-95)<4)honey++
     }
     return {...window.frame,mint,honey,W,H,image:canvas.toDataURL()}
   })
   writeFileSync(dir+'/'+prefix+'-'+key+'.png',Buffer.from(f.image.split(',')[1],'base64'))
   delete f.image
   report[key]=f
   console.log(key,JSON.stringify(f))
   return f
 }
 await move(.29,.37)
 const start=await snap('point')
 await move(.68,.61)
 const rest=await snap('rest')
 assert.ok(start.show&&start.dx< -2&&start.gaze< -.1)
 assert.ok(rest.show&&rest.dx>2&&rest.gaze>.1)
 assert.ok(rest.x>start.x+5)
 for(const key of ['left','right']){
   await p.mouse.down({button:key})
   await p.waitForFunction(key=>window.frame?.[key]===1,key)
   await p.waitForTimeout(110)
   const hit=await snap(key)
   const pressedRect=await pet.boundingBox()
   await p.mouse.up({button:key})
   assert.deepEqual(pressedRect,{x,y,width,height},'only the paw and mouse button may move: '+key)
   assert.ok(hit.show&&hit[key]>.9&&hit.active&&hit.y>rest.y+4)
   assert.ok(key==='left'?hit.mint>rest.mint+8&&hit.honey===rest.honey:hit.honey>rest.honey+8&&hit.mint===rest.mint,'side-specific cap pixels')
   assert.deepEqual([hit.W,hit.H],[start.W,start.H])
   await p.waitForFunction(key=>window.frame?.[key]===0,key)
   await p.waitForTimeout(120)
   const up=await snap(key+'-up')
   assert.equal(up[key],0)
   if(key==='left')assert.equal(await p.getAttribute('main','data-state'),'pet')
   if(key==='right'&&native){
     assert.equal(await p.locator('[data-pet-menu]').count(),1)
     await p.keyboard.press('Escape')
   }
 }
 await p.waitForTimeout(1630)
 const idle=await snap('idle')
 assert.equal(idle.show,false)
 assert.equal(idle.active,false)
 const rect=await pet.boundingBox()
 assert.deepEqual(rect,{x,y,width,height})
 if(!native){
   for(const w of [320,375,830,1100]){
     await p.setViewportSize({width:w,height:820})
     assert.equal(await p.locator('.brand').innerText(),'Personal Pet')
     assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   }
 }
 assert.deepEqual(errors,[])
 assert.deepEqual(remote,[])
 report.pass=true
 console.log('PASS: pointer, paw, independent button pixels, keyboard-free idle, fixed size, brand')
}finally{
 writeFileSync(dir+'/'+prefix+'-mouse.json',JSON.stringify(report,null,2))
 await browser.close()
}
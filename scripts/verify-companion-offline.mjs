import {createRequire} from 'node:module'
import {strict as a} from 'node:assert'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const require=createRequire((process.env.PET_PLAYWRIGHT_ROOT??process.cwd())+'/package.json')
const {chromium}=require('playwright')
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking']})
try{
 const p=await browser.newPage({viewport:{width:1080,height:960}})
 p.setDefaultTimeout(5500)
 const remote=[],errors=[]
 p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))remote.push(r.url())})
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(pathToFileURL(resolve('Personal Pet.html')).href)
 const pet=p.locator('#pet')
 await pet.waitFor()
 const initial=await pet.boundingBox()
 await p.click('[data-size-down]')
 a.ok((await pet.boundingBox()).width<initial.width)
 await p.click('[data-size-reset]')
 a.equal((await pet.boundingBox()).width,initial.width)
 await p.click('[data-size-up]')
 a.ok((await pet.boundingBox()).width>initial.width)
 const r=await pet.boundingBox()
 await p.mouse.move(r.x+r.width/2,r.y+r.height/2)
 await p.mouse.down();await p.mouse.move(r.x+r.width/2+31,r.y+r.height/2+33,{steps:3});await p.mouse.up()
 a.notEqual(await p.getAttribute('main','data-state'),'pet')
 const moved=await pet.boundingBox()
 a.ok(moved.x>r.x&&moved.y>r.y)
 await p.reload();await p.waitForSelector('[data-scale="110"]');await p.waitForTimeout(200)
 a.deepEqual(await pet.boundingBox(),moved)
 await p.click('[data-center]')
 a.deepEqual(await pet.boundingBox(),r)
 await pet.click();await p.waitForSelector('main[data-state=pet]')
 await p.click('#autoplay')
 await p.waitForSelector('canvas[data-kuro-action]',{timeout:8200})
 await p.click('[data-pose-demo=turnPage]')
 await p.waitForTimeout(1500)
 a.equal(await p.getAttribute('canvas','data-kuro-action'),'turnPage')
 await p.click('#quiet')
 await p.waitForTimeout(3500)
 a.equal(await p.getAttribute('canvas','data-kuro-action'),null)
 await p.reload();await p.waitForSelector('main[data-autoplay=false]')
 for(const w of [320,375,412,600,741,900,1100]){
   await p.setViewportSize({width:w,height:820})
   for(const size of [160,70]){
     await p.locator('[data-size-reset]').click()
     await p.locator(size===160?'[data-size-up]':'[data-size-down]').click({clickCount:size===160?6:3})
     a.equal(await p.getAttribute('main','data-scale'),String(size))
     a.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+w)
   }
 }
 a.deepEqual(errors,[]);a.deepEqual(remote,[])
 console.log('PASS: browser placement, restore, centering, tap, scale 70–160, manual priority, quiet & auto defaults, 320–1100, no requests')
} finally{await browser.close()}

/* Isolated, real-canvas preview check. No desktop inputs or remote websites are needed. */
const assert=require('node:assert/strict')
const {existsSync,mkdirSync,writeFileSync}=require('node:fs')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require(process.env.PET_QA_PLAYWRIGHT||'playwright')
const edge=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles].filter(Boolean).map(p=>resolve(p,'Microsoft/Edge/Application/msedge.exe')).find(existsSync)
const sets=[
 [['pet',2100],['hunt',2400],['pounce',1900],['type',2200],['wink',2000],['groom',2450],['stretch',2500],['look',2300],['ears',2100],['tail',2050],['doze',4100]],
 [['read',3250],['turnPage',3000],['browse',3450],['eatFish',3600],['catchFish',3850],['fish',4200]],
 [['slowBlink',2100],['yawn',2850],['surprise',2050],['curious',2350]],
]
const out=resolve(process.argv[3]||'candidate/gesture-evidence')
mkdirSync(out,{recursive:true})
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:edge})
 try{
  const page=await browser.newPage({viewport:{width:900,height:850},reducedMotion:'no-preference'})
  const errors=[],requests=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())})
  await page.clock.install({time:new Date('2030-01-01T00:00:00Z')})
  await page.clock.pauseAt(new Date('2030-01-01T00:00:10Z'))
  await page.goto(pathToFileURL(resolve(process.argv[2]||'Personal Pet.html')).href)
  await page.locator('#settings-tab-theatre').evaluate(n=>n.click())
  const art=page.locator('#pet canvas.kuro-art').first()
  const geometry=()=>art.evaluate(n=>[n.width,n.height,n.getBoundingClientRect().width,n.getBoundingClientRect().height])
  const initial=await geometry()
  assert.equal(await page.locator('[data-pose-demo]').count(),21)
  for(const [group,ids] of sets.entries()){
   const rows=[]
   for(const [id,span] of ids){
    await page.locator('[data-pose-demo="'+id+'"]').evaluate(n=>n.click())
    const frames=[];let last=0
    for(const ratio of [.13,.31,.53,.76,.91]){
     const t=Math.round(span*ratio)
     await page.clock.runFor(t-last);last=t
     assert.equal(await art.getAttribute('data-kuro-action'),id)
     assert.deepEqual(await geometry(),initial)
     frames.push(await art.evaluate(n=>n.toDataURL()))
    }
    assert.ok(new Set(frames).size>=3,id+' must move across its beats')
    rows.push({id,frames})
   }
   const sheet=await page.evaluate(async rows=>{
    const c=document.createElement('canvas'),w=165,h=152
    c.width=5*w;c.height=h*rows.length
    const g=c.getContext('2d')
    for(const [r,{id,frames}] of rows.entries())for(const [i,src] of frames.entries()){
     const im=new Image();im.src=src;await im.decode()
     const x=i*w,y=r*h
     g.fillStyle='#f7eee0';g.fillRect(x,y,w-1,h-1);g.drawImage(im,x+11,y+4,142,126)
     g.fillStyle='#4c382a';g.font='11px system-ui';g.fillText(id+' / '+[13,31,53,76,91][i]+'%',x+8,y+h-8)
    }
    return c.toDataURL()
   },rows)
   writeFileSync(resolve(out,'gestures-'+group+'.png'),Buffer.from(sheet.split(',')[1],'base64'))
  }
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.clock.runFor(200)
  assert.ok(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches))
  for(const [id] of sets.flat()){
   await page.locator('[data-pose-demo="'+id+'"]').evaluate(n=>n.click())
   await page.clock.runFor(125);const first=await art.evaluate(n=>n.toDataURL())
   await page.clock.runFor(280)
   assert.equal(await art.getAttribute('data-kuro-action'),id)
   assert.ok(first===await art.evaluate(n=>n.toDataURL()),id+' reduced motion snapshot must not advance')
  }
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[])
  writeFileSync(resolve(out,'summary.json'),JSON.stringify({gestures:21,frames:105,reduced:21,geometry:initial,networkRequests:0},null,2))
  console.log('21 real theatre previews / 105 frames / 21 reduced stills / unchanged canvas dimensions')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

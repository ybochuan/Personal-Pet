/* Compare the actual Vue canvas before/after, with all text outside the canvas excluded.
 * Usage: node ambient-qa/occasion-motion-compare.cjs before.html after.html output-dir
 */
const assert=require('node:assert/strict')
const {existsSync,mkdirSync,writeFileSync}=require('node:fs')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require(process.env.PET_QA_PLAYWRIGHT||'playwright')
const browserPath=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles]
  .filter(Boolean).map(p=>resolve(p,'Microsoft/Edge/Application/msedge.exe')).find(existsSync)
const plan=[
 ['holiday-dragon-boat',[720,1960,4400,5730,6510]],
 ['anniversary-birthday',[800,2200,3460,3800,4070,4740,5520],3460],
 ['todo-soon',[320,760,1470,2070]],
 ['todo-due',[300,830,1520,2020]],
 ['todo-done',[650,1550,2770,3480]],
 ['holiday-mid-autumn',[820,2140,3190,4590,5570]],
 ['holiday-halloween',[720,2080,3200,4310,5240]],
 ['bili-tutorial',[240,740,1210,1720,2210],undefined,'data-kuro-action','turnPage'],
 ['lanrag-research',[240,740,1210,1720,2210],undefined,'data-kuro-action','read'],
 ['codex-working',[240,740,1210,1720,2580,3170],undefined,'data-kuro-event','thinking'],
]
const paths=process.argv.slice(2,4)
assert.equal(paths.length,2)
const out=resolve(process.argv[4]||'candidate/occasion-motion-compares')
mkdirSync(out,{recursive:true})
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:browserPath})
 try{
  const compare=[]
  for(const path of paths){
   const page=await browser.newPage({viewport:{width:900,height:820},deviceScaleFactor:1,reducedMotion:'no-preference'})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   // Seed ambient idle variation so identical rehearsals are a meaningful control.
   await page.addInitScript(()=>{let seed=49;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)})
   await page.clock.install({time:new Date('2030-01-01T00:00:00Z')})
   await page.clock.pauseAt(new Date('2030-01-01T00:00:10Z'))
   await page.goto(pathToFileURL(resolve(path)).href)
   await page.locator('#settings-tab-theatre').evaluate(n=>n.click())
   await page.locator('#kuro-stories summary').first().evaluate(n=>n.click())
   await page.locator('.occasion-preview-phase select').selectOption('day')
   const art=page.locator('canvas.kuro-art').first()
   const measure=()=>art.evaluate(n=>{const r=n.getBoundingClientRect();return [n.width,n.height,r.width,r.height]})
   const size=await measure()
   const data=[]
   for(const [id,times,tap,attribute='data-occasion',target=id] of plan){
    const button=page.locator('[data-story="'+id+'"]')
    await button.evaluate(n=>{n.closest('details').open=true;n.click()})
    if(attribute!=='data-occasion'){
     for(let i=0;i<250&&(await art.getAttribute(attribute))!==target;i++)await page.clock.runFor(40)
     assert.equal(await art.getAttribute(attribute),target,'scenario enters actual '+target+' cue')
    }
    let elapsed=0
    const frames=[]
    for(const t of times){
     await page.clock.runFor(t-elapsed)
     assert.equal(await art.getAttribute(attribute),target,id+' @ '+t)
     assert.deepEqual(await measure(),size)
     frames.push(await art.evaluate(n=>n.toDataURL()))
     if(t===tap)await page.locator('#pet').evaluate(n=>n.click())
     elapsed=t
    }
    data.push({id,times,frames,size})
   }
   assert.deepEqual(errors,[])
   compare.push(data)
   await page.close()
  }
  const reports=[]
  const canvasPage=await browser.newPage()
  for(let i=0;i<plan.length;i++){
   const [before,after]=compare.map(a=>a[i])
   assert.deepEqual(before.size,after.size)
   const result=await canvasPage.evaluate(async ({before,after})=>{
    const probe=document.createElement('canvas')
    probe.width=before.size[0];probe.height=before.size[1]
    const pixels=probe.getContext('2d',{willReadFrequently:true})
    async function decode(src){
     const img=new Image();img.src=src;await img.decode()
     pixels.clearRect(0,0,probe.width,probe.height)
     pixels.drawImage(img,0,0)
     return pixels.getImageData(0,0,probe.width,probe.height).data
    }
    const distances=[]
    for(let i=0;i<before.frames.length;i++){
     const a=await decode(before.frames[i]),b=await decode(after.frames[i]);let changed=0
     for(let j=0;j<a.length;j+=4){
      const alphaA=a[j+3]/255,alphaB=b[j+3]/255
      if(Math.max(Math.abs(a[j+3]-b[j+3]),Math.abs(alphaA*a[j]-alphaB*b[j]),Math.abs(alphaA*a[j+1]-alphaB*b[j+1]),Math.abs(alphaA*a[j+2]-alphaB*b[j+2]))>28)changed++
     }
     distances.push(100*changed/(a.length/4))
    }
    const w=164,h=156,c=document.createElement('canvas')
    c.width=after.times.length*w;c.height=2*h
    const g=c.getContext('2d')
    for(const [row,data] of [before,after].entries()){
     for(const [i,src] of data.frames.entries()){
      const img=new Image();img.src=src;await img.decode()
      const x=i*w,y=row*h
      g.fillStyle='#f7eee0';g.fillRect(x,y,w-1,h-1)
      g.drawImage(img,x+11,y+5,142,126)
      g.fillStyle='#443126';g.font='11px system-ui'
      g.fillText((row?'After':'Before')+' / '+data.times[i]+' ms',x+9,y+146)
     }
    }
    return {png:c.toDataURL(),distances}
   },{before,after})
   writeFileSync(resolve(out,after.id+'.png'),Buffer.from(result.png.split(',')[1],'base64'))
   reports.push({id:after.id,frames:after.frames.length,changedPercent:result.distances.map(n=>+n.toFixed(3)),size:after.size})
  }
  writeFileSync(resolve(out,'comparisons.json'),JSON.stringify(reports,null,2))
  console.log(reports.map(r=>r.id+': '+r.changedPercent.join(', ')+'% signal across sample beats').join('\n'))
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

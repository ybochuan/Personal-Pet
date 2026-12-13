/* Opt-in visual QA: set PET_QA_PLAYWRIGHT to the absolute path of an installed package. */
const assert=require('node:assert/strict')
const {mkdirSync,writeFileSync,existsSync}=require('node:fs')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const {chromium}=require(process.env.PET_QA_PLAYWRIGHT||'playwright')
const edge=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles].filter(Boolean)
  .map(root=>resolve(root,'Microsoft/Edge/Application/msedge.exe')).find(existsSync)
const out=resolve(process.argv[3]||'candidate/occasion-evidence')
mkdirSync(out,{recursive:true});

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:edge})
 try {
  const page=await browser.newPage({viewport:{width:1040,height:900},reducedMotion:'no-preference'})
  const errors=[], assets=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))assets.push(r.url())})
  await page.clock.install()
  await page.goto(pathToFileURL(resolve(process.argv[2]||'Personal Pet.html')).href)
  await page.getByRole('tab',{name:/\u5267\u573a/}).click()
  await page.locator('#kuro-stories summary').first().click()
  const art=page.locator('canvas.kuro-art').first()
  const allIds=await page.locator('[data-story]').evaluateAll(buttons=>buttons.map(n=>n.dataset.story)
   .filter(id=>/^(holiday|anniversary|todo)-/.test(id)))
  assert.equal(allIds.length,37)
  const ids=process.env.PET_SCENES?process.env.PET_SCENES.split(','):allIds
  const expected=ids.reduce((n,id)=>n+(id.startsWith('todo-')?1:4),0)
  const rows=[], original=await art.evaluate(c=>[c.width,c.height])
  for(const id of ids){
   const button=page.locator('[data-story="'+id+'"]')
   await button.evaluate(n=>n.closest('details').open=true)
   const stages=id.startsWith('todo-')?['day']:['7d','3d','1d','day']
   for(const phase of stages){
    await page.locator('.occasion-preview-phase select').selectOption(phase)
    await button.evaluate(n=>n.click())
    await page.clock.runFor(400)
    const one=await art.evaluate(n=>({id:n.dataset.occasion,geometry:[n.width,n.height],data:n.toDataURL()}))
    await page.clock.runFor(650)
    const two=await art.evaluate(n=>n.toDataURL())
    assert.equal(one.id,id,id+' '+phase+' compositor')
    assert.deepEqual(one.geometry,original)
    await page.clock.runFor(650)
    const three=await art.evaluate(n=>n.toDataURL())
    const variation=new Set([one.data,two,three]).size
    if(id==='holiday-ghost')assert.equal(variation,1,'quiet Zhongyuan holds a still')
    else assert.ok(variation>1,id+' '+phase+' should move')
    rows.push({id,phase,png:three})
   }
  }
  assert.equal(rows.length,expected)
  assert.equal(new Set(rows.map(r=>r.png)).size,expected,'all scene/phase frames should differ')
  await page.emulateMedia({reducedMotion:'reduce'})
  const birthday=page.locator('[data-story="anniversary-birthday"]')
  await birthday.evaluate(n=>n.closest('details').open=true)
  await page.locator('.occasion-preview-phase select').selectOption('day')
  await birthday.evaluate(n=>n.click())
  await page.clock.runFor(500)
  assert.equal(await art.getAttribute('data-occasion'),'anniversary-birthday')
  const lit=await art.evaluate(n=>n.toDataURL())
  await page.clock.runFor(550)
  assert.equal(await art.evaluate(n=>n.toDataURL()),lit,'reduced motion must hold a still')
  await page.locator('#pet').evaluate(n=>n.click())
  await page.clock.runFor(140)
  assert.notEqual(await art.evaluate(n=>n.toDataURL()),lit,'candle changes after intentional click')
  const before=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes('occasion')||k.includes('task-scene')))
  assert.deepEqual(before,[],'preview did not create real entries')
  for(const [kind,group] of Object.entries(Object.groupBy(rows,r=>r.id.split('-')[0]))){
   const png=await page.evaluate(async ({rows,kind})=>{
    const canvas=document.createElement('canvas'), cols=kind==='todo'?5:4,w=222,h=165
    canvas.width=w*cols;canvas.height=h*Math.ceil(rows.length/cols)
    const g=canvas.getContext('2d')
    for(let i=0;i<rows.length;i++){
     const r=rows[i],x=i%cols*w,y=Math.floor(i/cols)*h,img=new Image()
     img.src=r.png;await img.decode()
     g.fillStyle=i%2?'#f5ede2':'#fff9f0';g.fillRect(x,y,w-1,h-1)
     g.drawImage(img,x+32,y+8,156,138)
     g.fillStyle='#423024';g.font='11px system-ui'
     g.fillText(r.id+' / '+r.phase,x+7,y+h-10)
    }
    return canvas.toDataURL()
   },{rows:group,kind})
   writeFileSync(resolve(out,kind+'.png'),Buffer.from(png.split(',')[1],'base64'))
  }
  assert.deepEqual(errors,[]);assert.deepEqual(assets,[])
  writeFileSync(resolve(out,'preview.json'),JSON.stringify({scenes:ids.length,stageCombinations:rows.length,motionChecked:true,reducedMotionStill:true,birthdayClick:true,previewNoStorage:true,native:false},null,2))
  console.log(ids.length+' rehearsals / '+expected+' scene-phase combinations: distinct moving frames, constant canvas size, no actual reminder writes.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
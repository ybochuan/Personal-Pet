import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classifyLocalRoleCue, sampleLocalRoleMotion, drawLocalRoleAccent } from '../src/local-role-motion.ts'

const cues = ['idle', 'notice', 'greet', 'sleep', 'wake', 'thinking', 'success', 'snow', 'rain', 'tap', 'context']
const neutral = {x:0, y:0, rotate:0, scale:1, accent:null}
function visual({x,y,rotate,scale,accent}) { return {x,y,rotate,scale,accent} }

test('the eleven scene names survive classification; real foreground and task events take priority over weather', () => {
  for (const cue of cues) assert.equal(classifyLocalRoleCue({eventId:cue}), cue)
  for (const eventId of ['task.done', 'task.finished', 'todo-done']) {
    assert.equal(classifyLocalRoleCue({eventId,pose:'wink',weatherCode:75}), 'success')
  }
  for (const pose of ['sleep', 'wake', 'pet']) {
    assert.equal(classifyLocalRoleCue({pose,eventId:'task.done',weatherCode:80}), pose === 'pet' ? 'tap' : pose)
  }
  assert.equal(classifyLocalRoleCue({pose:'idle',eventId:'task.failed'}),'notice')
  assert.equal(classifyLocalRoleCue({pose:'notice',eventId:'office-word'}),'context')
  assert.equal(classifyLocalRoleCue({pose:'drowsy',weatherCode:'snow'}),'sleep')
  assert.equal(classifyLocalRoleCue({pose:'focus',weatherCode:'rain'}),'thinking')
  assert.equal(classifyLocalRoleCue({pose:'idle',eventId:'slowBlink'}),'greet')
  assert.equal(classifyLocalRoleCue({eventId:'__proto__'}),'idle')
  assert.equal(classifyLocalRoleCue({}),'idle')
})

test('use actual weather scenes and WMO codes but never turn clear weather into precipitation', () => {
  for (const weatherCode of [71,73,75,77,85,86,'cold','light-snow','snow-showers','snow-grains']) {
    assert.equal(classifyLocalRoleCue({weatherCode,pose:'idle'}),'snow')
  }
  for (const weatherCode of [51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,97,99,'rain','drizzle','rain-showers','heavy-rain']) {
    assert.equal(classifyLocalRoleCue({weatherCode,pose:'idle'}),'rain')
  }
  for (const weatherCode of [0,1,2,3,'rain-clears','forecast-rain','forecast-snow',NaN,100]) {
    assert.equal(classifyLocalRoleCue({weatherCode}),'idle')
  }
})

test('all motion fits the foot pivot budget, eases continuously and returns home without an extra effect', () => {
  const fingerprints=new Set()
  for (const cue of [...cues,'drowsy']) {
    const start=sampleLocalRoleMotion(cue,0)
    assert.deepEqual(visual(start),neutral)
    assert.ok(start.durationMs>0 && start.durationMs<=6500)
    assert.equal(start.loop,['idle','sleep','drowsy'].includes(cue))
    let last=start
    const seen=new Set()
    for(let ms=0;ms<=start.durationMs;ms+=8){
      const frame=sampleLocalRoleMotion(cue,ms)
      const {x,y,rotate,scale,accent}=frame
      assert.ok(Math.abs(x)<=.02 && Math.abs(y)<=.02 && Math.abs(rotate)<=3 && scale>=.975 && scale<=1.02)
      assert.ok(Math.abs(last.rotate-rotate)<.47 && Math.abs(last.y-y)<.004 && Math.abs(last.scale-scale)<.006)
      if(accent){
        assert.ok(accent.x>=.03 && accent.x<=.97 && accent.y>=.03 && accent.y<=.97)
        assert.ok(accent.opacity>0 && accent.opacity<=1 && accent.progress>=0 && accent.progress<=1)
        seen.add(accent.kind)
      }
      last=frame
    }
    assert.ok(seen.size<=1)
    assert.deepEqual(visual(sampleLocalRoleMotion(cue,start.durationMs)),neutral)
    if(start.loop) assert.deepEqual(sampleLocalRoleMotion(cue,start.durationMs+420),sampleLocalRoleMotion(cue,420))
    else assert.deepEqual(visual(sampleLocalRoleMotion(cue,start.durationMs+420)),neutral)
    fingerprints.add(JSON.stringify(visual(sampleLocalRoleMotion(cue,420))))
  }
  assert.equal(fingerprints.size,cues.length+1)
})

test('anticipation precedes the reward, and weather tells two different stories', () => {
  const reward=t=>sampleLocalRoleMotion('task.done',t)
  assert.ok(reward(140).scale<1)
  assert.equal(reward(140).accent,null)
  assert.ok(reward(370).y<0)
  assert.equal(reward(470).accent?.kind,'spark')
  const fall=(cue,t)=>sampleLocalRoleMotion(cue,t).accent
  assert.ok(fall('rain',540).y > fall('rain',290).y)
  assert.ok(fall('snow',830).y > fall('snow',290).y)
  assert.notEqual(fall('snow',830).x,fall('snow',290).x)
})

test('no replay from malformed clocks, unknown cues or suspended motion', () => {
  for (const elapsed of [NaN,Infinity,-1,-Infinity]) {
    assert.deepEqual(visual(sampleLocalRoleMotion('tap',elapsed)),neutral)
  }
  for (const flag of ['paused','quiet','reducedMotion']) {
    for (const cue of cues) assert.deepEqual(sampleLocalRoleMotion(cue,470,{[flag]:true}),{...neutral,durationMs:0,loop:false})
  }
  for (const cue of ['__proto__','bogus','constructor']) assert.deepEqual(visual(sampleLocalRoleMotion(cue,460)),neutral)
})

test('accent renderer tolerates null and zero bounds, paints inside a balanced canvas save/restore', () => {
  let draws=0, stack=0
  const ctx=new Proxy({globalAlpha:.65,
    save(){stack++},restore(){stack--},
    stroke(){assert.equal(stack,1);draws++},fill(){assert.equal(stack,1);draws++},
  },{get:(obj,key)=>obj[key]??((...args)=>{for(const arg of args)if(typeof arg==='number')assert.ok(Number.isFinite(arg))})})
  drawLocalRoleAccent(ctx,null,200,300)
  const kinds=new Set()
  for(const cue of cues) {
    for(let ms=100;ms<5000;ms+=190){
      const {accent}=sampleLocalRoleMotion(cue,ms)
      if(!accent||kinds.has(accent.kind))continue
      const before=draws
      drawLocalRoleAccent(ctx,accent,0,200)
      assert.equal(draws,before)
      drawLocalRoleAccent(ctx,accent,200,300)
      assert.ok(draws>before)
      assert.equal(stack,0)
      kinds.add(accent.kind)
    }
  }
  assert.deepEqual([...kinds].sort(),['curl','drop','flake','glint','spark','sun','thought'])
})

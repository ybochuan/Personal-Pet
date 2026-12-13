import test from 'node:test'
import assert from 'node:assert/strict'
import {dailyGesture,typingBeat,dailyStill} from '../src/kuro-daily-gestures.ts'
const g=(id,t)=>dailyGesture(id,t)
test('petting pauses before leaning in; hunting locks without a reach, pounce braces and lands',()=>{
 assert.equal(g('pet',.09).rig.petHead,0)
 assert.ok(g('pet',.92).rig.petHead>.8)
 assert.equal(g('hunt',1.1).rig.leftPawActive,false)
 assert.ok(g('hunt',1.1).body.hunt>.73)
 assert.ok(g('pounce',.44).body.shift<0)
 assert.ok(g('pounce',.66).body.shift>20)
 assert.ok(g('pounce',.96).rig.leftPawActive)
 assert.ok(!g('pounce',1.85).rig.leftPawActive)
})
test('blink and greeting are spatially distinct, yawn starts with an inhale, recovery is independent',()=>{
 assert.ok(g('wink',.45).rig.blinkProgress>.7)
 assert.ok(g('wink',.75).rig.blinkProgress<.1)
 assert.ok(g('slowBlink',.83).rig.blinkProgress>.9)
 assert.ok(g('slowBlink',.83).body.headY>2)
 assert.equal(g('yawn',.32).body.mouth,0)
 assert.ok(g('yawn',1.1).body.mouth>.7)
 assert.ok(g('surprise',.29).body.shift< -12)
 assert.ok(g('curious',.62).body.shift>0)
})
test('groom crosses the cheek, stretching plants both paws, listening turns eyes only after ears',()=>{
 assert.notEqual(g('groom',.65).rig.leftPaw.x,g('groom',.9).rig.leftPaw.x)
 const stretch=g('stretch',1.2).rig
 assert.ok(stretch.leftPaw.x<140&&stretch.rightPaw.x>230)
 assert.ok(Math.abs(g('ears',.25).rig.earTwitch)>3)
 assert.equal(g('ears',.25).body.yaw,0)
 assert.ok(g('ears',.84).body.yaw>.3)
 assert.ok(g('look',.52).body.yaw<0&&g('look',1.36).body.yaw>0)
 assert.ok(g('tail',.55).rig.tailFlickX>0&&g('tail',.9).rig.tailFlickX<0)
 assert.ok(g('doze',1.8).body.sleep>.8&&g('doze',3.95).body.sleep<.1)
})
test('typing has a pause and deterministic key order, still poses keep an identifiable beat',()=>{
 assert.equal(typingBeat(.33),0)
 assert.equal(typingBeat(.64),2)
 assert.equal(typingBeat(.96),2)
 assert.equal(typingBeat(1.55),4)
 for(const id of ['pet','hunt','pounce','type','wink','groom','stretch','look','ears','tail','doze','slowBlink','yawn','surprise','curious']){
  const x=g(id,dailyStill(id))
  assert.ok(x&&Object.values({...x.body,...x.rig}).every(v=>typeof v==='number'?Number.isFinite(v):!!v||v===false))
 }
 assert.equal(g('read',1),undefined)
})
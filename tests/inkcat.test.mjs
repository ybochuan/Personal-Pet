import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {assessCatPulse,catPoseOr} from '../src/runtime.ts'
const pulse=(x,y,t)=>({x,y,t})
test('a nearby fast reversal can trigger hunting; approach, noise and paused input cannot',()=>{
 const a=pulse(0,0,0),b=pulse(42,0,55),c=pulse(1,0,106)
 assert.equal(assessCatPulse(a,b,c,70),true)
 assert.equal(assessCatPulse(a,b,pulse(85,0,106),70),false)
 assert.equal(assessCatPulse(a,b,pulse(1,0,301),70),false)
 assert.equal(assessCatPulse(a,pulse(3,0,55),pulse(1,0,106),70),false)
 assert.equal(assessCatPulse(a,b,c,150),false)
})
test('optional state falls back for untouched old role packs',()=>{
 assert.equal(catPoseOr({idle:'idle.svg',hunt:'hunt.svg'},'hunt','notice'),'hunt')
 assert.equal(catPoseOr({idle:'idle.svg'},'hunt','notice'),'notice')
})
test('original dark cat includes distinct offline assets for every expressible pose',()=>{
 const d=new URL('../public/characters/inkcat/',import.meta.url)
 const p=JSON.parse(readFileSync(new URL('pet.json',d),'utf8'))
 const actions=['idle','drowsy','sleep','wake','notice','recoil','focus','pet','hunt','pounce','type','stretch','wink','groom']
 assert.deepEqual(Object.keys(p.actions).sort(),actions.sort())
 assert.equal(readdirSync(d).filter(f=>f.endsWith('.svg')).length,14)
 const bodies=Object.values(p.actions).map(name=>readFileSync(new URL(name,d),'utf8'))
 assert.equal(new Set(bodies).size,14)
 assert.ok(bodies.every(s=>s.startsWith('<svg')&&!/<script|foreignObject|(?:href|src)\s*=|onload=/i.test(s)))
 assert.ok(bodies.some(s=>s.includes('id="face-layers"')&&s.includes('id="gaze"')))
})

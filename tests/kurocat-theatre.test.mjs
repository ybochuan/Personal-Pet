import {strict as a} from 'node:assert'
import {test} from 'node:test'
import * as m from '../src/kuro-motion.ts'
import {readFileSync as read} from 'node:fs'
test('only KuroCat is shipped as an active role',()=>{
 const ids=JSON.parse(read(new URL('../public/characters/index.json',import.meta.url),'utf8')).map(x=>x.id)
 a.deepEqual(ids,['inkcat'])
})
test('theatre includes 21 labeled cues with time to see their strongest frame',()=>{
 const cues=m.theatreCues??[]
 a.equal(cues.length,21)
 for(const q of cues){a.ok(q.ms>=1550&&q.ms<=4300);a.ok(q.label.length>=2)}
})
test('visual peaks separate pounce, grooming, look, wink, tail and doze',()=>{
 const f=m.theatreFrame
 a.equal(typeof f,'function')
 a.ok(f('pounce',.52).shift>15)
 a.ok(f('groom',.56).paw>.7)
 a.ok(f('look',.25).yaw<-.6 && f('look',.92).yaw>.6)
 a.ok(f('wink',.4).blink>.8)
 a.ok(f('tail',.46).tail>.7)
 a.ok(f('doze',1.7).sleep>.8)
})


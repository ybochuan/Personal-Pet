import {test} from 'node:test'
import {strict as a} from 'node:assert'
import * as m from '../src/kuro-motion.ts'
test('six narrated scenes set exact desk props and retain ordinary typing',()=>{
 const scenes=(m.theatreCues??[]).filter(c=>c.id==='read'||c.id==='turnPage'||c.id==='browse'||c.id==='eatFish'||c.id==='catchFish'||c.id==='fish')
 a.equal(scenes.length,6)
 a.equal(m.sceneKind('type'),undefined)
 a.equal(m.sceneKind('read'),'book')
 a.equal(m.sceneKind('browse'),'screen')
 a.equal(m.sceneKind('eatFish'),'plate')
 a.equal(m.sceneKind('catchFish'),'pond')
 a.equal(m.sceneKind('fish'),'rod')
})
test('turn, scroll, bite, catch and fishing have distinct temporal beats',()=>{
 a.equal(typeof m.sceneBeat,'function')
 a.ok(m.sceneBeat('turnPage',.41).page<m.sceneBeat('turnPage',1.2).page)
 a.ok(m.sceneBeat('browse',.5).scroll<m.sceneBeat('browse',1.6).scroll)
 a.ok(m.sceneBeat('eatFish',.2).bites<m.sceneBeat('eatFish',2.5).bites)
 a.ok(m.sceneBeat('catchFish',1.3).splash>m.sceneBeat('catchFish',.25).splash)
 a.ok(m.sceneBeat('fish',2.45).lift>m.sceneBeat('fish',1).lift)
})


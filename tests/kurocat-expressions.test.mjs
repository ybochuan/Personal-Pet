import {strict as a} from 'node:assert'
import {test} from 'node:test'
import * as m from '../src/kuro-motion.ts'
import * as r from '../src/local-excerpt.ts'
test('four expressions are physically distinguishable, with pauses and recovery',()=>{
 a.equal(m.expressionIds?.length,4)
 let x=m.theatreFrame('yawn',1);a.ok(x.mouth>.65&&x.both>.45)
 a.ok(m.theatreFrame('yawn',2.6).mouth<.03)
 a.ok(m.theatreFrame('slowBlink',.8).blink>.85)
 a.ok(m.theatreFrame('surprise',.38).stare>.7)
 a.ok(m.theatreFrame('curious',.55).tilt>0&&m.theatreFrame('curious',1.38).tilt<0)
})
test('the local reply can continue from the approved quote without new reads',()=>{
 const p=r.prepareExcerpt('Codex FAIL: 缺少中文转换夹具','code');const reply=r.readExcerpt(p,r.approveExcerpt(p))
 a.match(r.excerptFollowUp?.(reply,0)??'',/中文转换夹具/)
 a.notEqual(r.excerptFollowUp(reply,0),r.excerptFollowUp(reply,1))
})


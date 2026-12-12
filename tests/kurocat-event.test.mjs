import {test} from 'node:test'
import {strict as a} from 'node:assert'
import {events} from '../src/runtime.ts'
import * as m from '../src/kuro-motion.ts'
test('all seven simulations resolve to different props before drafting anything',()=>{
 const k=events.map(x=>m.demoEventPlans?.[x.event]?.prop)
 a.equal(k.filter(Boolean).length,7)
 a.equal(new Set(k).size,7)
 a.equal(m.demoEventPlans.paste.prop,'inbox')
})
test('the story beats have different direction, timing and follow-through',()=>{
 a.equal(typeof m.eventPose,'function')
 a.ok(m.eventPose('site-changed',.5).yaw<-.4)
 a.ok(m.eventPose('click',.38).paw>.7)
 a.ok(m.eventPose('copy',1.05).paw>.65)
 a.ok(m.eventPose('paste',1.05).headY>8)
 a.ok(m.eventPose('file-opened',1.05).pitch>.4)
 a.ok(m.eventPose('answer-ready',1.1).yaw>.4)
 a.ok(m.eventPose('task.finished',.57).headY< -8)
})


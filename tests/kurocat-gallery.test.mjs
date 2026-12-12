import {test} from 'node:test'
import {strict as a} from 'node:assert'
import * as m from '../src/kuro-motion.ts'
test('four sections cover fifteen unique daily scenarios with plans',()=>{
 const g=m.demoGroups??[]
 a.deepEqual(g.map(x=>x.id),['browser','files','qa','system'])
 const ids=g.flatMap(x=>x.events)
 a.equal(new Set(ids).size,15)
 a.ok(ids.every(i=>m.demoEventPlans[i]))
 a.equal(m.demoEventPlans.thinking.prop,'think')
})
test('link click reaches actual fake webpage target before showing destination',()=>{
 a.equal(typeof m.linkBeat,'function')
 a.equal(m.linkBeat(.1).stage,'aim')
 a.equal(m.linkBeat(.45).stage,'activate')
 a.equal(m.linkBeat(.81).stage,'loading')
 a.equal(m.linkBeat(1.26).stage,'destination')
 a.equal(m.demoEventPlans.click.prop,'web-link')
})
test('thinking, editing, progress and failure differ from success',()=>{
 const think=[m.eventPose('thinking',.65),m.eventPose('thinking',1.65)]
 a.ok(think[0].tilt>0&&think[1].tilt<0)
 a.ok([.38,.47,.55,.64,.73].filter(t=>m.eventPose('typing',t).paw>.3).length>=2)
 a.ok(m.eventPose('task.failed',.64).headY<0)
 a.ok(m.eventPose('task.running',1).pitch>.1)
})


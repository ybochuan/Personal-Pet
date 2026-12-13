import test from 'node:test'
import assert from 'node:assert/strict'
import {applyCat25SceneDepth, cat25SceneDepth} from '../src/cat25-scene-depth.ts'

const ids = {
  weather: 'sunny clear-night fog rime-fog drizzle light-rain rain heavy-rain rain-showers violent-showers freezing-drizzle freezing-rain forecast-rain rain-clears passing-cloud overcast wind hot humid cold light-snow snow heavy-snow snow-showers snow-grains forecast-snow forecast-cold sunset thunder severe-thunder hail',
  occasion: 'holiday-spring holiday-mid-autumn holiday-lantern anniversary-birthday anniversary-together anniversary-milestone',
  task: 'todo-created todo-soon todo-due todo-batch todo-overdue todo-snoozed todo-syncing todo-done todo-failed todo-changed',
  event: 'app-switch site-changed click copy paste file-opened answer-ready task.finished office-word office-excel office-slides messenger explorer search download typing save thinking task.running task.failed',
}
const neutral = {earTwitch:0, earFold:0, tailFlickX:0, tailFlickY:0, pupilScale:0}
const limits = {earTwitch:1, earFold:.16, tailFlickX:10, tailFlickY:8, pupilScale:.15}

test('scene depth is finite, bounded, smooth, and returns to rest over a full cycle', () => {
  for (const [family, names] of Object.entries(ids)) for (const id of names.split(' ')) {
    let prev = neutral, active = false
    for (let n=0;n<=120;n++) {
      const deltas = cat25SceneDepth(family, n/120, false, id)
      if (n===0 || n===120) assert.deepEqual(deltas, neutral)
      for(const [key,max] of Object.entries(limits)) {
        assert.ok(Math.abs(deltas[key])<=max, id+' '+key)
        assert.ok(Math.abs(deltas[key]-prev[key]) < max*.23, id+' '+key+' discontinuity')
        if (deltas[key]!==0) active=true
      }
      prev=deltas
    }
    assert.ok(active, id)
  }
})

test('quiet occasions, reduced mode and cancelled timelines keep the authored pose intact', () => {
  const pose = Object.freeze({earFold:.16,pupilScale:.85})
  for (const id of ['holiday-ghost','holiday-qingming','anniversary-memorial','anniversary-quiet']) {
    assert.equal(applyCat25SceneDepth(pose,'occasion',.45,false,id),pose)
  }
  for (const family of Object.keys(ids)) {
    for(const t of [NaN, Infinity, -1, 0, 1, 1.2]) assert.equal(applyCat25SceneDepth(pose,family,t),pose)
    assert.equal(applyCat25SceneDepth(pose,family,.4,true),pose)
    assert.deepEqual(cat25SceneDepth(family,.4,true),neutral)
  }
})

test('adapts to the scene, not a repeating oscillator; task previews agree with live tasks', () => {
  const at = (family,id) => cat25SceneDepth(family,.44,false,id)
  assert.notDeepEqual(at('weather','sunny'),at('weather','rain'))
  assert.notDeepEqual(at('weather','rain'),at('weather','severe-thunder'))
  assert.notDeepEqual(at('event','app-switch'),at('event','office-excel'))
  assert.notDeepEqual(at('occasion','holiday-spring'),at('occasion','anniversary-together'))
  assert.notDeepEqual(at('task','todo-failed'),at('task','todo-done'))
  for (const id of ids.task.split(' ')) assert.deepEqual(at('task',id),at('occasion',id))
})

test('never moves contact points, never writes back, and strong authored reactions take precedence', () => {
  const pose = Object.freeze({
    leftPaw:{x:151,y:212},rightPaw:{x:220,y:198},headOffsetY:7,bodySquash:.92,headTilt:-.2,
    eyeGazeY:.34,blinkProgress:1,earFold:1,earTwitch:-4,tailFlickX:32,tailFlickY:-24,pupilScale:1.65,
  })
  assert.deepEqual(applyCat25SceneDepth(pose,'weather',.43,false,'thunder'),pose)
  const minimal = Object.freeze({leftPaw:pose.leftPaw,rightPaw:pose.rightPaw})
  const first = applyCat25SceneDepth(minimal,'weather',.45,false,'clear-night')
  assert.equal(first.leftPaw,minimal.leftPaw)
  assert.equal(first.rightPaw,minimal.rightPaw)
  assert.ok(first.pupilScale>1)
  assert.equal(applyCat25SceneDepth(minimal,'weather',1,false,'clear-night'),minimal)
  assert.deepEqual(applyCat25SceneDepth(minimal,'weather',.45,false,'clear-night'),first)
})

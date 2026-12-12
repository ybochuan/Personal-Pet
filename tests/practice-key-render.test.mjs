import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const env={window:{},console,Path2D:class{}}
for(const f of ['spec.js','renderer.js'])runInNewContext(readFileSync(new URL('../src/vendor/kurocat/'+f,import.meta.url),'utf8'),env)
const api=env.window.KuroRenderer
const skin=env.window.KuroSpec.resolveSkin(JSON.parse(readFileSync(new URL('../src/vendor/kurocat/black.kurocat',import.meta.url),'utf8')))
test('actual Kuro arm moves to a real keycap, with the original supplied character',()=>{
 const st=api.createDefaultState()
 assert.equal(api.triggerPracticeKey(st,skin,'Q','q'),true)
 assert.equal(Object.keys(st.keyGlow).length,1)
 assert.equal(st.floatingBadges[0].label,'q')
 assert.equal(api.triggerPracticeKey(st,skin,'not a key','X'),false)
 assert.equal(st.floatingBadges.length,1)
 api.clearPracticeKey(st)
 assert.equal(Object.keys(st.keyGlow).length,0)
 assert.equal(st.floatingBadges.length,0)
})
test('global rhythm taps alternate paws without a character badge or randomly selected key',()=>{
 const st=api.createDefaultState()
 api.triggerRhythmTap(st)
 assert.equal(st.leftPawActive,true)
 api.triggerRhythmTap(st)
 assert.equal(st.rightPawActive,true)
 assert.equal(Object.keys(st.keyGlow).length,0)
 assert.equal(st.floatingBadges.length,0)
})
test('private fallback uses an in-canvas star with no physical key glow',()=>{
 const st=api.createDefaultState()
 api.triggerPracticeKey(st,skin,'Q','q')
 api.clearPracticeKey(st)
 api.triggerNeutralKeyBadge(st,'*')
 assert.equal(st.floatingBadges.length,1)
 assert.equal(st.floatingBadges[0].label,'*')
 assert.ok(st.leftPawActive||st.rightPawActive)
 assert.equal(Object.keys(st.keyGlow).length,0)
})

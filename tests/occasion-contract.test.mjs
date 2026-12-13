import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('occasion scenes use their own behind/cat/front compositor without changing canvas geometry',()=>{
 const app=read('src/App.vue'), canvas=read('src/KuroCanvas.vue')
 assert.match(app,/:occasion="occasionScene"/)
 assert.match(canvas,/occasionComposite/)
 assert.match(canvas,/paint\(main,'behind'\)/)
 assert.match(canvas,/drawImage\(catLayer,0,0\)/)
 assert.match(canvas,/paint\(main,'front'\)/)
 assert.match(canvas,/Math\.round\(360\*scale\)/)
 assert.match(canvas,/Math\.round\(320\*scale\)/)
})
test('real occasion notification is acknowledged only after the render, not during preview',()=>{
 const app=read('src/App.vue')
 assert.match(app,/@occasion-shown="acknowledgeOccasion"/)
 assert.match(app,/scene\.source==='preview'/)
 assert.match(app,/markOccasionShown/)
})

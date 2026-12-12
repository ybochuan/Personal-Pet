import {strict as a} from 'node:assert'
import {test} from 'node:test'
import {existsSync} from 'node:fs'
const url=new URL('../src/kuro-stories.ts',import.meta.url)
const stories=existsSync(url)?(await import(url)).kuroStories:[]
test('Codex and video stories use multiple stages, each offering a no-action response',()=>{
 a.equal(stories.length,8)
 a.deepEqual([...new Set(stories.map(s=>s.group))],['Codex','B 站','工作与休息'])
 for(const s of stories){
  a.ok(s.steps.length>=2 && new Set(s.steps.map(x=>x.cue)).size>=2)
  a.ok(s.choices.length>=2&&s.choices.some(x=>x.id==='quiet'))
  a.ok(s.choices.every(x=>typeof x.reply==='string'&&Object.keys(x).sort().join(',')==='id,label,reply'))
 }
})
test('tutorial, comparison and leisure prompts are tailored, not one recycled question',()=>{
 const set=stories.filter(s=>s.group==='B 站')
 a.equal(set.length,3)
 a.equal(new Set(set.map(x=>x.question)).size,3)
 a.match(set.find(x=>x.id==='bili-tutorial').question,/步骤/)
 a.match(set.find(x=>x.id==='bili-review').question,/对比/)
})


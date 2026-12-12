import {strict as a} from 'node:assert'
import {test} from 'node:test'
import {existsSync} from 'node:fs'
const url=new URL('../src/local-excerpt.ts',import.meta.url)
const m=existsSync(url)?await import(url):{}
test('only a specifically approved preview can be interpreted, once',()=>{
 a.equal(typeof m.prepareExcerpt,'function')
 const x=m.prepareExcerpt('Codex FAIL: missing test fixture','code')
 const y=m.prepareExcerpt('different data','code')
 a.equal(m.readExcerpt(x,null),null)
 const g=m.approveExcerpt(x)
 a.equal(m.readExcerpt(y,g),null)
 a.equal(m.readExcerpt(x,g).cue,'task.failed')
 a.equal(m.readExcerpt(x,g),null)
})
test('quoted observation comes from the bounded, redacted text and is relevant',()=>{
 const p=m.prepareExcerpt('视频评测：比较 RTX 4060 的噪音和功耗。\napi_key=SECRET_EXAMPLE_123456789','web')
 a.ok(!p.text.includes('SECRET_EXAMPLE'))
 const r=m.readExcerpt(p,m.approveExcerpt(p))
 a.match(r.quote,/噪音和功耗/)
 a.ok(p.text.includes(r.quote))
 a.match(r.question,/对比/)
 a.equal(r.cue,'search')
 a.equal(m.prepareExcerpt('文'.repeat(9033),'document').text.length,3200)
})
test('empty and binary-like data are not eligible',()=>{
 a.equal(m.prepareExcerpt('   ','auto'),null)
 a.equal(m.prepareExcerpt('ABC\u0000DEF','auto'),null)
})


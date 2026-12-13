import {test} from 'node:test'
import {strict as a} from 'node:assert'
import {readFileSync} from 'node:fs'
const canvas=readFileSync(new URL('../src/KuroCanvas.vue',import.meta.url),'utf8')
const props=readFileSync(new URL('../src/kuro-props.ts',import.meta.url),'utf8')
test('typing uses the KuroCat keyboard and its native paw animation, never a duplicate keyboard prop',()=>{
 a.match(canvas,/const useUpstreamTyping=event==='typing'/)
 a.match(canvas,/const desk=deskVisibility\(\{/)
 a.match(canvas,/typing:useUpstreamTyping\|\|!!props.keyActive/)
 a.match(canvas,/drawCatFrame\(ctx[^\n]+\.\.\.desk\}\)/)
 a.match(canvas,/if\(event&&!useUpstreamTyping\)drawDemoEvent/)
 a.match(canvas,/if\(event&&!useUpstreamTyping&&q\.paw>0\)/)
 a.doesNotMatch(canvas,/if\(event==="typing"\)\{state\.rightPawActive/)
 a.doesNotMatch(props,/case 'typing':\{/)
 a.match(canvas,/renderer\.triggerPracticeKey\(state,skin,key\.cap,key\.badge\)/)
 a.match(canvas,/renderer\.triggerRhythmTap\(state\)/)
 a.doesNotMatch(canvas,/renderer\.triggerKeyTap\(/)
})

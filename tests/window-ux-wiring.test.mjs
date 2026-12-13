import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const ui=read('src/App.vue'),canvas=read('src/KuroCanvas.vue')
test('authorized foreground packet feeds the same rig as manual window preview',()=>{
 assert.match(ui,/parseWindowCue\(raw\)/)
 assert.match(ui,/:window-cue="windowMotion"/)
 assert.match(ui,/data-window-preview/)
 assert.match(canvas,/windowFrame\(props\.windowCue\.event/)
 assert.match(canvas,/drawWindowProp\(ctx,windowPose\)/)
})
test('dock peeks without click capture and tray recall is outside the pet hitbox',()=>{
 assert.match(ui,/@pointerenter="peekPetEdge"/)
 assert.match(ui,/@pointerleave="leaveDock"/)
 assert.match(ui,/listen<unknown>\('companion-restore-interaction'/)
 assert.match(ui,/if\(dock\.value\)\{recallDock\(\);return\}/)
 assert.match(ui,/walkOutDock\(\);return/)
 assert.match(canvas,/edgeWalk=/)
 assert.doesNotMatch(ui,/alwaysOnTop|SetForegroundWindow/)
})

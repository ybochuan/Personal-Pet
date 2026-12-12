import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mouseBeat,animateMouse} from '../src/mouse-choreography.ts'
const base={x:221,y:231},rest={x:164,y:235},previous={x:0,y:0}
const frame=(s,t,still=false)=>animateMouse(s,t,.016,still,base,rest,previous)
test('close and steady pointer earns one ear twitch then sustained curiosity, not a repeated bounce',()=>{
 const a=mouseBeat(undefined,.5,-.12,0,0)
 const stillNear=mouseBeat(a,.52,-.1,0,500)
 assert.equal(frame(a,120).attention,'watch')
 const sniff=frame(stillNear,690)
 assert.equal(sniff.attention,'sniff')
 assert.ok(Math.abs(sniff.earTwitch)>.2)
 assert.ok(frame(stillNear,1000).pupilBoost>0)
 assert.equal(frame(stillNear,1000).earTwitch,0)
 const leave=mouseBeat(stillNear,1,1,0,810)
 assert.equal(frame(leave,1000).attention,'watch')
 assert.equal(frame(stillNear,1950).attention,'rest')
})
test('left click leans in, right click flicks ears and flinches, recent motion restarts sniff timer',()=>{
 const a=mouseBeat(undefined,-.4,.06,0,0)
 const left=frame(mouseBeat(a,-.4,.06,1,700),755)
 const right=frame(mouseBeat(a,-.4,.06,2,700),755)
 assert.equal(left.attention,'tap'); assert.ok(left.headNod>0)
 assert.equal(right.attention,'startled'); assert.ok(right.headNod<0); assert.ok(Math.abs(right.earTwitch)>.5)
 assert.ok(left.mousePressLeft>right.mousePressLeft)
 assert.ok(right.mousePressRight>left.mousePressRight)
 const moved=mouseBeat(a,.5,.05,0,680)
 assert.equal(frame(moved,750).attention,'watch')
})
test('reduced-motion mode keeps click feedback but no moving accents',()=>{
 const a=mouseBeat(undefined,0,0,2,0)
 const f=frame(a,650,true)
 assert.equal(f.mousePressRight,1)
 assert.equal(f.headNod,0);assert.equal(f.earTwitch,0)
})

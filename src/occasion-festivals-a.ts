import { polygonRelief, relieve, type Relief } from './occasion-materials.ts'
// Fixed Kuro stage (360 × 320). The same sampled coordinates drive both the rig
// and its props. No animation-owned playback clock, text bubbles or desktop state.
type Phase='day'|'7d'|'3d'|'1d'
type C=CanvasRenderingContext2D
type Point={x:number;y:number}
type Paint=(ctx:C)=>void
type Rig=Readonly<Record<string,number|boolean|Point>>
type Frame={ms:number;pose:Rig;paint:(ctx:C,layer:'behind'|'front')=>void}
const P=(x:number,y:number)=>({x,y})
const mix=(a:number,b:number,k:number)=>a+(b-a)*k
function ease(t:number,a:number,b:number){
 const k=Math.max(0,Math.min(1,(t-a)/(b-a)))
 return k*k*(3-2*k)
}
function pulse(t:number,a:number,b:number,c:number,d:number){return ease(t,a,b)*(1-ease(t,c,d))}
function glide(a:Point,b:Point,k:number){return P(mix(a.x,b.x,k),mix(a.y,b.y,k))}
function track(t:number,...keys:[number,number,number][]){
 let [start,x,y]=keys[0]
 for(let i=1;i<keys.length;i++){
  const [end,u,v]=keys[i]
  if(t<end)return glide(P(x,y),P(u,v),ease(t,start,end))
  start=end;x=u;y=v
 }
 return P(x,y)
}

const ink='#40323d',paper='#fff5df',gold='#ffd276',red='#e4433c',wine='#8e292a'
const pine='#225443',jade='#62a85d',sky='#9fe1ea'
function finish(c:C,fill:string,edge:string,w:number,surface?:Relief){
 if(fill){c.fillStyle=fill;c.fill();if(surface)relieve(c,fill,surface)}
 if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke()}
}
function oval(c:C,x:number,y:number,rx:number,ry:number,fill:string,edge='',w=1.7,angle=0,material:Relief[4]='round'){
 c.beginPath();c.ellipse(x,y,rx,ry,angle,0,Math.PI*2);finish(c,fill,edge,w,[x-rx,y-ry,2*rx,2*ry,material])
}
function box(c:C,x:number,y:number,w:number,h:number,fill:string,edge=ink,r=3,material:Relief[4]='paper'){
 c.beginPath();c.roundRect(x,y,w,h,r);finish(c,fill,edge,1.8,[x,y,w,h,material])
}
function trace(c:C,xy:number[]){
 c.beginPath();c.moveTo(xy[0],xy[1])
 for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1])
}
function panel(c:C,fill:string,edge:string,...xy:number[]){
 trace(c,xy);c.closePath();finish(c,fill,edge,1.7,polygonRelief(xy))
}
function line(c:C,color:string,w:number,...xy:number[]){
 trace(c,xy);finish(c,'',color,w)
}
function bend(c:C,color:string,w:number,x:number,y:number,u:number,v:number,a:number,b:number){
 c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(u,v,a,b);finish(c,'',color,w)
}
function place(c:C,x:number,y:number,angle:number,draw:()=>void){
 c.save();c.translate(x,y);c.rotate(angle);draw();c.restore()
}
// Leave the actual rendered paw pad on top, regardless of the user's skin.
function behindPads(c:C,...pads:Point[]){
 for(const p of pads){
  c.beginPath();c.rect(0,0,360,320);c.moveTo(p.x+7.1,p.y)
  c.ellipse(p.x,p.y,7.1,6.1,0,0,Math.PI*2);c.clip('evenodd')
 }
}
function glyph(c:C,text:string,size:number,color:string,x:number,y:number){
 c.textAlign='center';c.textBaseline='middle';c.font='bold '+size+'px "Microsoft YaHei",sans-serif'
 c.fillStyle=color;c.fillText(text,x,y)
}
function leaf(c:C,x:number,y:number,angle:number,length:number,width:number,color:string){
 place(c,x,y,angle,()=>{
  c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(length*.46,-width,length,0)
  c.quadraticCurveTo(length*.46,width,0,0);finish(c,color,pine,1.45,[0,-width/2,length,width,'leaf'])
  bend(c,'#d1dd89',1.25,2,0,length*.58,-1,length-3,0)
 })
}
// The black skin uses the same pigment for forearms and chest. Trace only
// the lit edge of a raised real pad, without adding a second hand or recoloring it.
function rim(c:C,p:Point,rootX:number){
 const raised=1-ease(p.y,208,232)
 if(!raised)return
 c.beginPath()
 c.ellipse(p.x,p.y,7.1,6.1,Math.atan2(p.y-180,p.x-rootX),-1.93,1.93)
 c.strokeStyle='rgba(201,223,214,'+(.67*raised)+')';c.lineWidth=1.35;c.stroke()
}
function scene(leftPaw:Point,rightPaw:Point,face:Rig,front:Paint,behind?:Paint){
 const pose={bodyShiftX:0,bodySquash:1,bodyTilt:0,headYaw:0,headPitch:.38,headOffsetY:0,headTilt:0,
  eyeGazeX:0,eyeGazeY:.75,earFold:0,earTwitch:0,blinkProgress:0,yawnAmount:0,pupilScale:1,
  tailTyping:0,tailFlickX:0,tailFlickY:0,huntIntensity:0,lieIntensity:0,sleepiness:0,
  leftPawActive:true,rightPawActive:true,leftPaw,rightPaw,...face}
 return {pose,paint(c:C,layer:'behind'|'front'){
  const draw=layer==='front'?front:behind
  if(!draw)return
  c.save();c.lineJoin='round';c.lineCap='round'
  if(layer==='front'){rim(c,leftPaw,164);rim(c,rightPaw,204)}
  draw(c);c.restore()
 }}
}
type Shot=ReturnType<typeof scene>
type Movie=(t:number,phase:Phase,bonus:boolean)=>Shot

// 端午: the open rim, rice, folding flap and tightening cord are independent.
function dragonBoat(t:number,phase:Phase,bonus:boolean){
 if(phase!=='day'){
  const choose=phase==='7d',align=phase==='3d',k=ease(t,.17,.81)
  const left=P(137+15*(choose?k:1),236-27*(choose?k:1))
  const right=P(219-9*(choose?k:1),231-22*(align?k:choose?0:1))
  const tip=track(t,[0,275,196],[.35,255,230],[.53,255,230],[.92,241,185])
  const hook=phase==='1d'
  return scene(left,right,{headYaw:hook?.5*k:choose?-.62+.45*k:.46-.4*k,headTilt:align?-.15+.19*k:.09,
    eyeGazeX:hook?.88:choose?-.6:.52,tailTyping:hook?1:0,tailTip:tip},c=>{
   behindPads(c,left,right)
   leaf(c,left.x-3,left.y+4,.24,77,24,jade)
   leaf(c,right.x+5,right.y+4,Math.PI+.24+.44*(choose?1:align?1-k:0),72,20,'#86b957')
   oval(c,240,244,14,12,'#fff0bd','#805333')
   for(let i=-1;i<2;i++)oval(c,240+i*3,244,7,11,'','#cf9160',1.3,.65)
   const end=hook&&t>.35?tip:P(255,230)
   bend(c,'#b87140',3.8,247,241,268,240,end.x,end.y)
   bend(c,gold,2,247,241,268,240,end.x,end.y)
   if(hook&&t>.35)oval(c,end.x,end.y,8,4,'',gold,2.4)
  })
 }
 if(bonus)return paddle(t)
 // Read the leaf, reach for its two tips, and only then form the cup.
 const intro=pulse(t,0,.17,6.81,7),look=pulse(t,.02,.17,.58,1.13)
 const cup=ease(t,.54,1.28),drop=ease(t,1.88,2.24),fold=ease(t,3.12,4.12)
 const wrap=ease(t,4.27,4.81),loop=pulse(t,4.66,4.97,5.27,5.53)
 // The cord first takes up its slack. Only a taut cord dents the bundle.
 const taut=ease(t,5.5,5.82),cinch=ease(t,5.84,6.07),knot=ease(t,5.96,6.16)
 const offer=ease(t,6.12,6.35),release=ease(t,6.36,6.53)
 const inspect=pulse(t,6.53,6.7,6.78,6.99),cy=254-27*cup+19*offer
 const brace=P(156,231)
 const left=track(t,[0,164,235],[.22,164,235],[.54,136,257],[1.28,brace.x,brace.y],
  [6.12,brace.x,brace.y],[6.35,156,250],[6.36,156,250],[6.53,139,219],[6.78,139,219],[7,164,235])
 const right=track(t,[0,204,235],[.31,204,235],[.54,231,254],[1.28,211,229],[1.52,257,222],
  [1.86,218,187],[2.09,218,193],[2.36,257,222],[2.5,230,239],[2.77,198,219],
  [3.12,223,199],[3.46,205,185],[3.85,179,206],[4.12,166,222],[4.33,205,230],
  [4.68,221,237],[4.97,224,206],[5.15,217,216],[5.31,227,204],[5.5,210,229],
  [5.82,239,214],[5.96,237,212],[6.12,212,231],[6.35,212,250],[6.36,212,250],
  [6.53,229,219],[6.78,229,219],[7,204,235])
 // The free end and the pressing paw share a point from contact to tuck.
 const tip=t<3.12?P(226-3*cup,244-45*cup):right
 const scoop=pulse(t,1.08,1.39,1.56,1.92),spill=pulse(t,2.1,2.38,2.49,2.77)
 const traceTip=track(t,[2.65,0,0],[2.97,.83,0],[3.2,.83,0],[3.84,-.55,0],[4.15,-.55,0],[4.44,0,0]).x
 const surprise=pulse(t,4.65,4.95,5.28,5.54),tug=pulse(t,5.51,5.83,5.94,6.15)
 const press=pulse(t,3.53,4.12,4.18,4.51),lean=pulse(t,.29,.55,.71,1.28)
 const gaze=-.86*look+.93*scoop+.84*spill+traceTip+.86*surprise+.57*tug
 return scene(left,right,{
  leftPawActive:t>.22&&t<6.99,rightPawActive:t>.31&&t<6.99,
  eyeGazeX:gaze,eyeGazeY:.89*intro-.32*surprise-.56*offer*(1-release),headYaw:.57*gaze,
  headPitch:.41*intro+.16*press-.28*surprise-.32*offer*(1-release),headTilt:-.12*look+.15*traceTip+.24*surprise-.16*tug-.26*inspect,
  headOffsetY:4*lean+10*press+5*spill-10*surprise-6*tug-4*offer*(1-release)+11*inspect,
  bodyShiftX:-6*lean+7*scoop+4*spill-6*press+5*surprise-8*tug,bodyTilt:-.06*lean+.06*scoop-.06*press-.07*tug,
  pupilScale:1+.32*surprise+.16*spill+.1*inspect,blinkProgress:.65*press+.8*tug+.86*pulse(t,6.43,6.5,6.53,6.63),
  earFold:.26*press+.37*tug,earTwitch:6*Math.sin(24*t)*surprise,tailFlickY:-21*surprise+16*tug,
  tailFlickX:13*lean-14*scoop+16*tug,yawnAmount:.29*surprise+.15*offer*(1-release)
 },c=>{
  c.globalAlpha*=intro
  // The rice bowl and spoon arrive together; the handle stays in the right paw.
  if(t<3.16){
   c.save();c.globalAlpha*=1-ease(t,2.82,3.16)
   box(c,229,226,37,16,'#a2bcbc',ink,8)
   oval(c,247,226,19,6,paper,ink)
   for(let i=0;i<6;i++)oval(c,236+4*i,224-(i%2)*3,3.2,2.3,'#f2e2bc')
   const hand=t<1.52||t>2.36?P(257,222):right
   const lift=pulse(t,1.52,1.86,2.09,2.36),x=hand.x-10-22*lift,y=hand.y+1+7*lift
   line(c,ink,5,hand.x,hand.y,x,y);line(c,'#d99b58',3,hand.x,hand.y,x,y)
   oval(c,x,y,11,5,'#d49153',ink)
   if(t>=1.52&&drop<1)for(let i=-1;i<2;i++)oval(c,x+5*i,y-3+18*drop,3.4,2.4,'#fff4d4')
   c.restore()
  }
  c.save();behindPads(c,left,right)
  if(fold<1){
   leaf(c,231-27*cup,257-35*cup,Math.PI+.13+.28*cup,89-26*cup-44*fold,23-17*fold,jade)
   const root=P(136+26*cup,259-40*cup)
   const flap=()=>{
    c.beginPath();c.moveTo(root.x,root.y)
    c.quadraticCurveTo(174+10*cup-8*fold,228-42*cup+7*fold,tip.x,tip.y)
    c.quadraticCurveTo(185+12*cup-7*fold,275-43*cup,root.x,root.y)
    finish(c,'#88b869',pine,1.6,[root.x,tip.y,tip.x-root.x,root.y-tip.y,'leaf'])
    bend(c,'#e5ee9f',1.6,root.x,root.y,181+10*cup-14*fold,251-43*cup-7*fold,tip.x,tip.y)
   }
   flap()
   oval(c,184,cy-8,27-20*fold,11*cup*(1-fold),'#39694c',pine)
   if(drop>0&&fold<.96){
    c.save()
    c.beginPath();c.rect(157,cy-23+30*fold,54,28);c.clip()
    for(let row=0;row<3;row++)for(let i=-3+row;i<=3-row;i++){
     oval(c,184+i*5.1,cy-5-(row*4+2)*drop,3.5,2.6,'#fff4d4','#c9ad7e',.8,.4*i)
    }
    c.restore()
   }
   if(t>=3.12){
    // Only the part that has crossed the rim may obscure the rice.
    c.save();c.beginPath();c.rect(tip.x-8*fold,178,70,58);c.clip();flap();c.restore()
   }
  }
  place(c,184,cy,0,()=>{
   c.globalAlpha*=ease(cup,0,.67)
   if(wrap>0){
    c.save();c.globalAlpha*=wrap
    oval(c,0,1,34-8*taut-3*cinch,13-5*taut,'','#9f633b',3.2)
    c.restore()
   }
   // Lift the front edge over the rice, then buckle it underneath the cord.
   const w=26-3*cinch,top=-5*cup-25*fold,base=8+15*cup
   panel(c,'#4e9352',pine,-w,top+28*fold,0,top,w,top+28*fold,30,base-5,8,base+2,-31,base-5)
   panel(c,'#82b660',pine,-30,base-5,-w,top+28*fold,0,top,7,base+2)
   // Fine veins live beneath the cord and move with the folding flap.
   for(const q of [.32,.55,.77]){
    const vx=mix(-w,0,q),vy=top+28*fold*(1-q)
    line(c,'#e3eea294',1.15,vx+1,vy+2,mix(vx,7,.36),mix(vy,base+2,.36))
   }
   line(c,'#c2d874',1.5,-24,base-5,-1,top+6,1,base-3)
   if(fold>0){
    panel(c,'#347554',pine,26,base-6,0,top,5+13*(1-fold),base,9,base+2)
    line(c,'#a6d17f',1.5,5,top+13,18,base-9)
   }
   if(wrap>0){
    const span=w+7*(1-taut)
    bend(c,'#271d164f',4.7,-span,5.6,-2,19.6-9*taut,-span+2*span*wrap,3.6)
    bend(c,gold,3.2,-span,4,-2,18-9*taut,-span+2*span*wrap,2)
    bend(c,'#fff2baba',.95,-span,3.2,-2,17.2-9*taut,-span+2*span*wrap,1.2)
    line(c,gold,2.7,2-9*wrap,8-23*wrap,2,8,2+6*wrap,8+13*wrap)
    if(knot>0){
     for(const s of [-1,1])oval(c,2+s*6,4,6.5*knot,3.6*knot,'',gold,2.3,-s*.55)
     line(c,gold,2.3,-4,19,2,7,14,15)
     oval(c,2,7,4*knot,3.8*knot,'#ff9367',wine)
    }
   }
  })
  c.restore()
  if(t>=2&&t<2.8){
   const p=track(t,[2,194,200],[2.4,226,241],[2.51,226,241],[2.8,195,219])
   oval(c,p.x,p.y,3.7,2.7,'#fff4d4','#c9ad7e',1.2,.5)
  }
  if(wrap>0&&knot<1){
   const end=glide(right,P(195,cy+15),knot)
   bend(c,'#995525',4.2,186,cy+7,211,254-29*taut,end.x,end.y)
   bend(c,gold,2.8,186,cy+7,211,254-29*taut,end.x,end.y)
   if(loop>0){
    oval(c,right.x,right.y,11*loop,5*loop,'','#995525',4,-.28)
    oval(c,right.x,right.y,11*loop,5*loop,'',gold,2.7,-.28)
   }
  }
 })
}
function paddle(t:number){
 const sweep=Math.sin(t*4.8),hand=P(216+13*sweep,201+8*Math.cos(t*4.8))
 return scene(P(154,223),hand,{headYaw:.4,headTilt:.11*sweep,eyeGazeX:.68,headOffsetY:4*sweep},c=>{
  panel(c,red,wine,116,226,246,226,271,208,252,249,140,249)
  for(let i=0;i<6;i++)oval(c,143+i*17,232,7,6,'',gold)
  place(c,hand.x,hand.y,-.35+.52*sweep,()=>{
   line(c,'#b57845',5,0,-8,0,58);box(c,-6,48,12,23,gold,ink)
  })
  for(let i=0;i<2;i++)bend(c,sky,3,148+i*47,257,168+i*47,268+4*sweep,193+i*47,257)
 })
}

// 元宵: a bamboo armature becomes a lit rabbit only on the day itself.
function rabbit(c:C,x:number,y:number,ear:number,tilt:number,lit:number,frame:boolean){
 place(c,x,y,0,()=>{
  const shell=frame?'#ffd89a57':lit>.01?'#ffe082':'#eddbc1',edge=frame?'#d89757':'#97552d'
  if(lit>0){
   c.save();c.globalAlpha*=lit
   for(let i=1;i<=3;i++)oval(c,0,0,22+i*6,17+i*5,'#ffb73330')
   c.restore()
  }
  for(const s of [-1,1]){
   if(s>0&&ear<=0)continue
   place(c,9*s+(s>0?19*(1-ear):0),-13-(s>0?14*(1-ear):0),s*.29+(s>0?tilt:0),()=>{
    oval(c,0,-10,6,15,shell,edge)
    if(!frame)oval(c,0,-11,2.7,10,'#ed8d77')
   })
  }
  oval(c,0,0,24,19,shell,edge,2.1,0,frame?'glass':'wax')
  for(const x of [-12,0,12])oval(c,x,0,10,18,'',frame?edge:'#df954b',1.25)
  if(frame){line(c,edge,1.7,-24,0,24,0);return}
  oval(c,0,0,19,14,lit>.35?'#ffedbd':'#f6e7d2')
  for(const s of [-1,1]){
   oval(c,s*9,-2,2.4,3.4,ink);oval(c,s*13,4,3.5,2,'#ef9b84')
   bend(c,wine,1.3,0,3,s*2,7,s*4,4)
  }
  oval(c,0,2,2.5,1.8,red);box(c,-7,17,14,5,red,wine,1)
 })
}
function lantern(t:number,phase:Phase,bonus:boolean){
 if(phase!=='day'){
  const hold=phase==='7d',insert=phase==='3d',lift=hold?ease(t,.16,.75):1
  const y=243-27*lift,k=ease(t,.22,.81)
  const left=P(158,y),right=hold?P(208,y):insert?P(225-23*k,174+14*k):P(205-7*k,184-3*k)
  return scene(left,right,{eyeGazeX:hold?-.27:.38,eyeGazeY:hold?.7:.36,
    headTilt:hold?.05:insert?-.17:.22*(1-k),headOffsetY:hold?8*(1-lift):-3*k},c=>{
   behindPads(c,left,right)
   rabbit(c,184,y,hold?0:insert?Math.max(.01,k):1,insert?.57:.57*(1-k),0,true)
  })
 }
 const nose=pulse(t,.16,1.2,1.49,2.26),lit=ease(t,1.3,2.27),lift=ease(t,2.43,3.15)
 const hold=pulse(t,4.32,4.78,5.46,5.74)
 const pendulum=(t:number)=>Math.sin((t-2.55)*4.2)*ease(t,2.55,2.83)*(1-ease(t,4.38,4.78))
   +Math.sin((t-5.48)*5)*.46*ease(t,5.48,5.75)*(1-ease(t,5.78,6.6))
 const sway=pendulum(t),lag=pendulum(t-.17)*(1-hold)
 const lamp=P(201+13*sway,203-17*lift-3*sway*sway),peg=P(201,179-23*lift)
 const left=track(t,[0,164,235],[2.12,164,235],[2.43,151,196],[3.15,151,173])
 const tassel=P(lamp.x+14*lag,lamp.y+51-6*lag*lag)
 const right=glide(track(t,[0,221,237],[3.1,221,237],[3.59,239,218],[4.01,226,244],[4.48,209,247],
  [4.78,201,237],[5.46,201,237],[6.4,225,236]),tassel,hold)
 return scene(left,right,{headYaw:.43*nose+.23*sway,headPitch:.27+.24*nose,eyeGazeX:.32+.5*pendulum(t+.12),
   eyeGazeY:.42+.4*lift,headOffsetY:20*nose-7*lift,headTilt:-.13*nose+.16*lag,
   pupilScale:1+.24*lit,earTwitch:4*pulse(t,3.37,3.56,3.72,3.98),blinkProgress:pulse(t,1.24,1.37,1.46,1.68)},c=>{
  c.save();behindPads(c,left)
  line(c,ink,5,141,peg.y+20,peg.x,peg.y)
  line(c,'#d79e61',2.7,141,peg.y+20,peg.x,peg.y)
  line(c,wine,2,peg.x,peg.y,lamp.x,lamp.y-16)
  c.restore()
  rabbit(c,lamp.x,lamp.y,1,0,lit,false)
  line(c,wine,2.5,lamp.x,lamp.y+21,tassel.x,tassel.y)
  for(let i=-2;i<=2;i++)line(c,i%2?red:'#c43731',2.1,tassel.x,tassel.y-8,tassel.x+i*2+lag*4,tassel.y+7)
  oval(c,tassel.x,tassel.y-8,4,4,gold,wine)
  if(bonus&&t>5.5){
   box(c,tassel.x+6,tassel.y-9,29,30,paper,wine)
   glyph(c,'谜',17,wine,tassel.x+20,tassel.y+6)
  }
 })
}

// 元旦: two sheets, a free corner following the paw, then a flick to the nose.
function newYear(t:number,phase:Phase){
 const day=phase==='day',last=phase==='7d',mark=phase==='3d',k=ease(t,.22,.82)
 const turn=day?ease(t,1.14,2.18):last?k:1
 const cling=day?pulse(t,1.99,2.44,3.15,3.77):0
 const shake=pulse(t,3.18,3.34,3.43,3.72)
 const straighten=day?ease(t,4.4,5.04):0
 const x=181+3*straighten,angle=day?.092*(1-straighten):0
 const left=P(151,235-17*straighten),right=day?
  track(t,[0,211,235],[.81,211,235],[1.14,211,229],[1.97,211,195],[2.43,220,204],
   [3.41,225,226],[4.36,219,236],[5.04,217,218]):
  last?P(213,229-36*k):mark?P(217-13*k,161+24*k):P(206+6*k,177+51*k)
 const focus=day?pulse(t,.04,.41,1.85,2.23):.53
 const year=new Date().getFullYear()
 return scene(left,right,{eyeGazeY:focus-.4*cling,eyeGazeX:.52*focus-.58*shake,
   headYaw:.22*focus-.62*shake,headTilt:.12*focus-.34*shake,headOffsetY:9*focus+4*cling-8*shake,
   blinkProgress:cling*.84,headPitch:.32*focus-.12*cling,earFold:.5*cling,earTwitch:6*shake},c=>{
  behindPads(c,left,right)
  place(c,x,214,angle,()=>{
   panel(c,'#74a2a2',ink,-35,28,-24,-26,22,-26,36,28)
   box(c,-30,-26,60,50,paper,ink)
   box(c,-30,-27,60,12,red,wine,2)
   if(day&&turn>.6)glyph(c,String(year),19,wine,0,5)
   if(!day){
    // The old calendar's grid never reveals the next year.
    for(let i=0;i<10;i++)box(c,-24+10*(i%5),-9+12*Math.floor(i/5),7,7,i===9?red:'#8bb0b6','',1)
    if(!last){
     const ribbon=mark?k:1
     panel(c,red,wine,18,-49+22*ribbon,27,-49+22*ribbon,27,-21+22*ribbon,22,-26+22*ribbon,18,-21+22*ribbon)
     if(!mark){
      box(c,-30,-25,60,1+47*k,'#407b79',ink)
      line(c,gold,2,-25,-20+38*k,11,-20+38*k)
      if(k>.7)panel(c,red,wine,17,19,26,19,26,31,21,27,17,31)
     }
    }
   }
   const h=36-34*turn
   if((last||day)&&turn<1){
    panel(c,'#ffefd4','#bd9d79',-29,-15,29,-15,29,-15+h,-28,21-29*turn)
    if(day&&turn<.32)glyph(c,String(year-1),17,ink,0,4-15*turn)
    else if(last)line(c,'#bda783',2,-21,-10,14,-10)
   }
   for(const s of [-1,1])box(c,s*19-2,-31,5,9,gold,ink,2)
  })
  if(day&&t>=1.91&&t<4.42){
   const fall=ease(t,3.26,4.4)
   const p=track(t,[1.91,184,199],[2.43,184,155],[3.15,184,155],[3.46,147,157],[4.4,101,248])
   place(c,p.x,p.y,fall*2.85-.14,()=>{
    const h=3+26*ease(t,1.91,2.35)-16*fall
    panel(c,paper,'#b09077',-25,-h/2,24,-h/2,28,h/2,-19,h/2+3)
    if(h>16)glyph(c,String(year-1),13,ink,0,0)
   })
  }
 })
}

// 除夕: the pressure mark stays under the palm until it lifts.
function eve(t:number,phase:Phase,bonus:boolean){
 const day=phase==='day',roll=phase==='7d',press=phase==='3d'
 const open=day?ease(t,.25,1.13):roll?ease(t,.17,.79):1
 const dip=pulse(t,1.28,1.82,2.27,2.87),stamp=pulse(t,3.02,3.66,4.15,4.64)
 const k=ease(t,.23,.82),rebound=press?Math.sin(t*15)*pulse(t,.3,.41,.52,.91):0
 const paperX=day?184+4*(1-ease(t,5.54,6.1)):184
 const edge=paperX-36+72*open
 const left=P(paperX-36,229+rebound*4+3*Math.sin(14*t)*pulse(t,1.13,1.22,1.33,1.52))
 const right=day?track(t,[0,152,232],[.25,152,232],[1.13,224,232],[1.35,229,212],
  [1.84,249,230],[2.29,249,230],[2.81,193,187],[3.03,188,190],[3.66,188,231],
  [4.15,188,231],[4.64,206,194],[5.54,224,226],[6.1,220,231]):
  roll?P(edge,229):press?P(edge,218+12*k+4*rebound):P(225+31*k,212+19*k)
 return scene(left,right,{headPitch:.35+.23*stamp,headYaw:.6*dip,eyeGazeX:.85*dip+.42*(1-open),
  headOffsetY:14*stamp-5*dip,eyeGazeY:.83,blinkProgress:.74*stamp,headTilt:.27*pulse(t,4.28,4.82,5.43,6.17),
  earFold:.23*stamp,tailFlickY:-15*dip},c=>{
  behindPads(c,left,right)
  const y=231
  if(day){
   box(c,234,220,32,21,wine,ink)
   oval(c,250,225,13,7,'#f6ad49',gold)
  }else if(!press&&!roll){
   box(c,233,223,46,33,'#97513f',ink)
   box(c,219+31*k,212+19*k,16,14,gold,wine)
   box(c,227+12*k,229+6*k,50,21,'#b87651',ink)
   oval(c,252+9*k,240+6*k,4,3,gold,wine)
  }
  place(c,paperX,y,bonus&&day?Math.PI*ease(t,5.33,6.14):0,()=>{
   c.save()
   c.beginPath();c.rect(-39,-34,5+72*open,68);c.clip()
   panel(c,red,wine,-37,0,0,-31,37,0,0,31)
   panel(c,'#c9242c',gold,-31,0,0,-26,31,0,0,26)
   if(day&&t>4.2){
    c.globalAlpha*=ease(t,4.2,4.49)
    glyph(c,'福',27,gold,0,1)
    for(const s of [-1,1])oval(c,s*21,1,1.8,1.8,gold)
   }
   c.restore()
   if(!day||open<1){
    const h=20-10*open+3*rebound
    box(c,-40+72*open,-h,9,h*2,'#ff735a',wine)
    oval(c,-35+72*open,-h,4.5,2.7,paper,wine)
   }
  })
  if(day&&t>2.22&&t<3.67)oval(c,right.x,right.y+6,5,2.5,gold)
 })
}

function packet(c:C,x:number,y:number,angle:number,sealed:boolean,flip:number){
 place(c,x,y,angle,()=>{
  box(c,-19,-25,38,51,red,wine)
  line(c,'#ffb29591',1.4,-16,-20,-16,21,15,21)
  if(!sealed||flip>.5){
   panel(c,'#ffe8bc',wine,-18,-24,0,-38,18,-24,0,-12)
   if(sealed){
    box(c,-14,-23-18*flip,28,25,gold,wine)
    oval(c,-2,-31,7,4,wine);panel(c,wine,wine,4,-31,10,-35,10,-27)
   }
   panel(c,'#d53230',wine,-19,-24,0,-12,19,-24,19,25,-19,25)
  }else{
   panel(c,'#fd6851',wine,-19,-24,0,-9,19,-24)
   oval(c,0,-10,6,6,gold,wine,1.7,0,'gold')
   oval(c,0,7,11,11,'',gold,1.5);glyph(c,'福',15,gold,0,7)
  }
 })
}
function spring(t:number,phase:Phase,bonus:boolean){
 if(phase!=='day'){
  const pull=phase==='7d',align=phase==='3d',k=ease(t,.17,.83)
  const x=184+36*(pull?1-k:0),y=225-(pull||align?0:28*k)
  const off=pull?14:align?14*(1-k):0
  const left=P(160,y+3),right=P(x+20+off,y-8)
  return scene(left,right,{eyeGazeX:pull?.74*(1-k):.23,headYaw:pull?.51*(1-k):0,
   headOffsetY:align?5*Math.sin(k*Math.PI):6*k,headTilt:pull?-.13:align?.12*(1-k):.05},c=>{
   behindPads(c,left,right)
   packet(c,181,y+6,-.11,false,0);packet(c,x+off,y,-.012*off,false,0)
   if(!pull&&!align)box(c,159,238-24*k,50,13,'#9b3936',wine)
  })
 }
 const tidy=pulse(t,.11,.49,.87,1.17),bow=pulse(t,1.08,1.49,1.72,2.18)
 const retrieve=ease(t,2.55,3.61),offer=ease(t,4.3,5.41),peek=pulse(t,2,2.55,2.8,3.54)
 const envelope=track(t,[2.29,229,214],[2.6,240,215],[3,246,203],[3.61,184,202],[4.3,184,202],[5.41,184,231])
 const left=track(t,[0,164,235],[.49,158,176],[.87,165,176],[1.32,177,196],[1.7,177,201],
  [2.18,163,223],[3.13,162,222],[3.61,163,206],[4.3,163,206],[5.41,163,235])
 const right=t>=2.6?P(envelope.x+18,envelope.y+2):track(t,[0,204,235],[.49,210,175],[.88,203,175],
  [1.32,191,196],[1.7,191,201],[2.18,226,221],[2.6,258,217])
 const flip=bonus?ease(t,4.66,5.64):0
 return scene(left,right,{headYaw:.61*peek,eyeGazeX:.91*peek,eyeGazeY:.65*(1-ease(t,3.85,4.26)),
   headPitch:.56*bow+.25*(1-offer),headOffsetY:13*bow-4*offer,blinkProgress:.93*bow,headTilt:-.18*peek+.08*offer,
   tailFlickY:-14*retrieve,earFold:.38*bow},c=>{
  behindPads(c,left,right)
  const sy=169+13*bow
  panel(c,red,wine,201,sy,221-8*tidy,sy+28,212-8*tidy,sy+25,208-8*tidy,sy+32,196,sy+5)
  bend(c,wine,13,156,sy-3,184,sy+10-4*tidy,212,sy-3)
  bend(c,red,9,156,sy-3,184,sy+10-4*tidy,212,sy-3)
  oval(c,199,sy+3,5,5,gold,wine)
  if(t>=2.88)packet(c,envelope.x,envelope.y,.29*(1-retrieve),true,flip)
 },c=>{
  if(t>=2.22&&t<2.88)packet(c,envelope.x,envelope.y,.29*(1-retrieve),true,0)
 })
}

// 清明: one bead of dew from the bough, not a weather or rain simulation.
function qingming(t:number,phase:Phase){
 if(phase!=='day'){
  const hold=phase==='7d',straighten=phase==='3d',k=ease(t,.17,.84)
  const flower=P(160+15*(hold?k:1),213-(hold?25*k:straighten?25:25-46*k))
  const left=P(flower.x-6,flower.y+9)
  const right=straighten?P(193-10*k,185-6*k):P(flower.x+22,flower.y+15)
  return scene(left,right,{headPitch:.2+.23*k,headOffsetY:(hold?3:straighten?5:13)*k,
    headTilt:straighten?.08*(1-k):-.07,eyeGazeX:-.21,eyeGazeY:.67,tailFlickY:17,earFold:.2},c=>{
   behindPads(c,left,right)
   place(c,flower.x,flower.y,hold?-.21:straighten?.2*(1-k):-.77*k,()=>{
    bend(c,pine,2.8,0,0,15,37,30,41)
    leaf(c,12,27,-.44,18,9,'#749783')
    for(let i=0;i<12;i++){
     const a=i*Math.PI/6+(i===10?(hold?.32:straighten?.32*(1-k):0):0)
     oval(c,9*Math.cos(a),9*Math.sin(a),8,3.6,'#f9fcf4','#9bb3aa',1.2,a)
    }
    oval(c,0,0,5,5,'#c7bd85','#93a092')
   })
  })
 }
 const curl=ease(t,.15,1.54),fall=ease(t,2.28,3.41),close=ease(t,5.66,6.75)
 const bead=ease(t,.89,2.23)
 const sprig=track(t,[3.63,104,156],[4.11,147,183],[4.67,129,218],[5.58,170,250])
 const left=track(t,[0,164,235],[1.43,156,232],[4.86,156,232],[5.6,154,243],[6.54,163,244])
 const right=track(t,[0,204,235],[4.95,203,235],[6.44,193,245])
 return scene(left,right,{headYaw:-.58*curl+.51*ease(t,3.95,5.59),
   eyeGazeX:-.87*curl+.85*ease(t,3.7,5.4),eyeGazeY:-.17+.98*fall,
   headPitch:.12+.37*fall,headOffsetY:5*fall+8*close,headTilt:-.09*curl,earFold:.25*curl,
   tailTyping:curl,tailTip:P(231,235),blinkProgress:close},c=>{
  for(let i=0;i<2;i++){
   const wave=ease(t,3.4+.38*i,4.94+.38*i)
   if(wave>0&&wave<1){
    c.save();c.globalAlpha*=1-wave
    oval(c,112,250,4+34*wave,1+8*wave,'','#8ab3b2',2);c.restore()
   }
  }
  if(t<3.41){
   const y=156+94*fall
   oval(c,112,y,4.3*bead,6*bead,'#bfe4df','#6a999c',1.2)
   if(bead>.6)oval(c,111,y-1,1.4,2,'#ffffff')
  }
  behindPads(c,left,right)
  leaf(c,sprig.x,sprig.y,-.71+.54*fall+.34*Math.sin(4*t)*(1-close),21,9,'#8bad86')
 },c=>{
  bend(c,'#597d73',3.3,66,83,101,88,124,71)
  for(let i=0;i<3;i++){
   const x=73+17*i
   bend(c,'#729589',1.8,x,84,x-6,120,x+5,129+i*13)
   for(let j=0;j<4+i;j++)leaf(c,x+(j%2),89+j*10,j%2?.91:2.19,17,6,'#91b197')
  }
 })
}


// 龙抬头: comb whiskers, then pull the articulated festival dragon upright.
function longtaitou(t:number,phase:Phase){
 if(phase!=='day'){
  const sort=phase==='7d',paint=phase==='3d',k=ease(t,.21,.86)
  const left=P(144+11*(sort?k:1),224+7*(sort?1-k:0))
  const right=sort?P(228-13*k,207+17*k):paint?P(149+67*k,201+Math.sin(k*12)*5):P(235-24*k,193+10*k)
  return scene(left,right,{headTilt:sort?-.12*k:paint?.09*Math.cos(k*11):.17*(1-k),headYaw:paint?k-.5:.32*k,
   eyeGazeX:paint?k*1.6-.8:.52,headPitch:.48},c=>{
   behindPads(c,left,right)
   for(let i=0;i<3;i++){
    const y=219+6*i
    line(c,ink,5,left.x,y,sort?right.x:218,y+(sort?9*i*(1-k):0))
    line(c,'#cb9458',3,left.x,y,sort?right.x:218,y+(sort?9*i*(1-k):0))
    const sheen=c.createLinearGradient(left.x,y,sort?right.x:218,y)
    sheen.addColorStop(0,'#70482973');sheen.addColorStop(.32,'#fff8ddc4');sheen.addColorStop(1,'#76472d60')
    c.strokeStyle=sheen;c.lineWidth=1.4;c.stroke()
   }
   if(sort)return
   for(let i=0;i<6;i++){
    panel(c,!paint||k*6>i?i%2?red:jade:paper,ink,151+11*i,217,163+11*i,217,157+11*i,231)
   }
   if(paint){
    line(c,'#ad7343',4,right.x,right.y-8,right.x,right.y+10)
    panel(c,red,wine,right.x-3,right.y+9,right.x+3,right.y+9,right.x,right.y+17)
   }else{
    line(c,wine,2,211,224,right.x,right.y)
    oval(c,right.x-6,right.y+4,8,8,gold,wine);oval(c,right.x-8,right.y+1,2.5,2.5,paper)
   }
  })
 }
 const groom=pulse(t,.22,.64,1.31,1.72),proud=ease(t,2.18,3.76)
 const lift=ease(t,2.31,3.84),nod=pulse(t,3.91,4.22,4.43,4.87)
 const left=track(t,[0,164,235],[.57,155,163],[1.27,129,164],[1.83,144,237],[2.29,144,237],[3.84,132,183],[4.33,132,191],[5,132,183])
 const right=track(t,[0,204,235],[2,207,235],[2.45,195,242],[3.84,191,223])
 const snout=P(left.x-22,left.y-33-29*lift)
 return scene(left,right,{headYaw:-.43*proud,eyeGazeX:-.76*ease(t,1.78,2.24),eyeGazeY:.38-1.12*proud,
   headOffsetY:5*groom-12*proud+6*nod,headPitch:.08-.45*proud,headTilt:.13*groom-.08*proud,
   earFold:.46*(1-proud),earTwitch:6*nod,tailFlickX:18*proud,blinkProgress:.63*groom},c=>{
  if(t<1.9)place(c,left.x,left.y,-.2,()=>{
   box(c,-12,-6,24,6,'#c58946',ink,2)
   for(let i=-2;i<=2;i++)line(c,gold,2,4*i,-7,4*i,-14)
  })
  const head=t<1.83?P(122,204):snout
  c.save();behindPads(c,left,right)
  line(c,'#9b6239',4,head.x,head.y+11,head.x+22,t<1.83?242:left.y+7)
  line(c,'#9b6239',4,195,218,right.x,right.y+5)
  for(let i=8;i>=0;i--){
   const k=i/8,px=mix(head.x,199,k),py=mix(head.y+7,216,k)+Math.sin(k*7+lift)*11
   oval(c,px,py,10,10,i%2?jade:'#3e8668',pine)
   bend(c,gold,2,px-6,py+3,px,py+11,px+6,py+3)
  }
  place(c,head.x,head.y,-.64*lift+.22*nod,()=>{
   for(const s of [-1,1])line(c,gold,4,s*6,-12,s*11,-23,s*16,-26)
   panel(c,red,wine,11,-12,24,-16,19,-6,26,-4,10,9)
   box(c,-15,-14,30,25,jade,pine,9)
   oval(c,-13,6,14,8,gold,wine)
   oval(c,-6,-7,7,7,paper,pine);oval(c,-8,-8,3.5,3.5,ink)
   oval(c,-20,3,2,2,wine);bend(c,wine,2,-18,10,-27,22,-36,13)
   line(c,red,3,-6,13,-16,24,-23,27)
  })
  c.restore()
 })
}

function mapFold(c:C,x:number,y:number,span:number,route:number){
 const l=x-span,r=x+span
 panel(c,'#ffe4b0','#77513c',l,y-18,x-10,y-24,x+11,y-18,r,y-24,r,y+16,x+11,y+22,x-10,y+16,l,y+22)
 for(const offset of [-10,11])line(c,'#ce915a',1.6,x+offset,y-18,x+offset,y+16)
 for(let i=0;i<8;i++){
  const a=i/8,b=(i+.57)/8
  line(c,i<route*8?red:'#7e9483',2.4,mix(l+3,r-3,a),y+7*Math.cos(5*a),mix(l+3,r-3,b),y+7*Math.cos(5*b))
 }
 oval(c,r-7,y+2,3.5,3.5,red,wine)
}
function labor(t:number,phase:Phase,bonus:boolean){
 if(phase!=='day'){
  const open=phase==='7d',route=phase==='3d',bag=phase==='1d'
  const k=ease(t,.17,.82),pack=bag?k:0
  const w=18+19*(open?k:1-pack)+Math.sin(k*Math.PI)*4
  const y=218+19*pack
  const left=P(184-w,y+3)
  const right=route?P(150+68*k,y+7*Math.cos(5*k)):P(184+w,y-3-14*pack)
  return scene(left,right,{eyeGazeX:route?-1+1.99*k:.32*pack,headYaw:route?-.57+1.14*k:0,
   headPitch:.41+.19*pack,headOffsetY:open?-4*k:route?3:6*k,earFold:.19*pack},c=>{
   behindPads(c,left,right)
   if(bag)box(c,149,210,70,48,'#965f43',ink,8)
   mapFold(c,184,y,w,open?0:route?k:1)
   if(bag){
    box(c,149,226,70,32,'#b57249',ink,5);box(c,162,233,44,19,'#d3955a',ink)
    box(c,180,229,8,12,gold,ink)
   }
  })
 }
 const first=pulse(t,.42,.65,.86,1.13),fix=ease(t,1.54,2.76)
 const angle=.12*first-.063*pulse(t,.85,1.08,1.47,2.58)
 const press=pulse(t,3,3.31,3.4,3.65)+pulse(t,3.69,4,4.08,4.3)
 const settle=ease(t,4.34,5.47),lean=ease(t,4.05,4.89),y=228+3*press+3*lean
 const bolt=P(216-6*Math.sin(angle),y+12+32*Math.sin(angle))
 const crank=2.65*fix-.83,grip=P(bolt.x+28*Math.cos(crank),bolt.y-28*Math.sin(crank))
 const left=track(t,[0,158,214],[.42,153,224],[.68,153,221],[1.13,153,226],[2.85,153,226],[3,155,224],[4.3,155,224],[5.47,142,249])
 const right=glide(track(t,[0,228,218],[1.28,231,234],[2.84,214,224],[4.3,214,224],[5.47,226,249]),grip,pulse(t,.98,1.45,2.76,2.98))
 left.y+=3*press;right.y+=3*press
 return scene(left,right,{headYaw:.54*pulse(t,.86,1.27,2.52,3.07),eyeGazeX:.81-.82*lean,
   headOffsetY:4*press+13*settle,headTilt:-angle*2+.11*settle,headPitch:.32,lieIntensity:.49*settle,
   earFold:.43*settle,blinkProgress:settle*(bonus?.51:1),tailFlickY:-14*first},c=>{
  behindPads(c,left,right)
  place(c,184,y,angle,()=>{
   for(const s of [-1,1]){
    panel(c,'#a56041',ink,s*26,6,s*38,6,s*43,39,s*33,39)
    oval(c,s*32,12,4.6,4.6,'#c7c9c2',ink)
   }
   box(c,-48,-5,96,14,'#da9563',ink,5)
   line(c,'#ffd18b',2,-42,-1,41,-1)
   line(c,ink,2,29,12,35,12-4*fix)
  })
  if(t>1.27&&t<2.94){
   place(c,bolt.x,bolt.y,-crank,()=>{
    line(c,ink,8,5,0,31,0);line(c,'#aabec3',4,5,0,31,0)
    panel(c,'#d2e2e6',ink,-5,-9,5,-8,10,-2,8,6,-3,9,-7,5,2,2,2,-3)
   })
  }
 })
}


// 儿童节: a missed swat leaves the bubble intact. The pause and burst share
// the same nose anchor. Only the fragments exist after contact.
function bubble(c:C,x:number,y:number,r:number){
 oval(c,x,y,r,r,'#91dced44','#80c0d7',1.8,0,'glass')
 bend(c,'#ffe6f1',2,x-r*.81,y+r*.35,x,y+r*1.46,x+r*.81,y+r*.35)
 oval(c,x-r*.35,y-r*.47,r*.28,r*.13,'#ffffff','',0,-.62)
 oval(c,x+r*.43,y-r*.18,r*.09,r*.09,'#e6fdff')
}
function children(t:number,phase:Phase,bonus:boolean){
 if(phase!=='day'){
  const pull=phase==='7d',fold=phase==='3d',balance=phase==='1d'
  const k=ease(t,.19,.81),wing=pull?0:fold?k:1
  const tilt=balance?.29*Math.sin(k*Math.PI*2):-.09
  const x=184-(pull?42*(1-k):0),y=225-(balance?38*k:0)
  const left=P(x-26,y+8-8*Math.sin(tilt)),right=fold?P(156+54*k,y+10-16*k):P(x+23,y-2+15*tilt)
  return scene(left,right,{headYaw:pull?-.48*(1-k):fold?-.41+.82*k:0,
   eyeGazeX:fold?k*1.6-.8:pull?-.72:.31,headTilt:tilt,headOffsetY:balance?-9*k:2*k,earTwitch:balance?5*Math.sin(k*9):0},c=>{
   behindPads(c,left,right)
   place(c,x,y,tilt,()=>{
    panel(c,'#ec9aaa','#843c66',-32,-20,33,-20,33,18-38*wing,-32,20)
    panel(c,'#ffc6c3','#9a4761',-32,-20,33,-20,-32,20-20*wing)
    panel(c,'#ffecda','#843c66',-32,20,-32,20-28*wing,33,-20,-14,20)
    line(c,'#d7637b',2,-29,17,26,-16)
   })
  })
 }
 const leap=pulse(t,.82,1.24,1.47,1.94),nose=pulse(t,1.84,2.45,2.98,3.2)
 const sneeze=pulse(t,3.03,3.31,3.47,3.82),rub=pulse(t,3.68,3.92,4.26,4.63)
 const lead=track(t,[0,114,200],[.82,108,144],[1.42,123,99],[1.97,172,88],[2.48,184,136])
 const left=track(t,[0,164,235],[.96,155,230],[1.33,114,151],[1.57,119,170],[1.99,159,225],[3.2,159,225],[3.48,145,236],[4,164,235])
 const right=glide(P(204+17*leap,235-5*leap),P(184+Math.sin(t*24)*7,147),rub)
 const pop=3.04
 return scene(left,right,{headYaw:-.61*(1-ease(t,1.03,1.97)),headPitch:-.34*leap+.24*sneeze,
   headOffsetY:-7*leap+14*sneeze+5*rub,eyeGazeX:-.97*(1-ease(t,1.31,1.99)),
   eyeGazeY:-.53-.41*leap+.8*nose,bodyShiftX:-13*leap,tailFlickX:28*leap,tailFlickY:-13*leap,
   headTilt:-.15*leap+.19*rub,pupilScale:1+.31*nose,huntIntensity:.36*leap,
   yawnAmount:.45*sneeze,blinkProgress:Math.max(sneeze,.73*rub),earFold:.54*sneeze},c=>{
  if(t<pop)bubble(c,lead.x,lead.y,12-1.5*nose)
  else if(t<3.61){
   const s=ease(t,pop,3.61)
   for(let i=0;i<9;i++){
    const a=i*2*Math.PI/9,r=14+22*s
    oval(c,184+r*Math.cos(a),136+r*Math.sin(a)+6*s,2.2*(1-s),3*(1-s),i%2?paper:sky)
   }
  }
  const drift=ease(t,0,3.84)
  if(drift<1){
   c.globalAlpha*=1-ease(t,2.84,3.84)
   bubble(c,234+36*drift,183-114*drift,8)
   bubble(c,265-10*drift,143-78*drift,13)
  }
  if(bonus&&t<1.33)bubble(c,114,151,9)
  if(bonus&&t>=1.33&&t<1.67){
   const r=9+ease(t,1.33,1.67)*13
   oval(c,114,151,r,r,'',sky)
  }
 })
}

function star(c:C,p:Point,r:number,fill:string){
 const points:number[]=[]
 for(let i=0;i<10;i++){
  const a=i*Math.PI/5-Math.PI/2,k=i%2?r*.48:r
  points.push(p.x+Math.cos(a)*k,p.y+Math.sin(a)*k)
 }
 panel(c,fill,'#9c6337',...points);oval(c,p.x-2,p.y-2,2,2,paper)
}
function qixi(t:number,phase:Phase,bonus:boolean){
 if(phase!=='day'){
  const free=phase==='7d',stretch=phase==='3d',k=ease(t,.19,.86)
  const x=free?171-25*k:stretch?146-10*k:136+4*k
  const left=P(x,228-(free?9:stretch?16:16+17*k))
  const right=P(free?199+18*k:stretch?217+15*k:232-24*k,free?231-8*k:stretch?223-11*k:212+14*k)
  const slack=free?1-.6*k:stretch?.4*(1-k):.11
  return scene(left,right,{headYaw:free?.21:stretch?.47*k:-.45*k,
   eyeGazeX:free?-.16:stretch?.62*k:-.71*k,eyeGazeY:free?.8:.54,headTilt:-.12*slack},c=>{
   star(c,P(135,187),12,gold);star(c,P(240,171),12,'#ffd3d8')
   bend(c,red,2.8,left.x,left.y,184,214+67*slack,right.x,right.y)
   if(free)for(let i=0;i<3;i++)oval(c,184+i*6,240,16*(1-k),10*(1-k),'',red,2,.7*i)
   if(phase==='1d')oval(c,135,192,9*k,5*k,'',red,2.6,-.37)
   oval(c,right.x+5,right.y+3,10,8,'#c94a55',wine)
   behindPads(c,left,right)
   for(let i=-1;i<=1;i++)oval(c,right.x+5+i*2,right.y+3,5,8,'','#ffbc99',1.2,.49)
  })
 }
 const follow=ease(t,.29,1.15),hook=ease(t,1.15,1.91),pull=ease(t,2.04,3.4)
 const meet=ease(t,3.36,4.47),arch=ease(t,4.47,5.31)
 const rebound=bonus?pulse(t,2.33,2.69,2.87,3.34):0
 const a=track(t,[0,101,168],[1.69,122,203],[2.04,122,203],[3.4,151,179],[4.47,174,165],[4.74,113,154],[5,113,77],[5.31,174,61])
 const b=track(t,[0,255,122],[1.53,245,204],[2.04,245,204],[3.4,217,179],[4.47,194,165],[4.74,255,154],[5,255,77],[5.31,194,61])
 b.x+=39*rebound
 const tail=track(t,[0,275,196],[1.14,275,196],[1.76,257,228],[1.97,250,210],[3.4,254,178],[4.02,271,204])
 if(rebound>0){tail.x=mix(tail.x,b.x+6,rebound);tail.y=mix(tail.y,b.y,rebound)}
 const hands=pulse(t,1.39,1.94,3.59,4.52)
 const left=glide(P(164,235),P(a.x-3,a.y+8),hands)
 const right=glide(P(204,235),P(b.x+4-39*rebound,b.y+8),hands)
 return scene(left,right,{headYaw:(-.63+1.29*follow)*(1-pull),headPitch:.21-.69*arch,
   headOffsetY:3*pull-12*arch,eyeGazeX:(-.9+1.8*follow)*(1-pull),eyeGazeY:.58-.73*meet-.84*arch,
   tailTip:tail,tailTyping:hook,headTilt:.19*hook*(1-meet),pupilScale:1+.23*meet},c=>{
  const tie=pulse(t,1.54,1.79,2.75,3.41)
  if(tie>0){
   bend(c,gold,2.6,a.x,a.y,188,274-60*pull,tail.x,tail.y)
   line(c,gold,2.8,tail.x,tail.y,b.x,b.y)
   oval(c,tail.x,tail.y,8*tie,5*tie,'',gold,2.6)
  }else if(arch===0){
   bend(c,gold,2.5,a.x,a.y,184,282-102*pull-15*meet,b.x,b.y)
  }
  if(arch>.55){
   c.save();c.globalAlpha*=ease(t,4.99,5.3)
   for(const s of [-1,1]){
    bend(c,gold,2.4,184+s*10,a.y,184+s*55,46,184+s*94,111)
    for(let i=1;i<6;i++)oval(c,184+s*(10+i*14),55+i*i*1.52,2.5,2.5,paper,'#b18453',1.2)
   }
   c.restore()
  }
  star(c,a,13,gold);star(c,b,13,'#ffcad1')
 },c=>{
  if(arch<=0)return
  bend(c,gold,2.5,a.x,a.y,184,a.y-23*arch,b.x,b.y)
  c.globalAlpha*=arch
  for(let i=0;i<5;i++){
   const x=100+41*i,y=78-34*Math.sin(i*Math.PI/4)
   const dy=5+4*Math.sin(10*t+i)
   bend(c,'#4c526b',3,x-11,y-dy,x-3,y-dy,x,y)
   bend(c,'#4c526b',3,x,y,x+3,y-dy,x+11,y-dy)
   line(c,'#516387',2,x,y,x-4,y+7)
  }
 })
}

const movies:Record<string,[number,Movie]>={
 'holiday-new-year':[5200,newYear],'holiday-spring-eve':[6400,eve],'holiday-spring':[5800,spring],
 'holiday-lantern':[6600,lantern],'holiday-longtaitou':[5400,longtaitou],'holiday-qingming':[7200,qingming],
 'holiday-labor':[6000,labor],'holiday-children':[4800,children],
 'holiday-dragon-boat':[7000,dragonBoat],'holiday-qixi':[5800,qixi],
}
export function festivalAFrame(id:string,elapsedMs:number,phase:Phase,reduced:boolean,bonus=false):Frame|undefined{
 if(!Object.hasOwn(movies,id)||!Number.isFinite(elapsedMs))return
 const [duration,play]=movies[id]
 const ms=phase==='day'?duration:phase==='7d'?2000:phase==='3d'?2600:2300
 if(reduced&&phase==='day'&&id==='holiday-children')return {ms,...play(2.71,phase,false)}
 if(reduced&&phase==='day'&&id==='holiday-dragon-boat')return {ms,...play(6.35,phase,false)}
 const position=reduced?1:Math.min(1,Math.max(0,elapsedMs/ms))
 return {ms,...play(phase==='day'?position*ms/1000:position,phase,bonus)}
}

import {paintPropMaterial} from './cat25-prop-material.ts'
import {demoEventPlans,eventPose,theatreCues,theatreFrame,readingBeat,bookLeaf,browseBeat,sceneBeat,sceneKind,linkBeat,fishMeal,biteHollows,pondCatch,lineFishing,type SceneCue,type DemoEventId} from './kuro-motion.ts'
function smooth(u:number){
 const v=Math.max(0,Math.min(1,u));return v*v*(3-2*v)
}
// Fade and settle only the prop layer. Keep the underlying pet's scale and foot anchor intact.
function beginProp(c:CanvasRenderingContext2D,t:number,ms:number){
 const v=smooth(t/.16)*smooth((ms/1000-t)/.25)
 c.save();c.scale(c.canvas.width/360,c.canvas.height/320)
 c.globalAlpha*=v;c.translate(0,9*(1-v));c.lineJoin='round';c.lineCap='round'
}
function path(c:CanvasRenderingContext2D,fill:string|CanvasGradient,stroke:string,xy:number[]){
 c.beginPath();c.moveTo(xy[0],xy[1]);for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.stroke()
}
function box(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,fill:string,stroke?:string){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.stroke()}
}
// Directional light arrives from the upper left, as it does on the coat.
// Keep the ramps local to each part: moving paper, fish and tackle carry their highlights.
function dailyRamp(c:CanvasRenderingContext2D,x:number,y:number,x2:number,y2:number,...colors:string[]){
 const g=c.createLinearGradient(x,y,x2,y2)
 colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
 return g
}
function softFoot(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number){
 c.save()
 for(const k of [1,.82,.62]){
  c.beginPath();c.ellipse(x,y,w*k,h*k,0,0,2*Math.PI)
  c.fillStyle='rgba(38,32,44,.075)';c.fill()
 }
 c.restore()
}
function boundSpread(c:CanvasRenderingContext2D){
 softFoot(c,187,271,61,8)
 path(c,dailyRamp(c,122,231,249,258,'#5B9F8D','#245354','#173B42','#437A70'),'#233E42',[122,225,181,237,249,221,247,263,184,276,123,265])
 paintPropMaterial(c,'leather',122,221,127,55)
 c.lineWidth=1.1
 path(c,dailyRamp(c,126,251,244,269,'#F8D693','#AB7548','#FFE6AB'),'#886240',[125,254,184,262,246,252,246,260,184,273,125,262])
 c.strokeStyle='#FFF1C9';c.beginPath();c.moveTo(127,260);c.lineTo(184,271);c.lineTo(244,258);c.stroke()
 c.lineWidth=1.4
 path(c,dailyRamp(c,126,220,179,230,'#FFFAE2','#FFF3C9','#F8E8BC','#D2AA72'),'#9A724C',[126,220,179,230,184,269,125,258])
 paintPropMaterial(c,'paper',125,220,59,49)
 path(c,dailyRamp(c,179,230,244,218,'#B49265','#F6E4B8','#FFF8DD','#FFFBEB','#F6DFB1'),'#9A724C',[179,230,244,218,246,256,184,269])
 paintPropMaterial(c,'paper',179,218,67,51)
 c.lineWidth=1;c.strokeStyle='#FFFDF3';c.beginPath();c.moveTo(127,222);c.lineTo(178,231.5);c.moveTo(181,231.5);c.lineTo(243,220);c.stroke()
}
function laptop(c:CanvasRenderingContext2D){
 softFoot(c,140,289,76,5)
 c.beginPath();c.roundRect(76,204,125,76,9)
 c.fillStyle=dailyRamp(c,76,204,181,280,'#7996A4','#435567','#2A394B','#445C68');c.fill()
 paintPropMaterial(c,'steel',76,204,125,76)
 c.strokeStyle='#202F3F';c.stroke()
 c.save();c.lineWidth=1.1;c.strokeStyle='#B1CAD1'
 c.beginPath();c.moveTo(79,218);c.lineTo(79,213);c.arcTo(79,206,86,206,7);c.lineTo(191,206);c.stroke()
 box(c,136,207,5,3,1.5,'#162B3D');box(c,137,207.5,1.5,1.5,.7,'#BEDFE9')
 c.restore()
 box(c,83,212,111,58,4,'#F2FAFC')
}
function glazedDish(c:CanvasRenderingContext2D){
 softFoot(c,182,270,49,8)
 c.beginPath();c.ellipse(180,256,53,19,0,0,2*Math.PI)
 c.fillStyle=dailyRamp(c,180,252,180,276,'#7BA29C','#BBD3C7','#7FA2A1');c.fill();c.strokeStyle='#4C7675';c.stroke()
 c.beginPath();c.ellipse(180,253,54,18,0,0,2*Math.PI)
 c.fillStyle=dailyRamp(c,160,235,200,271,'#E3F5EA','#FFFFF9','#C9E0D9','#FFF9EB');c.fill();c.lineWidth=1.4;c.strokeStyle='#638885';c.stroke()
 c.beginPath();c.ellipse(180,252,45,13,0,0,2*Math.PI)
 c.fillStyle=dailyRamp(c,180,239,180,265,'#789995','#C6D6C6','#F6F1DF','#FFF7EB');c.fill();c.strokeStyle='#8CB2A6';c.stroke()
 c.beginPath();c.ellipse(180,253,50,16,0,.5,2.9);c.strokeStyle='#FFFFFF';c.stroke()
 softFoot(c,183,255,33,6)
}
function lagoon(c:CanvasRenderingContext2D,t:number){
 softFoot(c,174,276,80,11)
 c.beginPath();c.ellipse(172,257,97,29,0,0,Math.PI*2)
 c.fillStyle=dailyRamp(c,172,228,172,286,'#C9F2DB','#7CCFC2','#5FB8BC','#307B94')
 c.fill();paintPropMaterial(c,'water',75,228,194,58)
 c.strokeStyle='#387F8D';c.stroke()
 c.save();c.clip()
 // One reflected band at the far bank, a thin bright surface at the near lip.
 c.beginPath();c.ellipse(172,253,99,29,0,.23,2.93)
 c.lineWidth=2.5;c.strokeStyle='rgba(220,255,244,.66)';c.stroke()
 c.beginPath();c.ellipse(172,260,96,29,0,3.5,5.64);c.strokeStyle='#EBFFF2';c.stroke()
 for(let j=0;j<3;j++){
  const x=143+48*j,y=262+4*(j%2),w=10+j*4+2*Math.sin(t*4+j)
  c.beginPath();c.ellipse(x,y,w,3,0,-.42,2.58);c.strokeStyle='#387F9277';c.lineWidth=1.8;c.stroke()
  c.beginPath();c.ellipse(x,y-1,w,3,0,2.92,5.6);c.strokeStyle='#E0FFF2D4';c.lineWidth=1.2;c.stroke()
 }
 c.restore()
}
function waterShadow(c:CanvasRenderingContext2D,x:number,y:number,lift:number){
 // The reflection remains on the water when the catch rises.
 c.save();c.globalAlpha*=1-.78*lift
 c.fillStyle=dailyRamp(c,x-20,y,x+22,y,'#276C8A00','#1653758A','#276C8A00')
 c.beginPath();c.ellipse(x+2,y,23,5-lift*2,0,0,Math.PI*2);c.fill()
 c.restore()
}
const fishColors={
 salmon:['#A95D4E','#F5A17A','#FFE5B5','#DC8D73'],
 gold:['#BB6335','#FFC453','#FFF0BA','#EB8B37'],
 silver:['#286984','#86CFD4','#E4FAE8','#57A4B9'],
}
function fish(c:CanvasRenderingContext2D,x:number,y:number,scale:number,bites=0,swim=0,kind:keyof typeof fishColors='salmon',wet=0){
 const [dark,mid,light,fin]=fishColors[kind]
 c.save();c.translate(x,y);c.scale(scale,scale);c.lineWidth=1.45
 const skeleton=bites===3
 // The head and tail are fixed on the plate: only sections of flesh are removed.
 const outline=new Path2D('M -24 1 Q -23 -9 -10 -12 Q 7 -15 22 -2 Q 26 2 20 6 Q 11 12 -5 11 Q -20 10 -24 1 Z')
 const tail=new Path2D()
 tail.moveTo(19,1);tail.quadraticCurveTo(28,swim-3,35,swim-10)
 tail.quadraticCurveTo(32,swim-1,36,swim+9);tail.quadraticCurveTo(28,swim+7,19,4);tail.closePath()
 const shade=dailyRamp(c,0,-13,0,12,dark,fin,mid,light,mid)
 c.fillStyle=dailyRamp(c,19,0,35,swim,dark,fin,mid,fin);c.strokeStyle=dark;c.fill(tail);c.stroke(tail)
 c.strokeStyle=dark;c.lineWidth=.7;c.beginPath();c.moveTo(23,2);c.lineTo(33,swim-5);c.moveTo(23,3);c.lineTo(33,swim+5);c.stroke();c.lineWidth=1.45
 const spine=()=>{
  c.beginPath();c.moveTo(-15,1.5);c.quadraticCurveTo(4,-2,23,1.7)
  for(let i=0;i<6;i++){const bx=-13+i*5.5;c.moveTo(bx,0);c.quadraticCurveTo(bx+4,-6,bx+2,-9+i*.35);c.moveTo(bx,0);c.quadraticCurveTo(bx+5,6,bx+1,9-i*.25)}
  c.strokeStyle='#896C59';c.lineWidth=3;c.stroke();c.strokeStyle='#FFF1D0';c.lineWidth=1.5;c.stroke()
 }
 if(bites)spine()
 const cuts=biteHollows.slice(0,bites)
 if(!skeleton){
  c.save();c.clip(outline)
  if(cuts.length){
   const clip=new Path2D();clip.rect(-29,-19,60,41)
   // Successive clip operations subtract the union of the bites, even when they overlap.
   for(const p of cuts){const cut=new Path2D(clip);cut.moveTo(p.x+p.r,p.y);cut.arc(p.x,p.y,p.r,0,Math.PI*2);c.clip(cut,'evenodd')}
  }
  c.fillStyle=shade;c.fill(outline)
  // Both the texture and the glint are cut by the bite mask. Never rescale the fillet.
  c.beginPath();c.rect(-25,-14,50,27);paintPropMaterial(c,'scales',-25,-14,50,27)
  c.strokeStyle=dark;c.stroke(outline)
  c.lineWidth=1.1;c.strokeStyle='#FFE7B4'
  for(const p of cuts){c.beginPath();c.arc(p.x,p.y,p.r+.5,0,Math.PI*2);c.stroke()}
  c.lineWidth=.85;c.strokeStyle=dark;c.fillStyle=dark
  if(kind==='silver'){
   for(let x=-8;x<=12;x+=7)path(c,dark,dark,[x,-13,x+5,-13,x+3,-1])
  }else if(kind==='gold'){
   for(const x of [-7,2,11]){c.beginPath();c.arc(x,x===2?1:-5,2.7,0,2*Math.PI);c.fill()}
  }else{
   for(let i=0;i<4;i++) for(let j=0;j<3;j++){
    const x=-8+i*6+(j%2)*2.5,y=-6+j*5
    c.beginPath();c.moveTo(x,y-2.3);c.quadraticCurveTo(x+4,y,x,y+2.3);c.stroke()
   }
  }
  c.beginPath();c.moveTo(-13,-6);c.quadraticCurveTo(-5,-10,10,-5)
  c.lineWidth=2;c.strokeStyle='rgba(255,252,228,.52)';c.stroke()
  c.restore()
  if(!bites){
   path(c,dailyRamp(c,0,-18,2,-10,mid,fin,dark),dark,[-7,-11,-1,-18,10,-12,15,-9])
   path(c,dailyRamp(c,-8,5,6,10,mid,light,fin),dark,[-8,6,0,10,6,5])
  }
 }
 // The first cut overlaps the cheek; protect the head on every bite, not just the skeleton.
 if(bites){
  c.save();c.clip(outline);c.fillStyle=shade;c.fillRect(-26,-16,12,30);c.restore()
 }
 c.strokeStyle=dark;c.lineWidth=1.3;c.beginPath();c.moveTo(-14,-9);c.quadraticCurveTo(-11,-2,-14,8);c.stroke()
 c.strokeStyle='#664B4C';c.lineWidth=1;c.beginPath();c.moveTo(-23,1);c.quadraticCurveTo(-24,-7,-16,-10);c.moveTo(-23,1);c.quadraticCurveTo(-21,7,-15,8);c.stroke()
 c.fillStyle='#FFF9E8';c.beginPath();c.arc(-17,-3,2.6,0,Math.PI*2);c.fill()
 c.fillStyle='#342E3D';c.beginPath();c.arc(-17.5,-2.8,1.4,0,Math.PI*2);c.fill()
 c.fillStyle='#FFFFFF';c.beginPath();c.arc(-18,-3.45,.6,0,Math.PI*2);c.fill()
 c.beginPath();c.moveTo(-23.5,2);c.lineTo(-19.5,2.4);c.stroke()
 if(wet>0){
  // Water refracts the body and tail only while submerged, never the plate or the lifted catch.
  c.save();c.globalAlpha*=wet
  c.fillStyle=dailyRamp(c,-10,-12,-4,10,'#53A8B52B','#B1F6E763','#BCFFF118','#358FAD40','#297FAF73')
  c.fill(tail);c.fill(outline);c.restore()
 }
 c.restore()
}

export function drawSceneProps(c:CanvasRenderingContext2D,id:SceneCue,t:number){
 const kind=sceneKind(id), b=sceneBeat(id,t)
 beginProp(c,t,theatreCues.find(cue=>cue.id===id)!.ms);c.lineWidth=2
 if(kind==='book'){
  boundSpread(c)
  // Let the highlight trail the eyes, skipping the gutter and fading on line return.
  if(id==='read'){
   const {scan,row}=readingBeat(t),right=scan>.5
   const x=right?203+44*(scan-.5):144+34*scan
   const y=right?239+12*row-(x-195)*.21:231+14*row+(x-135)*.21
   c.save()
   c.globalAlpha*=smooth((t-.19)/.2)*smooth(Math.abs(scan-.5)/.12)*smooth(Math.abs(row-.5)/.38)
   box(c,x-9,y-3,18,6,3,'#F6CB6A')
   const slope=right?-1:1
   c.beginPath();c.moveTo(x-8,y+4-1.6*slope);c.lineTo(x+8,y+4+1.6*slope)
   c.strokeStyle='#CD783F';c.lineWidth=1.5;c.stroke()
   c.restore()
  }else{
   path(c,dailyRamp(c,220,222,232,239,'#AC493A','#EE9372','#B65544'),'#985242',[220,222,231,220,232,238,226,234,221,240])
  }
  c.lineWidth=1.9;c.strokeStyle='#A77C50'
  for(let i=0;i<4;i++){
   c.beginPath();c.moveTo(135,231+7*i);c.lineTo(169,238+7*i)
   const end=id==='turnPage'&&i<2?214:233
   c.moveTo(195,239+6*i);c.lineTo(end,239+6*i-(end-195)*.21);c.stroke()
  }
  if(id==='turnPage'){
   // Fixed spine; a curled edge rises, turns edge-on, then lands flush on the left.
   const {x,y,curl,peel,footX,footY}=bookLeaf(t)
   // Shadow stays on the paper while the free edge crosses the spine.
   c.save();c.globalAlpha*=.28*curl
   path(c,'#9E6D39','#9E6D39',[179,230,x+8*curl,224,footX+6*curl,255,184,269])
   c.restore()
   c.beginPath();c.moveTo(179,230);c.quadraticCurveTo((179+x)/2+13*curl,(230+y)/2-18*curl,x,y)
   c.lineTo(footX,footY);c.quadraticCurveTo((184+footX)/2+9*curl,(269+footY)/2-6*curl,184,269)
   c.closePath()
   c.fillStyle=dailyRamp(c,179,230,x,y,'#C9A773',b.page<.5?'#FFF2CA':'#F3DEB5','#FFFFF7',curl>.08?'#E0BD8D':'#FFF4D2');c.fill()
   paintPropMaterial(c,'paper',Math.min(x,footX,179)-2,Math.min(y,218)-3,Math.max(14,Math.abs(x-179)+7),Math.max(55,274-y))
   c.strokeStyle='#AD804D';c.lineWidth=1.35;c.stroke()
   c.save();c.clip()
   if(peel>0)path(c,'#F6D890','#BD965A',[x-15*peel,y+5*peel,x,y,x,y+17*peel])
   c.globalAlpha*=smooth((Math.abs(x+footX-364)/2-7)/14)
   for(let i=0;i<3;i++){
    const f=.25+i*.21,edge=x+(footX-x)*f
    c.beginPath();c.moveTo(182+(edge-182)*.17,238+i*8-curl*6)
    c.lineTo(182+(edge-182)*.82,y+(footY-y)*f);c.stroke()
   }
   c.restore()
  }
 }else if(kind==='screen'){
  const cursor=browseBeat(t)
  laptop(c)
  c.save();c.beginPath();c.roundRect(83,212,111,58,4);c.clip()
  box(c,83,212,111,15,2,'#6099AD')
  for(const x of [90,96,102])box(c,x,218,3,3,1,'#EAFCFF')
  box(c,111,216,76,7,4,'#D8ECEF')
  c.save();c.beginPath();c.rect(85,227,106,42);c.clip()
  for(let i=0;i<4;i++){
   const y=230+i*29-b.scroll*54
   const hover=Math.max(0,1-Math.abs(cursor.y-y-8)/13)
   c.save();c.globalAlpha*=.76*hover
   box(c,88,y-2,97,23,4,'#FBE5A8')
   c.restore()
   box(c,91,y,29,19,3,['#F8D0AD','#C4DFD1','#AFD6EB','#E3CCE9'][i])
   if(i%2)box(c,100,y+4,11,11,5.5,'#548D80')
   else path(c,'#FFF9E5','#FFF9E5',[96,y+14,102,y+7,107,y+12,111,y+9,115,y+14])
   box(c,126,y+1,49-i*5,4,2,'#4D7179');box(c,126,y+9,57,3,2,'#ACC1CA');box(c,126,y+15,36,3,2,'#ACC1CA')
  }
  c.restore();box(c,188,229,2,36,1,'#CBDDE0');box(c,188,230+b.scroll*25,2,9,1,'#67909C')
  // Only the simulated display reflects the light. Keep the cursor above the glass.
  c.beginPath();c.roundRect(83,212,111,58,4)
  const glass=c.createLinearGradient(83,212,165,270)
  glass.addColorStop(0,'#FFFFFF52');glass.addColorStop(.38,'#FFFFFF20')
  glass.addColorStop(.39,'#FFFFFF00');glass.addColorStop(1,'#29627B12')
  c.fillStyle=glass;c.fill();paintPropMaterial(c,'glass',83,212,111,58)
  const {x,y,stroke}=cursor
  c.save();c.globalAlpha*=smooth((t-.09)/.2)*smooth((3.2-t)/.29)
  if(stroke>0){
   c.save();c.globalAlpha*=stroke;c.lineWidth=1.8;c.strokeStyle='#DB8139'
   c.beginPath();c.arc(x,y,7,0,Math.PI*2);c.stroke();c.restore()
  }
  c.lineWidth=1.35
  path(c,'#FFFEF7','#2B404D',[x,y,x+1,y+11,x+4,y+8,x+7,y+12,x+10,y+10,x+7,y+6,x+11,y+6])
  c.restore();c.restore()
  c.lineWidth=1.2
  path(c,dailyRamp(c,63,288,215,291,'#526D82','#98ADB7','#394D62'),'#2F4352',[63,288,215,288,211,291,67,291])
  path(c,dailyRamp(c,76,280,76,288,'#5B7487','#ADC6CF','#E3EFF2'),'#324553',[76,280,201,280,215,288,63,288])
  paintPropMaterial(c,'steel',63,280,152,8)
  path(c,'#728D9E','#526D7E',[127,284,151,284,153,287,125,287])
 }else if(kind==='plate'){
  // The plate and fish never scale. Crumbs travel out of the *current* hollow.
  const m=fishMeal(t),bite=biteHollows[m.bites-1]
  c.save()
  if(m.reach>.85){
   // Reveal the actual muzzle over the food, not a painted second mouth.
   const q=theatreFrame(id,t),x=184+7.5*q.yaw+30.2*Math.sin(q.yaw*.5)
   const y=126+q.headY+4.8*q.pitch+60*smooth(q.lie)+22
   c.beginPath();c.rect(0,0,360,320);c.moveTo(x+10,y);c.arc(x,y,10,0,Math.PI*2,true);c.clip()
  }
  glazedDish(c)
  fish(c,180,247,1.1,b.bites)
  c.restore()
  if(bite&&m.crumb>.04){
   c.fillStyle='#D37E52'
   for(let i=-1;i<=1;i++){
    c.beginPath();c.arc(180+1.1*bite.x+8*i*m.crumb,247+1.1*bite.y-(11-i*i*5)*m.crumb,2*m.crumb,0,Math.PI*2);c.fill()
   }
  }
  for(let j=0;j<b.bites;j++)box(c,180+biteHollows[j].x,260+j%2*3,4,3,1,'#BA7867')
  if(m.swallow){
   // A small pulse slides down the throat after the last chew.
   c.save();c.globalAlpha*=m.swallow
   const y=154+35*smooth((t-2.87)/.4)
   c.strokeStyle='#ddaa84';c.lineWidth=3
   c.beginPath();c.moveTo(175,y);c.quadraticCurveTo(184,y+8,193,y);c.stroke()
   c.restore()
  }
 }else if(kind==='pond'||kind==='rod'){
  const p=kind==='pond'?pondCatch(t):undefined
  c.save()
  if(p&&p.reach>.04){
   const {x,y}=p.paw
   c.beginPath();c.rect(0,0,360,320);c.moveTo(x+6,y);c.arc(x,y,6,0,Math.PI*2,true);c.clip()
  }
  lagoon(c,t)
  if(p)waterShadow(c,p.x,Math.max(256,p.y+8),p.hold)
  else{
   const f=lineFishing(t)
   waterShadow(c,Math.max(105,f.x),Math.min(269,Math.max(254,f.y+8)),f.lift)
  }
  c.restore()
  if(p){
   const ripple=smooth((t-.87)/.87)
   if(ripple>0&&ripple<1){
    c.save();c.globalAlpha*=1-ripple
    c.strokeStyle='#478d9e'
    c.beginPath();c.ellipse(127,243,9+41*ripple,3+8*ripple,0,0,Math.PI*2);c.stroke()
    c.restore()
   }
   fish(c,p.x,p.y,.9,0,Math.sin(t*12)*(3-2*p.hold),'gold',1-smooth(p.hold*2))
   // Droplets fall back into the pond, not backwards into the rising paw.
   if(p.splash>.01){
    c.strokeStyle='#317F9C';c.fillStyle=dailyRamp(c,127,196,127,242,'#ECFFFF','#9DE5F1','#5DB7D4')
    for(const d of [-1,1])for(let i=0;i<3;i++){
     const u=Math.min(1,(t-.87)/(.57+i*.09))
     if(u===1)continue
     const dx=7+(20+23*i)*u,dy=(40-10*i)*4*u*(1-u)
     c.beginPath();c.ellipse(127+d*dx,243-dy,2.5*p.splash,5*p.splash,d*(2*u-1)*.6,0,2*Math.PI);c.fill();c.stroke()
    }
   }
   if(p.hold>.06&&t<2.25){
    c.fillStyle='#74c1cf'
    for(let i=0;i<3;i++){
     const u=Math.max(0,Math.min(1,(t-1.34-i*.22)/.4))
     if(u>0&&u<1){
      const y=p.y+10+(244-p.y-10)*u*u
      c.beginPath();c.ellipse(p.x+12*(i-1),y,2,3.8,0,0,Math.PI*2);c.fill()
     }
    }
   }
  }else{
   const f=lineFishing(t),{grip,tipX,tipY,lureX,lureY,dip,lift}=f
   // Grip, springy bamboo tip, slack line and float all share the same pose.
   c.lineWidth=5;c.strokeStyle='#694b3d'
   c.beginPath();c.moveTo(grip.x,grip.y);c.lineTo(grip.x+24,grip.y+14);c.stroke()
   c.beginPath();c.moveTo(grip.x,grip.y)
   c.quadraticCurveTo(grip.x-28-28*lift,tipY-13-16*dip,tipX,tipY)
   c.stroke();c.strokeStyle=dailyRamp(c,tipX,tipY,grip.x,grip.y,'#F4D69C','#C88D43','#FFD685','#B06A39');c.lineWidth=2.9;c.stroke()
   c.strokeStyle='#FFF3BD';c.lineWidth=.75;c.stroke()
   c.beginPath();c.arc(grip.x+10,grip.y+12,6,0,Math.PI*2)
   c.fillStyle=dailyRamp(c,grip.x+6,grip.y+6,grip.x+15,grip.y+17,'#FFFBDF','#F7C772','#B97441');c.fill();c.strokeStyle='#7a5044';c.lineWidth=1.45;c.stroke()
   c.beginPath();c.arc(grip.x+10,grip.y+12,2.2,0,Math.PI*2);c.fillStyle='#795342';c.fill()
   c.strokeStyle='#396075';c.lineWidth=1.8;c.beginPath();c.moveTo(tipX,tipY)
   c.quadraticCurveTo((tipX+lureX)/2+15*(1-smooth((t-1.51)/.3)),(tipY+lureY)/2,lureX,lureY);c.stroke()
   c.save();c.translate(f.x,f.y);c.rotate(f.angle)
   fish(c,0,0,.82,0,Math.sin(t*10)*3,'silver',1-smooth(lift*3))
   c.restore()
   c.beginPath();c.ellipse(lureX,lureY-7,5.5,8,0,0,Math.PI*2)
   c.fillStyle=dailyRamp(c,lureX-5,lureY-15,lureX+5,lureY,'#FFE0AF','#FC765E','#D6523D','#933A31');c.fill();c.strokeStyle='#943e3b';c.stroke()
   c.strokeStyle='#fffbeb';c.lineWidth=3;c.beginPath();c.moveTo(lureX-4,lureY-6);c.lineTo(lureX+4,lureY-6);c.stroke()
   if(lift<.3){
    c.save();c.globalAlpha*=.62*dip
    c.beginPath();c.ellipse(lureX,lureY-7,6.5,9,0,0,Math.PI*2);c.clip()
    c.fillStyle='#62C3CA';c.fillRect(lureX-7,254,14,22)
    c.restore()
    c.strokeStyle='#effef8';c.lineWidth=1.7
    c.beginPath();c.ellipse(lureX,254,11+10*dip,3+2*dip,0,0,Math.PI*2);c.stroke()
   }
  }
 }
 c.restore()
}



export function drawDemoEvent(c:CanvasRenderingContext2D,id:DemoEventId,t:number){
 const line=(x:number,y:number,x2:number,y2:number,color:string,width=1.8)=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke()}
 const eventBox=(x:number,y:number,w:number,h:number,r:number,fill:string,stroke?:string)=>{
  if(w<=0||h<=0)return
  if(!stroke||w<28||h<17||typeof c.createLinearGradient!=='function'){
   box(c,x,y,w,h,r,fill,stroke)
   return
  }
  c.save()
  c.shadowColor='rgba(23,30,44,.24)'
  c.shadowBlur=3*c.canvas.height/320
  c.shadowOffsetY=2*c.canvas.height/320
  box(c,x,y,w,h,r,fill)
  c.restore()
  const light=c.createLinearGradient(x,y,x+w*.35,y+h)
  light.addColorStop(0,'rgba(255,255,255,.36)')
  light.addColorStop(.36,'rgba(255,255,255,0)')
  light.addColorStop(1,'rgba(23,42,53,.23)')
  c.fillStyle=light;c.fill()
  paintPropMaterial(c,id==='file-opened'||id==='explorer'||id==='copy'||id==='save'||id==='office-word'?'paper':'glass',x,y,w,h)
  c.strokeStyle=stroke;c.stroke()
 }
 const tail=(x:number,y:number,d:number,light:string,shade:string,edge:string)=>{
  const glaze=c.createLinearGradient(x,y,x+d*6,y+12)
  glaze.addColorStop(0,light);glaze.addColorStop(1,shade)
  c.beginPath();c.moveTo(x-d*3,y-3);c.quadraticCurveTo(x,y+12,x+d*2,y+13)
  c.quadraticCurveTo(x+d*9,y+9,x+d*14,y-3);c.closePath()
  c.strokeStyle=edge;c.fillStyle=glaze;c.fill();c.stroke()
 }
 const doc=(x:number,y:number,fill:string)=>{eventBox(x,y,43,53,5,fill,'#618683');path(c,'#D8ECE7','#618683',[x+28,y,x+43,y+15,x+28,y+15]);for(let i=0;i<3;i++)line(x+8,y+24+i*6,x+29+i%2*5,y+24+i*6,'#719894',1.1)}
 beginProp(c,t,demoEventPlans[id].ms);c.lineWidth=1.7
 switch(id){
 case 'site-changed': {
  eventBox(54,181,126,79,8,'#F3FCFA','#3F746C')
  eventBox(55,182,124,21,7,'#6BA49C')
  const slide=smooth((t-.36)/.47)
  eventBox(63+46*slide,185,43,14,6,'#DBF2EB')
  const open=smooth((t-.53)/.43)
  line(68,213,131+28*open,213,'#80B1A5',3)
  eventBox(68,220,36,23,4,open>.5?'#F7C685':'#B5E0CF')
  if(open>.5)path(c,'#FFF8DF','#FFF8DF',[82,226,92,232,82,237])
  line(112,225,166,225,'#529482',2.3);line(112,232,159-8*open,232,'#A5C9BD',1.7);line(112,239,152+9*open,239,'#A5C9BD',1.7)
  break
 }

 case 'click':{
  // Leave the mouse visible on the left and the tapping paw visible on the right.
  const b=linkBeat(t)
  eventBox(95,174,114,84,9,'#F4FBFA','#3E6D6B')
  eventBox(96,175,112,17,7,'#57918D')
  for(const x of [102,109,116])eventBox(x,182,4,4,2,'#E2F3ED')
  eventBox(125,180,75,7,4,'#D8EEE9')
  if(b.stage==='loading'){
   const progress=smooth((t-.6)/.49)
   const angle=(t-.6)*13
   c.lineWidth=3;c.strokeStyle='#408E85';c.beginPath();c.arc(152,215,9,angle,angle+4.35);c.stroke()
   eventBox(106,235,92,7,3,'#D4E9E1');eventBox(106,235,92*progress,7,3,'#449582')
  }else if(b.stage==='destination'){
   const reveal=smooth((t-1.11)/.28)
   c.translate(0,5*(1-reveal))
   eventBox(104,201,96,9,4,'#B6E3D5');line(110,205,162+21*reveal,205,'#36766C',2.5)
   eventBox(104,217,36,26,4,'#9FDAD5')
   eventBox(127,220,8,8,4,'#FFD275')
   path(c,'#4B8E7B','#4B8E7B',[107,240,116,225,124,235,130,230,137,240])
   for(let i=0;i<3;i++)line(147,220+i*9,155+(39-i*6)*reveal,220+i*9,'#598B81',2.4)
  }else{
   const active=b.stage==='activate',press=active?3*(1-b.ripple):0
   line(106,204,174,204,'#5B837E',3);line(106,211,153,211,'#A1BDBA',2)
   eventBox(105,219+press,94,19,5,active?'#38797E':'#DBEFF1','#317278')
   const ink=active?'#FFFFFF':'#256779'
   line(114,229+press,162,229+press,ink,2.6)
   line(182,225+press,188,229+press,ink);line(188,229+press,182,233+press,ink)
   const px=187-34*b.pointer,py=245-16*b.pointer+press
   if(active){c.strokeStyle='#F5B046';c.lineWidth=3;c.beginPath();c.arc(px,py,5+b.ripple*22,0,Math.PI*2);c.stroke()}
   c.lineWidth=1.8
   path(c,'#FFFFFF','#254D6B',[px,py,px+14,py+9,px+9,py+10,px+11,py+16,px+7,py+17,px+4,py+12,px,py+15])
  }
  break
 }

 case 'copy': {
  const reach=eventPose(id,Math.min(t,1.1)).paw,settle=smooth((t-1.53)/.65)
  doc(145,228,'#D9EEE9');doc(144-34*reach-9*settle,227-34*reach+25*settle,'#FFFAEC');break
 }
 case 'paste': {
  const v=smooth((t-.47)/.36)
  eventBox(173,245,80,25,6,'#E8D5F0','#815A8E')
  doc(184+8*v,194+22*v,'#FDF6FF')
  path(c,'#B58BC8','#815A8E',[174,247,196,247,201,253,225,253,231,247,252,247,249,271,177,271]);break
 }
 case 'file-opened':{
  path(c,'#DFB374','#946741',[123,231,139,219,164,219,174,231,230,231,228,273,123,273])
  const v=smooth((t-.39)/.53)
  doc(154,218-16*v,'#FFF7DD');doc(174,218-23*v,'#FFFFFF')
  path(c,'#F5CE8F','#946741',[116,247,221,247,230,272,125,272]);break
 }
 case 'answer-ready': {
  tail(233,196,1,'#cdeae5','#91bdb5','#448B80')
  eventBox(217,143,86,56,10,'#CDEAE5','#448B80')
  if(t<.49){for(let i=0;i<3;i++){c.fillStyle='#438B83';c.beginPath();c.arc(241+i*14,169-Math.sin(t*22+i)*2,2.45,0,Math.PI*2);c.fill()}}
  else for(let i=0;i<3;i++){
   const ink=smooth((t-.49-i*.12)/.22)
   if(ink>0)line(232,160+i*11,232+(56-9*i)*ink,160+i*11,i?'#6AA49E':'#3B8380',i?2.2:3)
  }
  break
 }
 case 'task.finished': {
  const v=smooth((t-.21)/.38)
  c.translate(246,158-17*v);c.scale(.78+.22*v,.78+.22*v)
  const medal=c.createLinearGradient(-14,-20,12,22)
  medal.addColorStop(0,'#f1fff2');medal.addColorStop(.46,'#bceacd');medal.addColorStop(1,'#63ae8b')
  c.fillStyle=medal;c.strokeStyle='#438D69';c.beginPath();c.arc(0,0,22,0,Math.PI*2);c.fill()
  paintPropMaterial(c,'alloy',-22,-22,44,44);c.stroke()
  c.strokeStyle='rgba(255,255,255,.62)';c.lineWidth=1
  c.beginPath();c.arc(0,0,18.5,3.5,5.7);c.stroke()
  line(-10,1,-3,8,'#337957',3.5);line(-3,8,11,-7,'#337957',3.5)
  if(v>.75){line(24,-12,33,-22,'#E0AE63');line(28,0,39,0,'#E0AE63');line(-23,-14,-30,-22,'#E0AE63')}
  break
 }

 case 'search':{
  eventBox(69,181,137,86,10,'#FBFEFD','#638F86');eventBox(80,192,113,16,7,'#DAEDE6')
  c.strokeStyle='#54937B';c.beginPath();c.arc(91,199,3.8,0,Math.PI*2);c.stroke();line(94,202,98,206,'#54937B')
  line(106,200,106+Math.min(46,t*50),200,'#679A83',2.2)
  if(t>.85)eventBox(79,218+26*smooth((t-.85)/1.19),114,12,4,'#DDF1E9')
  for(let i=0;i<3;i++){if(t<.45+i*.18)continue;eventBox(82,221+13*i,7,7,2,'#77AA92');line(95,223+13*i,187-i*7,223+13*i,'#57947E',2)}
  break
 }
 case 'download':{
  const progress=smooth((t-.44)/1.63),drop=smooth((t-1.55)/.52)
  const y=180+37*drop
  eventBox(182,222,86,42,8,'#DBEEF2','#518696')
  eventBox(207,y,34,29,4,'#FAFEFF','#518696')
  if(progress<1){
   line(224,y+6,224,y+21,'#357A98',3);line(217,y+15,224,y+21,'#357A98',3);line(224,y+21,231,y+15,'#357A98',3)
  }else{
   line(216,y+11,222,y+17,'#33826E',3);line(222,y+17,233,y+5,'#33826E',3)
  }
  path(c,'#C4E5EA','#518696',[182,230,204,230,210,238,239,238,245,230,268,230,266,264,184,264])
  eventBox(191,247,68,7,3,'#F1FBFF');eventBox(191,247,68*progress,7,3,'#388998');break
 }
 case 'office-word':{
  const lift=smooth((t-.32)/.47),lower=smooth((t-1.53)/.65)
  const x=145-12*lift,y=206-18*lift+12*lower
  eventBox(147,213,68,58,5,'#BFD8F6','#5180B7')
  eventBox(x,y,71,66,5,'#FAFCFF','#5180B7')
  eventBox(x+8,y+9,32,7,2,'#4183CF')
  for(let i=0;i<5;i++){
   const write=smooth((t-.56-i*.18)/.26)
   if(write>0)line(x+9,y+25+i*7,x+9+(i===4?31:52)*write,y+25+i*7,'#5983B9',2.3)
  }
  break
 }
 case 'office-excel':{
  const column=Math.min(4,Math.floor(smooth((t-.37)/1.33)*5))
  eventBox(131,200,101,57,5,'#F3FBF5','#458361')
  eventBox(137,205,88,7,2,'#398E64')
  for(let i=0;i<3;i++)for(let j=0;j<5;j++){
   eventBox(138+j*18,216+i*12,15,9,1,j<=column?'#9ADABB':'#D9EAE2')
  }
  c.lineWidth=2.4
  eventBox(137+18*column,215,17,35,2,'rgba(40,150,97,.12)','#186840')
  eventBox(151+18*column,248,5,5,1,'#186840')
  break
 }
 case 'office-slides':{
  const y=163+21*smooth(t/.55)
  eventBox(169,y,101,70,7,'#FFF4E5','#B88257')
  eventBox(175,y+6,89,56,3,'#FFFDFC')
  eventBox(184,y+13,48,6,3,'#D98552')
  for(let i=0;i<3;i++){
   const h=[12,21,30][i]*smooth((t-.53-i*.21)/.48)
   if(h>0)eventBox(187+i*24,y+55-h,14,h,2,['#F3BB72','#E28750','#BF5E42'][i])
  }
  line(184,y+56,252,y+56,'#B88257')
  line(219,y+70,204,y+88,'#B88257',2.6);line(219,y+70,234,y+88,'#B88257',2.6)
  break
 }
 case 'messenger':{
  const reply=smooth((t-.63)/.32)
  tail(238,83,1,'#e3f4e8','#abc8b4','#739D80')
  eventBox(227,57,61,28,10,'#E3F4E8','#739D80')
  for(let i=0;i<3;i++)eventBox(244+i*11,69-2*(1-reply)*Math.sin(t*12-i),5,5,2,'#568361')
  if(reply>0){
   c.globalAlpha*=reply;c.translate(0,7*(1-reply))
   tail(288,114,-1,'#f5faff','#afc7da','#88A4BC')
   eventBox(245,89,56,27,10,'#F5FAFF','#88A4BC')
   line(255,100,290,100,'#6289A4',2.1);line(255,106,279,106,'#89AABD',2.1)
  }
  break
 }
 case 'explorer':{
  const open=smooth((t-.36)/.68)
  eventBox(141,185,47,32,7,'#F7DE9F','#BA9760')
  eventBox(137,197,101,51,7,'#F7DE9F','#BA9760')
  doc(177,194-22*open,'#F5F9FD')
  path(c,'#FAE9BA','#BA9760',[136-9*open,197+18*open,239+9*open,197+18*open,237,248,138,248])
  eventBox(147,224,23,6,3,'#D2A65F')
  break
 }
 case 'save':{
  const fold=smooth((t-.24)/.44),corner=17*fold,y=193+8*fold
  path(c,'#FAFAEC','#638E83',[165,y,221-corner,y,221,y+corner,221,y+59,165,y+59])
  if(corner>0)path(c,'#ABD7C8','#638E83',[221-corner,y,221,y+corner,221-corner,y+corner])
  for(let i=0;i<3;i++)line(174,y+21+8*i,204-i%2*8,y+21+8*i,'#638E83',2)
  if(fold===1){
   const seal=smooth((t-.68)/.19)
   c.globalAlpha*=seal
   eventBox(202,229,33,29,10,'#91DAAF','#357352')
   line(210,243,216,249,'#29664F',3);line(216,249,228,237,'#29664F',3)
  }
  break
 }
 case 'thinking':{
  const merge=smooth((t-2.43)/.17),glow=smooth((t-2.53)/.24)
  c.fillStyle='#E8DEF2';c.strokeStyle='#9C82AF'
  for(let i=0;i<2;i++){
   c.beginPath();c.arc(231+i*10,91-i*11,(4+i*2)*smooth((t-i*.08)/.18),0,Math.PI*2);c.fill();c.stroke()
  }
  eventBox(242,35,74,40,18,glow?'#FFF5D7':'#F1E9FA','#A08BB7')
  if(merge<1){
   const bounce=1-smooth((t-1.94)/.31)
   for(let i=0;i<3;i++){
    const dot=smooth((t-.19-i*.14)/.16)
    c.fillStyle='#8865A5';c.beginPath();c.arc(279+(i-1)*17*(1-merge),55-4*bounce*Math.sin(t*8-i*.9),3.4*dot*(1-merge),0,Math.PI*2);c.fill()
   }
  }
  if(glow){
   c.save();c.translate(279,54);c.scale(glow,glow)
   c.fillStyle='#FFD069';c.strokeStyle='#B58A54';c.beginPath();c.arc(0,0,8.4,0,Math.PI*2);c.fill();c.stroke()
   line(-3,10,3,10,'#B58A54');line(-2,13,2,13,'#B58A54')
   const flash=smooth((t-2.65)/.17)*(1-smooth((t-2.9)/.34))
   for(const d of [-1,1])for(const dy of [-1,1]){
    line(d*13,dy*5,d*(18+5*flash),dy*(7+3*flash),'#C28035',2.3)
   }
   c.restore()
  }
  break
 }
 case 'app-switch':{
  const v=smooth((t-.53)/.49)
  eventBox(64-13*v,196,86,57,7,'#F5EBDD','#B99B7C');line(73-13*v,207,139-13*v,207,'#C5A98E',2)
  eventBox(190-24*v,193,100,65,8,'#E0EDF7','#7699AE');line(201-24*v,204,280-24*v,204,'#8DB4CB',2)
  eventBox(74-13*v,216,25,26,3,'#E4C7A6')
  for(let i=0;i<3;i++){
   line(105-13*v,218+i*8,138-13*v-i*4,218+i*8,'#B2997D',2)
   eventBox(201-24*v+i*18,212,13,13,3,'#8EB9D4')
  }
  line(201-24*v,236,277-24*v,236,'#689DBE',2);line(201-24*v,245,254-24*v,245,'#91B9D0',2)
  c.strokeStyle='#559591';c.lineWidth=3;c.beginPath();c.roundRect(63+103*v,191,88+15*v,66,9);c.stroke();break
 }
 case 'task.running':{
  eventBox(131,215,112,52,8,'#E0F0F4','#6596A3')
  line(144,230,202,230,'#6197A3',2.7);eventBox(143,241,86,7,3,'#BBD6DC');eventBox(143,241,Math.min(82,t*23),7,3,'#64AAB3')
  break
 }
 case 'task.failed':{
  const badge=c.createLinearGradient(234,164,257,202)
  badge.addColorStop(0,'#fff5d3');badge.addColorStop(.48,'#f9dca9');badge.addColorStop(1,'#d89b62')
  path(c,badge,'#AA785F',[247,161,270,201,224,201])
  paintPropMaterial(c,'gold',224,161,46,40)
  line(228,198,246,165,'#fff6db',1.15)
  line(247,173,247,187,'#A16749',3);c.fillStyle='#A16749';c.beginPath();c.arc(247,193,1.9,0,Math.PI*2);c.fill()
  break
 }

 }
 c.restore()
}


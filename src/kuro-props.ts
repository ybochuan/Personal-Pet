import {demoEventPlans,eventPose,theatreCues,theatreFrame,sceneBeat,sceneKind,linkBeat,fishMeal,biteHollows,type SceneCue,type DemoEventId} from './kuro-motion.ts'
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
const fishColors={
 salmon:['#A95D4E','#F5A17A','#FFE5B5','#DC8D73'],
 gold:['#BB6335','#FFC453','#FFF0BA','#EB8B37'],
 silver:['#286984','#86CFD4','#E4FAE8','#57A4B9'],
}
function fish(c:CanvasRenderingContext2D,x:number,y:number,scale:number,bites=0,swim=0,kind:keyof typeof fishColors='salmon'){
 const [dark,mid,light,fin]=fishColors[kind]
 c.save();c.translate(x,y);c.scale(scale,scale);c.lineWidth=1.45
 const skeleton=bites===3
 // The head and tail are fixed on the plate: only sections of flesh are removed.
 const outline=new Path2D('M -24 1 Q -23 -9 -10 -12 Q 7 -15 22 -2 Q 26 2 20 6 Q 11 12 -5 11 Q -20 10 -24 1 Z')
 const tail=new Path2D()
 tail.moveTo(19,1);tail.quadraticCurveTo(28,swim-3,35,swim-10)
 tail.quadraticCurveTo(32,swim-1,36,swim+9);tail.quadraticCurveTo(28,swim+7,19,4);tail.closePath()
 const shade=c.createLinearGradient(0,-13,0,12)
 shade.addColorStop(0,dark);shade.addColorStop(.46,mid);shade.addColorStop(1,light)
 c.fillStyle=fin;c.strokeStyle=dark;c.fill(tail);c.stroke(tail)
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
  c.fillStyle=shade;c.fill(outline);c.strokeStyle='#614746';c.stroke(outline)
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
  c.restore()
  if(!bites){
   path(c,fin,dark,[-7,-11,-1,-18,10,-12,15,-9])
   path(c,mid,dark,[-8,6,0,10,6,5])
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
 c.beginPath();c.moveTo(-23.5,2);c.lineTo(-19.5,2.4);c.stroke()
 c.restore()
}

export function drawSceneProps(c:CanvasRenderingContext2D,id:SceneCue,t:number){
 const kind=sceneKind(id), b=sceneBeat(id,t)
 beginProp(c,t,theatreCues.find(cue=>cue.id===id)!.ms);c.lineWidth=2
 if(kind==='book'){
  path(c,'#40736C','#244A4A',[122,225,181,237,249,221,247,263,184,276,123,265])
  path(c,'#FFF2CE','#B38658',[126,220,179,230,184,269,125,258])
  path(c,'#FFF7DD','#B38658',[179,230,244,218,246,256,184,269])
  // The reader tracks a line; a turning leaf uncovers a new chapter on the right.
  if(id==='read'){
   const x=184+84*theatreFrame(id,t).yaw
   const y=237+14*smooth((t-.3)/2.6)-Math.abs(x-184)*.2
   box(c,x-12,y-2,24,6,3,'#F6CB6A')
  }else if(b.page>.1){
   path(c,'#DA8062','#985242',[220,222,231,220,232,238,226,234,221,240])
  }
  c.lineWidth=1.9;c.strokeStyle='#A77C50'
  for(let i=0;i<4;i++){
   c.beginPath();c.moveTo(135,231+7*i);c.lineTo(169,238+7*i)
   const end=b.page>.1&&i<2?214:233
   c.moveTo(195,239+6*i);c.lineTo(end,239+6*i-(end-195)*.21);c.stroke()
  }
  if(id==='turnPage'&&b.page>0){
   // Fixed spine; a curled edge rises, turns edge-on, then lands flush on the left.
   const sweep=b.page*Math.PI, curl=Math.sin(sweep), x=185+59*Math.cos(sweep),y=218+2*b.page-24*curl
   c.beginPath();c.moveTo(179,230);c.quadraticCurveTo((179+x)/2+13*curl,(230+y)/2-18*curl,x,y)
   c.lineTo(x+2-3*b.page,y+38);c.quadraticCurveTo((184+x)/2+9*curl,(307+y)/2-6*curl,184,269)
   c.closePath();c.fillStyle=b.page<.5?'#FFF9E5':'#FFEDC1';c.fill();c.strokeStyle='#AF895F';c.stroke()
   if(Math.abs(x-182)>15)for(let i=0;i<3;i++){
    c.beginPath();c.moveTo(182+(x-182)*.17,238+i*8-curl*6)
    c.lineTo(182+(x-182)*.82,y+10+i*8);c.stroke()
   }
  }
 }else if(kind==='screen'){
  box(c,76,204,125,76,9,'#3D505E','#232F40');box(c,83,212,111,58,4,'#F2FAFC')
  c.save();c.beginPath();c.roundRect(83,212,111,58,4);c.clip()
  box(c,83,212,111,15,2,'#6099AD')
  for(const x of [90,96,102])box(c,x,218,3,3,1,'#EAFCFF')
  box(c,111,216,76,7,4,'#D8ECEF')
  c.save();c.beginPath();c.rect(85,227,106,42);c.clip()
  for(let i=0;i<4;i++){
   const y=230+i*29-b.scroll*54
   box(c,91,y,29,19,3,['#F8D0AD','#C4DFD1','#AFD6EB','#E3CCE9'][i])
   if(i%2)box(c,100,y+4,11,11,5.5,'#548D80')
   else path(c,'#FFF9E5','#FFF9E5',[96,y+14,102,y+7,107,y+12,111,y+9,115,y+14])
   box(c,126,y+1,49-i*5,4,2,'#4D7179');box(c,126,y+9,57,3,2,'#ACC1CA');box(c,126,y+15,36,3,2,'#ACC1CA')
  }
  c.restore();box(c,188,229,2,36,1,'#CBDDE0');box(c,188,230+b.scroll*25,2,9,1,'#67909C');c.restore()
  path(c,'#6D8595','#324553',[76,280,201,280,215,288,63,288])
 }else if(kind==='plate'){
  c.fillStyle='#EBE9DF';c.strokeStyle='#789389';c.beginPath();c.ellipse(180,255,54,20,0,0,Math.PI*2);c.fill();c.stroke()
  c.strokeStyle='#B9C7B7';c.lineWidth=1.5;c.beginPath();c.ellipse(180,251,44,14,0,0,Math.PI*2);c.stroke()
  fish(c,180,247,1.1,b.bites)
  const m=fishMeal(t),bite=biteHollows[m.bites-1]
  if(bite&&m.crumb>.04){
   c.fillStyle='#D37E52'
   for(let i=-1;i<=1;i++){
    c.beginPath();c.arc(180+1.1*bite.x+8*i*m.crumb,247+1.1*bite.y-(11-i*i*5)*m.crumb,2*m.crumb,0,Math.PI*2);c.fill()
   }
  }
  for(let j=0;j<b.bites;j++)box(c,180+biteHollows[j].x,260+j%2*3,4,3,1,'#BA7867')
 }else if(kind==='pond'||kind==='rod'){
  c.fillStyle='#B3E5DD';c.strokeStyle='#538E89';c.beginPath();c.ellipse(172,257,97,29,0,0,Math.PI*2);c.fill();c.stroke()
  c.strokeStyle='#6CACAA'
  for(let j=0;j<3;j++){
   c.beginPath();c.ellipse(143+48*j,262+4*(j%2),10+j*4+2*Math.sin(t*4+j),3,0,0,Math.PI*2);c.stroke()
  }
  if(kind==='pond'){
   const dash=smooth((t-.32)/.58)
   const x=127+13*b.lift+(1-dash)*(51+12*Math.sin(t*5))
   const y=255-22*dash-9*b.lift
   fish(c,x,y,.9,0,Math.sin(t*12)*(1-b.lift)*3,'gold')
   // The splash stays at impact while the catch settles in the paw.
   if(b.splash>.01){
    c.strokeStyle='#448D9A';c.fillStyle='#B7EAF4'
    c.beginPath();c.ellipse(127,243,16+24*b.splash,3+4*b.splash,0,0,Math.PI*2);c.stroke()
    for(const d of [-1,1])for(let i=0;i<3;i++){
     const dx=(19+10*i)*b.splash,dy=(42-10*i)*b.splash
     c.beginPath();c.ellipse(127+d*dx,243-dy,2.5*b.splash,5*b.splash,-d*.45,0,2*Math.PI);c.fill();c.stroke()
    }
   }
  }else{
   const bite=Math.max(0,1-Math.abs(t-1.79)*6), tipY=166-43*b.lift+3*bite, lureY=254-75*b.lift+7*bite
   const paw=theatreFrame(id,t).paw,gripX=164+45*paw,gripY=235-22*paw
   c.strokeStyle='#A6754D';c.lineWidth=4;c.beginPath();c.moveTo(gripX,gripY);c.quadraticCurveTo(154,tipY-20,121,tipY);c.stroke()
   c.strokeStyle='#486877';c.lineWidth=1.8;c.beginPath();c.moveTo(121,tipY);c.quadraticCurveTo(123+9*(1-b.lift),tipY+(lureY-tipY)*.57,118,lureY);c.stroke()
   // The mouth is at (-23.5,2) in fish space. Keep it pinned to the line after contact.
   const approach=1-smooth((t-.58)/1.16)
   fish(c,118+.82*23.5+78*approach,lureY-.82*2+6*approach,.82,0,Math.sin(t*10)*3,'silver')
   c.fillStyle='#F18B7F';c.beginPath();c.arc(118,lureY-3,4,0,Math.PI*2);c.fill();c.stroke()
   if(b.lift<.3){c.strokeStyle='#EFFEF8';c.beginPath();c.ellipse(118,256,12+bite*8,3+bite*2,0,0,Math.PI*2);c.stroke()}
  }
 }
 c.restore()
}



export function drawDemoEvent(c:CanvasRenderingContext2D,id:DemoEventId,t:number){
 const line=(x:number,y:number,x2:number,y2:number,color:string,width=1.8)=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke()}
 const doc=(x:number,y:number,fill:string)=>{box(c,x,y,43,53,5,fill,'#618683');path(c,'#D8ECE7','#618683',[x+28,y,x+43,y+15,x+28,y+15]);for(let i=0;i<3;i++)line(x+8,y+24+i*6,x+29+i%2*5,y+24+i*6,'#719894',1.1)}
 beginProp(c,t,demoEventPlans[id].ms);c.lineWidth=1.7
 switch(id){
 case 'site-changed': {
  box(c,54,181,126,79,8,'#F3FCFA','#3F746C')
  box(c,55,182,124,21,7,'#6BA49C')
  const slide=smooth((t-.36)/.47)
  box(c,63+46*slide,185,43,14,6,'#DBF2EB')
  const open=smooth((t-.53)/.43)
  line(68,213,131+28*open,213,'#80B1A5',3)
  box(c,68,220,36,23,4,open>.5?'#F7C685':'#B5E0CF')
  if(open>.5)path(c,'#FFF8DF','#FFF8DF',[82,226,92,232,82,237])
  line(112,225,166,225,'#529482',2.3);line(112,232,159-8*open,232,'#A5C9BD',1.7);line(112,239,152+9*open,239,'#A5C9BD',1.7)
  break
 }

 case 'click':{
  // Leave the mouse visible on the left and the tapping paw visible on the right.
  const b=linkBeat(t)
  box(c,95,174,114,84,9,'#F4FBFA','#3E6D6B')
  box(c,96,175,112,17,7,'#57918D')
  for(const x of [102,109,116])box(c,x,182,4,4,2,'#E2F3ED')
  box(c,125,180,75,7,4,'#D8EEE9')
  if(b.stage==='loading'){
   const progress=smooth((t-.6)/.49)
   const angle=(t-.6)*13
   c.lineWidth=3;c.strokeStyle='#408E85';c.beginPath();c.arc(152,215,9,angle,angle+4.35);c.stroke()
   box(c,106,235,92,7,3,'#D4E9E1');box(c,106,235,92*progress,7,3,'#449582')
  }else if(b.stage==='destination'){
   const reveal=smooth((t-1.11)/.28)
   c.translate(0,5*(1-reveal))
   box(c,104,201,96,9,4,'#B6E3D5');line(110,205,162+21*reveal,205,'#36766C',2.5)
   box(c,104,217,36,26,4,'#9FDAD5')
   box(c,127,220,8,8,4,'#FFD275')
   path(c,'#4B8E7B','#4B8E7B',[107,240,116,225,124,235,130,230,137,240])
   for(let i=0;i<3;i++)line(147,220+i*9,155+(39-i*6)*reveal,220+i*9,'#598B81',2.4)
  }else{
   const active=b.stage==='activate',press=active?3*(1-b.ripple):0
   line(106,204,174,204,'#5B837E',3);line(106,211,153,211,'#A1BDBA',2)
   box(c,105,219+press,94,19,5,active?'#38797E':'#DBEFF1','#317278')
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
  box(c,173,245,80,25,6,'#E8D5F0','#815A8E')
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
  box(c,217,143,86,56,10,'#CDEAE5','#448B80')
  path(c,'#CDEAE5','#448B80',[228,197,229,209,244,197])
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
  c.fillStyle='#BCEACD';c.strokeStyle='#438D69';c.beginPath();c.arc(0,0,22,0,Math.PI*2);c.fill();c.stroke()
  line(-10,1,-3,8,'#337957',3.5);line(-3,8,11,-7,'#337957',3.5)
  if(v>.75){line(24,-12,33,-22,'#E0AE63');line(28,0,39,0,'#E0AE63');line(-23,-14,-30,-22,'#E0AE63')}
  break
 }

 case 'search':{
  box(c,69,181,137,86,10,'#FBFEFD','#638F86');box(c,80,192,113,16,7,'#DAEDE6')
  c.strokeStyle='#54937B';c.beginPath();c.arc(91,199,3.8,0,Math.PI*2);c.stroke();line(94,202,98,206,'#54937B')
  line(106,200,106+Math.min(46,t*50),200,'#679A83',2.2)
  if(t>.85)box(c,79,218+26*smooth((t-.85)/1.19),114,12,4,'#DDF1E9')
  for(let i=0;i<3;i++){if(t<.45+i*.18)continue;box(c,82,221+13*i,7,7,2,'#77AA92');line(95,223+13*i,187-i*7,223+13*i,'#57947E',2)}
  break
 }
 case 'download':{
  const progress=smooth((t-.44)/1.63),drop=smooth((t-1.55)/.52)
  const y=180+37*drop
  box(c,182,222,86,42,8,'#DBEEF2','#518696')
  box(c,207,y,34,29,4,'#FAFEFF','#518696')
  if(progress<1){
   line(224,y+6,224,y+21,'#357A98',3);line(217,y+15,224,y+21,'#357A98',3);line(224,y+21,231,y+15,'#357A98',3)
  }else{
   line(216,y+11,222,y+17,'#33826E',3);line(222,y+17,233,y+5,'#33826E',3)
  }
  path(c,'#C4E5EA','#518696',[182,230,204,230,210,238,239,238,245,230,268,230,266,264,184,264])
  box(c,191,247,68,7,3,'#F1FBFF');box(c,191,247,68*progress,7,3,'#388998');break
 }
 case 'office-word':{
  const lift=smooth((t-.32)/.47),lower=smooth((t-1.53)/.65)
  const x=145-12*lift,y=206-18*lift+12*lower
  box(c,147,213,68,58,5,'#BFD8F6','#5180B7')
  box(c,x,y,71,66,5,'#FAFCFF','#5180B7')
  box(c,x+8,y+9,32,7,2,'#4183CF')
  for(let i=0;i<5;i++){
   const write=smooth((t-.56-i*.18)/.26)
   if(write>0)line(x+9,y+25+i*7,x+9+(i===4?31:52)*write,y+25+i*7,'#5983B9',2.3)
  }
  break
 }
 case 'office-excel':{
  const column=Math.min(4,Math.floor(smooth((t-.37)/1.33)*5))
  box(c,131,200,101,57,5,'#F3FBF5','#458361')
  box(c,137,205,88,7,2,'#398E64')
  for(let i=0;i<3;i++)for(let j=0;j<5;j++){
   box(c,138+j*18,216+i*12,15,9,1,j<=column?'#9ADABB':'#D9EAE2')
  }
  c.lineWidth=2.4
  box(c,137+18*column,215,17,35,2,'rgba(40,150,97,.12)','#186840')
  box(c,151+18*column,248,5,5,1,'#186840')
  break
 }
 case 'office-slides':{
  const y=163+21*smooth(t/.55)
  box(c,169,y,101,70,7,'#FFF4E5','#B88257')
  box(c,175,y+6,89,56,3,'#FFFDFC')
  box(c,184,y+13,48,6,3,'#D98552')
  for(let i=0;i<3;i++){
   const h=[12,21,30][i]*smooth((t-.53-i*.21)/.48)
   if(h>0)box(c,187+i*24,y+55-h,14,h,2,['#F3BB72','#E28750','#BF5E42'][i])
  }
  line(184,y+56,252,y+56,'#B88257')
  line(219,y+70,204,y+88,'#B88257',2.6);line(219,y+70,234,y+88,'#B88257',2.6)
  break
 }
 case 'messenger':{
  const reply=smooth((t-.63)/.32)
  box(c,227,57,61,28,10,'#E3F4E8','#739D80')
  for(let i=0;i<3;i++)box(c,244+i*11,69-2*(1-reply)*Math.sin(t*12-i),5,5,2,'#568361')
  if(reply>0){
   c.globalAlpha*=reply;c.translate(0,7*(1-reply))
   box(c,245,89,56,27,10,'#F5FAFF','#88A4BC')
   line(255,100,290,100,'#6289A4',2.1);line(255,106,279,106,'#89AABD',2.1)
  }
  break
 }
 case 'explorer':{
  const open=smooth((t-.36)/.68)
  box(c,141,185,47,32,7,'#F7DE9F','#BA9760')
  box(c,137,197,101,51,7,'#F7DE9F','#BA9760')
  doc(177,194-22*open,'#F5F9FD')
  path(c,'#FAE9BA','#BA9760',[136-9*open,197+18*open,239+9*open,197+18*open,237,248,138,248])
  box(c,147,224,23,6,3,'#D2A65F')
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
   box(c,202,229,33,29,10,'#91DAAF','#357352')
   line(210,243,216,249,'#29664F',3);line(216,249,228,237,'#29664F',3)
  }
  break
 }
 case 'thinking':{
  c.fillStyle='#E8DEF2';c.strokeStyle='#9C82AF';c.beginPath();c.arc(200,88,4,0,Math.PI*2);c.fill();c.stroke();c.beginPath();c.arc(210,77,6,0,Math.PI*2);c.fill();c.stroke()
  box(c,218,37,82,41,18,t<2.44?'#F1E9FA':'#FFF5D7','#A08BB7')
  if(t<2.44){
   const bounce=1-smooth((t-1.95)/.31)
   for(let i=0;i<3;i++){
    c.fillStyle='#8865A5';c.beginPath();c.arc(237+i*17,58-4*bounce*Math.sin(t*8-i*.9),3.4,0,Math.PI*2);c.fill()
   }
  }else{
   const glow=smooth((t-2.44)/.3)
   c.fillStyle='#FFD069';c.strokeStyle='#B58A54';c.beginPath();c.arc(258,54,8.4,0,Math.PI*2);c.fill();c.stroke()
   line(255,64,261,64,'#B58A54');line(257,67,260,67,'#B58A54')
   for(const d of [-1,1])for(const dy of [-1,1]){
    line(258+d*13,54+dy*5,258+d*(13+7*glow),54+dy*(5+4*glow),'#C28035',2.3)
   }
  }
  break
 }
 case 'app-switch':{
  const v=smooth((t-.53)/.49)
  box(c,64-13*v,196,86,57,7,'#F5EBDD','#B99B7C');line(73-13*v,207,139-13*v,207,'#C5A98E',2)
  box(c,190-24*v,193,100,65,8,'#E0EDF7','#7699AE');line(201-24*v,204,280-24*v,204,'#8DB4CB',2)
  box(c,74-13*v,216,25,26,3,'#E4C7A6')
  for(let i=0;i<3;i++){
   line(105-13*v,218+i*8,138-13*v-i*4,218+i*8,'#B2997D',2)
   box(c,201-24*v+i*18,212,13,13,3,'#8EB9D4')
  }
  line(201-24*v,236,277-24*v,236,'#689DBE',2);line(201-24*v,245,254-24*v,245,'#91B9D0',2)
  c.strokeStyle='#559591';c.lineWidth=3;c.beginPath();c.roundRect(63+103*v,191,88+15*v,66,9);c.stroke();break
 }
 case 'task.running':{
  box(c,131,215,112,52,8,'#E0F0F4','#6596A3')
  line(144,230,202,230,'#6197A3',2.7);box(c,143,241,86,7,3,'#BBD6DC');box(c,143,241,Math.min(82,t*23),7,3,'#64AAB3')
  break
 }
 case 'task.failed':{
  path(c,'#F9DCA9','#AA785F',[247,161,270,201,224,201])
  line(247,173,247,187,'#A16749',3);c.fillStyle='#A16749';c.beginPath();c.arc(247,193,1.9,0,Math.PI*2);c.fill()
  break
 }

 }
 c.restore()
}


import {sceneBeat,sceneKind,linkBeat,fishMeal,biteHollows,type SceneCue,type DemoEventId} from './kuro-motion'
function path(c:CanvasRenderingContext2D,fill:string|CanvasGradient,stroke:string,xy:number[]){
 c.beginPath();c.moveTo(xy[0],xy[1]);for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.stroke()
}
function box(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,fill:string,stroke?:string){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.stroke()}
}
function fish(c:CanvasRenderingContext2D,x:number,y:number,scale:number,bites=0,swim=0){
 c.save();c.translate(x,y);c.scale(scale,scale);c.lineWidth=1.45
 const skeleton=bites===3
 // The head and tail are fixed on the plate: only sections of flesh are removed.
 const outline=new Path2D('M -24 1 Q -23 -9 -10 -12 Q 7 -15 22 -2 Q 26 2 20 6 Q 11 12 -5 11 Q -20 10 -24 1 Z')
 const tail=new Path2D()
 tail.moveTo(19,1);tail.quadraticCurveTo(28,swim-3,35,swim-10)
 tail.quadraticCurveTo(32,swim-1,36,swim+9);tail.quadraticCurveTo(28,swim+7,19,4);tail.closePath()
 const shade=c.createLinearGradient(0,-13,0,12)
 shade.addColorStop(0,'#A95D4E');shade.addColorStop(.46,'#F5A17A');shade.addColorStop(1,'#FFE5B5')
 c.fillStyle='#DC8D73';c.strokeStyle='#664B4C';c.fill(tail);c.stroke(tail)
 c.strokeStyle='#A95D56';c.lineWidth=.7;c.beginPath();c.moveTo(23,2);c.lineTo(33,swim-5);c.moveTo(23,3);c.lineTo(33,swim+5);c.stroke();c.lineWidth=1.45
 const spine=()=>{
  c.strokeStyle='#9B7B67';c.lineWidth=3;c.beginPath();c.moveTo(-15,1.5);c.quadraticCurveTo(4,-2,23,1.7);c.stroke();c.strokeStyle='#FFF1D0';c.lineWidth=1.5;c.stroke()
  for(let i=0;i<6;i++){const bx=-13+i*5.5;c.beginPath();c.moveTo(bx,-.4);c.quadraticCurveTo(bx+4,-6,bx+2,-9+i*.35);c.moveTo(bx,0);c.quadraticCurveTo(bx+5,6,bx+1,9-i*.25);c.stroke()}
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
  c.lineWidth=.85;c.strokeStyle='#BD765D'
  for(let i=0;i<4;i++) for(let j=0;j<3;j++){
   const x=-8+i*6+(j%2)*2.5,y=-6+j*5
   c.beginPath();c.moveTo(x,y-2.3);c.quadraticCurveTo(x+4,y,x,y+2.3);c.stroke()
  }
  c.restore()
  if(!bites){
   path(c,'#B86D5B','#664B4C',[-7,-11,-1,-18,10,-12,15,-9])
   path(c,'#FAB080','#A25E53',[-8,6,0,10,6,5])
  }
 }else{
  c.save();c.clip(outline);c.fillStyle=shade;c.fillRect(-26,-16,12,30);c.restore()
 }
 c.strokeStyle='#664B4C';c.lineWidth=1;c.beginPath();c.moveTo(-23,1);c.quadraticCurveTo(-24,-7,-16,-10);c.moveTo(-23,1);c.quadraticCurveTo(-21,7,-15,8);c.stroke()
 c.fillStyle='#FFF9E8';c.beginPath();c.arc(-17,-3,2.6,0,Math.PI*2);c.fill()
 c.fillStyle='#342E3D';c.beginPath();c.arc(-17.5,-2.8,1.4,0,Math.PI*2);c.fill()
 c.beginPath();c.moveTo(-23.5,2);c.lineTo(-19.5,2.4);c.stroke()
 c.restore()
}

export function drawSceneProps(c:CanvasRenderingContext2D,id:SceneCue,t:number){
 const kind=sceneKind(id), b=sceneBeat(id,t)
 c.save();c.scale(c.canvas.width/360,c.canvas.height/320);c.lineWidth=2;c.lineJoin='round';c.lineCap='round'
 if(kind==='book'){
  path(c,'#40736C','#244A4A',[122,225,181,237,249,221,247,263,184,276,123,265])
  path(c,'#FFF2CE','#B38658',[126,220,179,230,184,269,125,258])
  path(c,'#FFF7DD','#B38658',[179,230,244,218,246,256,184,269])
  const glint=c.createLinearGradient(126,220,246,260);glint.addColorStop(0,'rgba(255,255,255,.30)');glint.addColorStop(1,'rgba(211,171,128,.35)');path(c,glint,'#CFB693',[127,221,179,231,184,268,125,258]);c.lineWidth=1.6;c.strokeStyle='#B69368'
  for(let i=0;i<4;i++){c.beginPath();c.moveTo(135,231+7*i);c.lineTo(169,238+7*i);c.moveTo(195,239+6*i);c.lineTo(233,231+6*i);c.stroke()}
  if(id==='turnPage'&&b.page>0&&b.page<1){
   const sweep=b.page*Math.PI;const e=184+60*Math.cos(sweep),y=230-31*Math.sin(sweep)
   path(c,'#FFFBE8','#AF895F',[183,232,e,y,e-1,y+33,184,267])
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
   box(c,91,y,29,19,3,i%2?'#C4DFD1':'#F8D0AD');box(c,126,y+1,49,4,2,'#4D7179');box(c,126,y+9,57,3,2,'#ACC1CA');box(c,126,y+15,36,3,2,'#ACC1CA')
  }
  c.restore();box(c,188,229,2,36,1,'#CBDDE0');box(c,188,230+b.scroll*25,2,9,1,'#67909C');c.restore()
  path(c,'#6D8595','#324553',[76,280,201,280,215,288,63,288])
 }else if(kind==='plate'){
  c.fillStyle='#EBE9DF';c.strokeStyle='#789389';c.beginPath();c.ellipse(180,255,54,20,0,0,Math.PI*2);c.fill();c.stroke()
  c.strokeStyle='#B9C7B7';c.lineWidth=1.5;c.beginPath();c.ellipse(180,251,44,14,0,0,Math.PI*2);c.stroke()
  fish(c,180,247,1.1,b.bites)
  const m=fishMeal(t);if(m.crumb>.04){c.fillStyle='#D89B73';for(let i=0;i<3;i++){c.beginPath();c.arc(167+i*7,239-(i+3)*m.crumb,1.2+m.crumb,0,Math.PI*2);c.fill()}}
  for(let j=0;j<b.bites;j++)box(c,157+8*j,257+j%2*4,4,3,1,'#BA7867')
 }else if(kind==='pond'||kind==='rod'){
  c.fillStyle='#B3E5DD';c.strokeStyle='#538E89';c.beginPath();c.ellipse(172,260,97,27,0,0,Math.PI*2);c.fill();c.stroke()
  c.strokeStyle='#6CACAA'
  for(let j=0;j<3;j++){c.beginPath();c.ellipse(152+46*j,253+5*(j%2),10+j*5,3,0,0,Math.PI*2);c.stroke()}
  if(kind==='pond'){
   const x=142+Math.sin(t*4.4)*23+45*b.lift
   fish(c,x,258-72*b.lift,.9,0,Math.sin(t*12)*(1-b.lift)*3)
   if(b.splash>.01){c.strokeStyle='#519CA6';for(let i=0;i<6;i++){const angle=i*Math.PI/5; c.beginPath();c.moveTo(x+Math.cos(angle)*19*b.splash,258-Math.sin(angle)*34*b.splash);c.lineTo(x+Math.cos(angle)*26*b.splash,258-Math.sin(angle)*43*b.splash);c.stroke()}}
  }else{
   const bite=Math.max(0,1-Math.abs(t-1.79)*6);const tipY=166-43*b.lift+3*bite, lureY=254-75*b.lift+7*bite
   c.strokeStyle='#A6754D';c.lineWidth=4;c.beginPath();c.moveTo(212,226);c.quadraticCurveTo(170,tipY-20,121,tipY);c.stroke()
   c.strokeStyle='#486877';c.lineWidth=1.8;c.beginPath();c.moveTo(121,tipY);c.quadraticCurveTo(123+9*(1-b.lift),tipY+(lureY-tipY)*.57,118,lureY);c.stroke()
   c.fillStyle='#F18B7F';c.beginPath();c.arc(118,lureY,4,0,Math.PI*2);c.fill();if(b.lift<.3){c.strokeStyle='#DFF9EA';c.beginPath();c.ellipse(118,lureY+2,12+bite*8,3+bite*2,0,0,Math.PI*2);c.stroke()}
   if(b.lift>.18)fish(c,119,lureY+9,.82,0,Math.sin(t*10)*3)
  }
 }
 c.restore()
}



export function drawDemoEvent(c:CanvasRenderingContext2D,id:DemoEventId,t:number){
 const smooth=(u:number)=>{const v=Math.max(0,Math.min(1,u));return v*v*(3-2*v)}
 const line=(x:number,y:number,x2:number,y2:number,color:string,width=1.8)=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke()}
 const doc=(x:number,y:number,fill:string)=>{box(c,x,y,43,53,5,fill,'#618683');path(c,'#D8ECE7','#618683',[x+28,y,x+43,y+15,x+28,y+15]);for(let i=0;i<3;i++)line(x+8,y+24+i*6,x+29+i%2*5,y+24+i*6,'#719894',1.1)}
 c.save();c.scale(c.canvas.width/360,c.canvas.height/320);c.lineJoin='round';c.lineCap='round';c.lineWidth=1.7
 switch(id){
 case 'site-changed': {
  box(c,54,181,126,79,8,'#F3FCFA','#3F746C')
  box(c,55,182,124,21,7,'#6BA49C')
  const slide=smooth((t-.36)/.47)
  box(c,63+46*slide,185,43,14,6,'#DBF2EB')
  line(68,213,131,213,'#80B1A5',3)
  box(c,68,220,36,23,4,'#B5E0CF')
  line(112,225,166,225,'#529482',2.3);line(112,232,159,232,'#A5C9BD',1.7);line(112,239,152,239,'#A5C9BD',1.7)
  break
 }

 case 'click':{
  const b=linkBeat(t),done=b.stage==='destination', loading=b.stage==='loading'
  box(c,64,172,155,100,10,'#F4FBFA','#4C7A78')
  box(c,65,173,153,21,8,'#679993')
  for(const x of [77,84,91])box(c,x,181,4,4,1,'#E2F3ED')
  box(c,101,180,103,8,4,'#D8EEE9')
  if(loading){
   box(c,78,232,125,6,3,'#D4E9E1');box(c,78,232,125*smooth((t-.57)/.48),6,3,'#4B9B88')
  }else{
   box(c,79,203,123,12,4,done?'#C4E9DA':'#D6ECE9')
   line(88,209,done?180:162,209,done?'#529978':'#5C9B91',2)
   if(done){box(c,81,225,39,26,5,'#91C5AE');for(let i=0;i<3;i++)line(127,228+i*8,194-i*6,228+i*8,'#76A99B',1.9)}
   else{
    box(c,84,224,97,18,5,b.stage==='activate'?'#90C6CC':'#D7EDF2','#72AAA8')
    line(93,234,160,234,'#337B87',2);line(169,230,175,234,'#3C687F');line(175,234,169,238,'#3C687F')
    const px=186-35*b.pointer,py=259-24*b.pointer
    if(b.stage==='activate'){c.strokeStyle='#90BEEC';c.beginPath();c.arc(151,235,4+b.ripple*16,0,Math.PI*2);c.stroke()}
    path(c,'#FFFFFF','#346382',[px,py,px+13,py+9,px+8,py+10,px+9,py+15,px+5,py+16,px+3,py+12,px,py+14])
   }
  }
  break
 }

 case 'copy': {
  doc(111,230,'#D9EEE9');const up=smooth((t-.42)/.45);const settle=smooth((t-1.65)/.49)
  doc(112+37*up,229-26*up+15*settle,'#FFFAEC');break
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
  doc(154,221-19*v,'#FFF7DD');doc(174,223-28*v,'#FFFFFF')
  path(c,'#F5CE8F','#946741',[116,247,221,247,230,272,125,272]);break
 }
 case 'answer-ready': {
  box(c,217,143,86,56,10,'#CDEAE5','#448B80')
  path(c,'#CDEAE5','#448B80',[228,197,229,209,244,197])
  if(t<.49){for(let i=0;i<3;i++){c.fillStyle='#438B83';c.beginPath();c.arc(241+i*14,169-Math.sin(t*22+i)*2,2.45,0,Math.PI*2);c.fill()}}
  else {line(232,160,288,160,'#3B8380',3);line(232,172,280,172,'#6AA49E',2.2);line(232,183,267,183,'#6AA49E',2.2)}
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
  for(let i=0;i<3;i++){if(t<.45+i*.18)continue;box(c,82,221+13*i,7,7,2,'#91BFAA');line(95,223+13*i,187-i*7,223+13*i,'#77A897',2)}
  break
 }
 case 'download':{
  box(c,210,194,92,62,10,'#DBEEF2','#5994A1');line(255,206,255,227,'#447D92',2.6);line(247,220,255,227,'#447D92',2.6);line(255,227,263,220,'#447D92',2.6)
  box(c,222,240,68,6,3,'#B4D8DD');box(c,222,240,68*smooth((t-.44)/1.63),6,3,'#4E9CA8');break
 }
 case 'office-word':{
  doc(155,172,'#E7EFFC')
  for(let i=0;i<5;i++)line(165,203+i*5,204-i%2*9,203+i*5,'#7092BE',1.4)
  box(c,187+smooth((t-.35)/.66)*30,174,29,47,4,'#FCFDFF','#719ACD')
  break
 }
 case 'office-excel':{
  box(c,131,193,101,50,5,'#E7F7ED','#599876')
  for(let i=0;i<3;i++)for(let j=0;j<5;j++)box(c,138+j*18,201+i*12,15,9,1,Math.floor(t*6)%15===i*5+j?'#4AA778':'#BFDCC9')
  break
 }
 case 'office-slides':{
  const y=145+21*smooth(t/.55)
  box(c,169,y,101,70,7,'#FFF4E5','#B88257')
  box(c,175,y+6,89,56,3,'#FFFDFC')
  box(c,184,y+13,48,7,3,'#E69A6C')
  line(223,y+70,218,y+88,'#B88257',2.6)
  break
 }
 case 'messenger':{
  const bob=4*Math.sin(t*4)
  box(c,203,73+bob,61,29,10,'#E3F4E8','#739D80')
  box(c,222,97-bob,46,26,9,'#F5FAFF','#88A4BC')
  for(let i=0;i<3;i++)box(c,218+i*11,87+bob,4,4,2,'#729D80')
  break
 }
 case 'explorer':{
  box(c,141,185,47,32,7,'#F7DE9F','#BA9760')
  box(c,131,199,111,49,7,'#FAE9BA','#C3A366')
  if(t>.36){const rise=12*smooth((t-.36)/.68);box(c,172,211-rise,43,24,6,'#F5F9FD','#93A9BE')}
  break
 }
 case 'save':{
  doc(185,195,'#DBEDE7');const on=t>.65
  box(c,212,225,31,22,5,on?'#99D6B0':'#E6CBA5',on?'#4D9975':'#A87951')
  if(on){line(220,236,225,240,'#397852',2.6);line(225,240,236,231,'#397852',2.6)}
  else {line(219,234,237,234,'#A77952',2);line(219,239,232,239,'#A77952',2)}
  break
 }
 case 'thinking':{
  c.fillStyle='#E8DEF2';c.strokeStyle='#9C82AF';c.beginPath();c.arc(200,88,4,0,Math.PI*2);c.fill();c.stroke();c.beginPath();c.arc(210,77,6,0,Math.PI*2);c.fill();c.stroke()
  box(c,218,37,82,41,18,'#F1E9FA','#A08BB7')
  if(t<2.44){for(let i=0;i<3;i++){c.fillStyle='#9A80B2';c.beginPath();c.arc(237+i*17,58-3*Math.sin(t*8-i*.9),2.8,0,Math.PI*2);c.fill()}}
  else {c.fillStyle='#FFD590';c.strokeStyle='#B58A54';c.beginPath();c.arc(258,54,8.4,0,Math.PI*2);c.fill();c.stroke();line(255,64,261,64,'#B58A54');line(257,67,260,67,'#B58A54');line(245,51,241,50,'#D49C64');line(270,51,276,49,'#D49C64')}
  break
 }
 case 'app-switch':{
  const v=smooth((t-.53)/.49)
  box(c,64-13*v,196,86,57,7,'#F5EBDD','#B99B7C');line(73-13*v,207,139-13*v,207,'#C5A98E',2)
  box(c,190-24*v,193,100,65,8,'#E0EDF7','#7699AE');line(201-24*v,204,280-24*v,204,'#8DB4CB',2)
  c.strokeStyle='#74AEAE';c.lineWidth=3;c.beginPath();c.roundRect(63+103*v,191,88+15*v,66,9);c.stroke();break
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


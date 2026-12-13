import { polygonRelief, relieve, type Relief } from './occasion-materials.ts'
// Pure choreography on Kuro's 360×320 rig. A paw and its held prop share a point;
// the foreground can cut a small hole to show the real skin gripping an edge.
type C = CanvasRenderingContext2D
type Point = {x:number;y:number}
type Rig = Readonly<Record<string,number|boolean|Point>>
type Stage = 'day'|'7d'|'3d'|'1d'
type Shot = {pose:Rig; front:(c:C)=>void; behind?:(c:C)=>void}
type Frame = {ms:number; pose:Rig; paint:(ctx:C,layer:'behind'|'front')=>void}
type Story = (t:number,s:Stage)=>Shot
const tau = 2*Math.PI
const ink='#442d35', ivory='#fff5d9', gold='#ffcd64', teal='#237c7d', rose='#cb4050'
const pt=(x:number,y:number)=>({x,y})
const span=(x:number,a:number,b:number)=>Math.max(0,Math.min(1,(x-a)/(b-a)))
function ease(x:number,a:number,b:number){ const u=span(x,a,b);return u*u*(3-2*u) }
const pulse=(t:number,a:number,b:number,c:number,d:number)=>ease(t,a,b)-ease(t,c,d)
const mix=(a:Point,b:Point,k:number)=>pt(a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k)
function hold(leftPaw:Point,rightPaw:Point,x:number,y:number,extra:Rig={}):Rig{
  return {leftPaw,rightPaw,leftPawActive:true,rightPawActive:true,eyeGazeX:x,eyeGazeY:y,
    headYaw:.65*x,headPitch:.64*y,...extra}
}
function at(c:C,x:number,y:number,angle:number,draw:()=>void){
  c.save(); c.translate(x,y); c.rotate(angle); draw(); c.restore()
}
function finish(c:C,color:string,edge:string,w:number,surface?:Relief){
  if(color){ c.fillStyle=color; c.fill();if(surface)relieve(c,color,surface) }
  if(edge){ c.strokeStyle=edge; c.lineWidth=w; c.stroke() }
}
function oval(c:C,x:number,y:number,rx:number,ry:number,color:string,edge='',w=2,r=0,material:Relief[4]='round'){
  c.beginPath();c.ellipse(x,y,rx,ry,r,0,tau);finish(c,color,edge,w,[x-rx,y-ry,2*rx,2*ry,material])
}
function box(c:C,x:number,y:number,w:number,h:number,r:number,col:string,edge=ink,lw=2,material:Relief[4]='paper'){
  c.beginPath(); c.roundRect(x,y,w,h,r);finish(c,col,edge,lw,[x,y,w,h,material])
}
function path(c:C,points:number[],color:string,edge=ink,w=2){
  c.beginPath();c.moveTo(points[0],points[1])
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
  if(color)c.closePath()
  finish(c,color,edge,w,color?polygonRelief(points):undefined)
}
function line(c:C,color:string,width:number,...points:number[]){path(c,points,'',color,width)}
function curve(c:C,color:string,width:number,x:number,y:number,cx:number,cy:number,ex:number,ey:number){
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(cx,cy,ex,ey);finish(c,'',color,width)
}
function pinch(c:C,...paws:Point[]){
  c.beginPath();c.rect(0,0,360,320)
  for(const p of paws){c.moveTo(p.x+6,p.y);c.arc(p.x,p.y,6,0,tau)}
  c.clip('evenodd')
}
function star(c:C,x:number,y:number,r:number,color=ivory){
  path(c,[x,y-r,x+r*.24,y-r*.25,x+r*.8,y,x+r*.24,y+r*.25,x,y+r,x-r*.24,y+r*.25,x-r*.8,y,x-r*.24,y-r*.25],color,'')
}
function stamp(c:C,x:number,y:number,col:string){
  oval(c,x,y+2,4,3.2,col)
  for(let i=-1;i<=1;i++)oval(c,x+i*4,y-3+Math.abs(i),1.5,1.8,col)
}

// Zhongyuan is a sequence of still lifes, even with motion enabled.
function lotus(_t:number,s:Stage):Shot{
  const day=s==='day',fold=s!=='7d',x=day?131:180,y=day?239:216
  return { pose:hold(pt(x-24,y+3),pt(day?202:x+24,day?236:y+3),-.3,.63,
      {earFold:.19,headTilt:-.09,headOffsetY:6,petHead:day?.48:0,blinkProgress:day?1:.38,tailTyping:1,tailTip:pt(249,230)}),
    behind(c){
      if(day){
        oval(c,161,253,91,14,'#91b5be54')
        oval(c,131,250,46,7,'','#7c9aa5',1.5)
        line(c,'#91b5be',2,199,257,224,257)
        oval(c,x,y-13,34,34,'#fceab733')
      }
    },
    front(c){
      at(c,x,y,0,()=>{
        if(!fold){
          path(c,[-32,3,-4,-21,31,1,0,15],'#edf1e9','#5b7782')
          line(c,'#739395',1.6,-4,-21,0,15,31,1,-32,3);return
        }
        for(const i of [-1,1])path(c,[0,7,i*26,-13,i*22,4,i*6,12],'#b4d4cf','#49696d')
        if(s!=='3d'){
          box(c,-8,-13,16,18,3,'#fff4ce','#8a705d')
          if(day){
            oval(c,0,-22,10,13,'#ffcf6a58')
            path(c,[-4,-18,1,-30,5,-19,1,-15],'#ffcb6f','#b9793f',1.5)
          }
        }
        for(const i of [-1,1])path(c,[0,11,i*17,-8,i*28,-6,i*20,8],'#f4f7ed','#627c82')
        path(c,[0,-8,13,5,0,13,-13,5],'#fffcf0','#627c82')
      })
    }}
}

// Mid-autumn. The ridged pastry is drawn as two mirrored half-shells from the
// very first frame, not a whole pastry swapped for a couple of small sprites.
function moon(c:C){
  at(c,94,82,0,()=>{
    oval(c,0,0,47,47,'#ffe99442')
    oval(c,0,0,37,37,'#ffe194','#bc7737',2.3)
    oval(c,-3,-4,32,32,'#fff3bb')
    for(const [x,y,r] of [[-19,-10,6],[-10,-21,3],[14,10,8],[9,22,3]])oval(c,x,y,r,r,'#f9dd94')
    // Jade rabbit in silhouette and two cloud curls against the disc.
    oval(c,-6,11,10,8,'#e5ad56');oval(c,0,3,6,6,'#e5ad56')
    oval(c,1,-5,2.3,8,'#e5ad56','',0,.27);oval(c,-5,-4,2,7,'#e5ad56','',0,-.45)
    oval(c,-15,7,3,3,'#fff7d3')
    for(const [x,y] of [[-27,22],[23,-19]]){
      line(c,ivory,5,x-16,y,x+15,y);line(c,ivory,5,x-7,y-5,x+6,y-5)
      line(c,'#d19753',1.6,x-13,y+3,x+13,y+3)
    }
    star(c,41,7,6,gold);star(c,-38,-24,5,gold)
  })
}
function crust(c:C,x:number,y:number,side:number,cut:number,tilt:number){
  at(c,x,y,tilt*side,()=>{
    c.scale(side,1)
    for(const depth of [10,0]){
      c.beginPath();c.moveTo(0,depth-20)
      for(let i=0;i<8;i++){
        const a=-Math.PI/2+(i+.5)*Math.PI/8,b=a+Math.PI/16
        c.quadraticCurveTo(31*Math.cos(a),depth+24*Math.sin(a),26*Math.cos(b),depth+20*Math.sin(b))
      }
      // Fill already closes the half. Stroke only the rim until a real cut exists.
      if(cut>0)c.closePath()
      finish(c,depth?'#b95622':'#f5aa37','#72311e',1.8,[0,depth-20,28,40,'crust'])
      if(depth)for(let i=0;i<4;i++){
        const a=i*Math.PI/8
        line(c,'#f5962e',2,26*Math.cos(a),20*Math.sin(a),26*Math.cos(a),9+20*Math.sin(a))
      }
    }
    c.beginPath();c.ellipse(0,0,21,16,0,-Math.PI/2,Math.PI/2);finish(c,'','#af531f',2)
    for(const angle of [-1.1,-.36,.36,1.1]){
      oval(c,11*Math.cos(angle),9*Math.sin(angle),7,3.1,'#ffde73','#ae5321',1.4,angle)
    }
    if(cut>0){
      // The far cut is visible as the hands roll the halves outward.
      const w=12*cut
      path(c,[0,-20,-w,-13,-w,24,0,30],'#ffe3a0','#733822',1.6)
      oval(c,-w/2,5,w*.44,16,'#873c2d')
      oval(c,-w/2,5,w*.39,8.3,'#ffaf34')
      oval(c,-w*.58,2,w*.15,3,'#fff6a8')
    }
  })
}
function mould(t:number,s:Stage):Shot{
  const find=s==='7d'?ease(t,270,1270):1, hit=s==='3d'?pulse(t,450,880,1080,1550):0
  const sniff=s==='1d'?pulse(t,310,930,1220,1910):0
  const x=145+32*find, y=245-33*find+5*hit-31*sniff
  const l=pt(x-31,y+8),r=pt(x+18-14*hit,y-31+15*hit)
  return {pose:hold(l,r,-.53+.5*find,.8-.5*sniff,{headTilt:-.23*(1-find)+.07*hit,
      headOffsetY:9*sniff-4*hit,blinkProgress:s==='1d'?pulse(t,1110,1240,1430,1610):0}),
    front(c){
      if(s==='7d')box(c,85,249,94,19,5,'#ad6742')
      c.save();pinch(c,l,r)
      at(c,x,y,0,()=>{
        box(c,-40,2,41,13,6,'#984c29')
        box(c,-25,-25,50,53,10,'#be6831')
        box(c,-25,-26,50,48,10,'#f4b962')
        oval(c,0,-2,20,20,'#9e502b','#743f29')
        for(let i=0;i<8;i++)at(c,0,-2,i*tau/8,()=>oval(c,0,-10,3,7,'#f6ce80'))
        oval(c,0,-2,5,5,'#feeca4')
      })
      c.restore()
      if(s==='3d'&&t>870){
        const k=ease(t,870,2220)
        c.globalAlpha=1-k
        for(let i=0;i<10;i++)oval(c,x+Math.sin(i*7)*(8+30*k),y-14-(24+i*3)*k,2,2,ivory,'#b48861',.7)
      }
      if(s==='1d'&&t>790){
        const k=ease(t,790,1120)
        for(const z of [-3,0,3])oval(c,183+z,155-13*k+sniff*9+z%2,2.1,1.6,'#fff3cf')
      }
    }}
}
// A little fluted pastry wheel. Its hub, cutting trace and paw all use one
// contact point. Travel of one circumference = one turn of the brass spokes.
function pastryWheel(c:C,hub:Point,travel:number){
  at(c,hub.x,hub.y,0,()=>{
    line(c,ink,9,1,0,16,-4,36,-4)
    line(c,'#c08346',5,1,0,16,-4)
    line(c,'#54bda6',6,16,-4,36,-4)
    line(c,'#b6f4d6',1.5,17,-6,25,-6)
    at(c,0,0,travel/9,()=>{
      oval(c,0,0,10,10,'#e7eeed',ink,2)
      oval(c,0,0,7,7,'#e3a94a','#93532a',1)
      for(let i=0;i<4;i++){
        const a=i*tau/4
        line(c,'#ffe997',2,0,0,6*Math.cos(a),6*Math.sin(a))
      }
      oval(c,0,0,2.2,2.2,ink)
    })
  })
}
function harvest(t:number,s:Stage):Shot{
  if(s!=='day')return mould(t,s)
  const look=pulse(t,0,480,810,1380),lift=ease(t,1010,1810)
  const focus=pulse(t,2050,2350,3160,3430),brace=pulse(t,1590,1920,3420,3510)
  const pick=pulse(t,2160,2530,3100,3340),stroke=ease(t,2580,3100)
  const split=ease(t,3510,3980),down=ease(t,4040,4980)
  const give=ease(t,4610,5670),free=ease(t,5100,5790),proud=ease(t,5530,5850)
  const y=225-41*lift, lx=182-24*split-15*down,rx=182+24*split-8*give
  const ly=y+46*down,ry=y+15*give
  const hub=mix(pt(218,254),pt(182,y-20+50*stroke),pick)
  const left=pt(lx-28+5*free+4*brace,ly+7-29*free+4*brace)
  const right=mix(pt(rx+28,ry+7),pt(hub.x+31,hub.y-4),pulse(t,1850,2160,3340,3500))
  const glance=.69*pulse(t,1640,1880,2080,2350)-.56*pulse(t,3920,4220,4700,5100)
  return {pose:hold(left,right,-.93*look+glance,.66-1.55*look+focus*(.11+.2*stroke)-.64*give,
    {headTilt:-.17*look-.09*focus+.13*give,headOffsetY:4*down-5*look+focus*(2+4*stroke)-7*proud,
     pupilScale:1-.22*focus,earTwitch:.6*pulse(t,3940,4020,4090,4290),
     petHead:.55*proud,tailFlickY:-16*pulse(t,5570,5870,6070,6390)}),
    behind:moon,front(c){
      oval(c,132,265,57,6,'#5b435028')
      oval(c,133,256,52,12,'#477481',ink)
      oval(c,133,253,52,11,'#eff8ee',ink)
      oval(c,133,253,42,7,'','#619c9c',2)
      c.save();pinch(c,...(free>.42?[right]:[left,right]))
      crust(c,lx,ly,-1,split,-.09*down)
      crust(c,rx,ry,1,split,-.15*give)
      if(stroke>0&&split===0){
        line(c,'#843919',3,182,y-20,182,y-20+50*stroke)
        line(c,'#fff3ac',1.3,184,y-20,184,y-20+50*stroke)
      }
      pastryWheel(c,hub,50*stroke)
      c.restore()
    }}
}

// A miniature accordion map, an instant camera and a pre-drawn closed-eye photo.
// It never samples the screen, desktop, camera, or the active skin.
function map(c:C,x:number,y:number,open:number,hike=false){
  at(c,x,y,0,()=>{
    const w=15+28*open
    path(c,[-w,-16,-w/3,-23,w/3,-15,w,-23,w,16,w/3,23,-w/3,16,-w,23],ivory)
    path(c,[-w/3,-22,w/3,-15,w/3,22,-w/3,16],'#f0d4a4','')
    path(c,[-w+4,8,-w*.47,-11,1,7,w*.52,-8,w-5,7],'#86c6a1','#43827a',1.4)
    if(!hike)line(c,'#52a5bd',3,-w+8,13,-w/2,8,-3,12,w-8,5)
    for(let i=0;i<6;i++)oval(c,w*(-.76+.24*i),11-i*4,1.7,1.7,rose)
    oval(c,w*.68,-12,4,4,rose,ink,1.3)
  })
}
function camera(c:C,x:number,y:number){
  at(c,x,y,0,()=>{
    box(c,-21,-23,16,9,3,'#eb6549')
    box(c,-32,-18,64,43,8,ivory)
    box(c,-32,-2,64,22,5,'#57bcb1')
    box(c,9,-14,15,8,2,'#305668',ink,1.5)
    oval(c,0,3,16,16,'#393a51',ink);oval(c,0,3,11,11,'#44809a',ivory,2,0,'ceramic')
    oval(c,1,4,7,7,'#1e2d40');oval(c,-3,-1,3.5,3.5,'#c8f4ff')
    oval(c,-23,-10,3,3,'#f36a3e')
    line(c,ink,3,-17,21,17,21)
  })
}
function photo(c:C,x:number,y:number,angle:number){
  at(c,x,y,angle,()=>{
    box(c,-23,-26,46,53,2,'#fffaf0')
    box(c,-18,-21,36,35,1,'#8bd3db',ink,1.5)
    oval(c,10,-14,4,4,gold)
    path(c,[-14,-4,-12,-16,-3,-9,4,-9,11,-16,14,-3],'#191c24','')
    oval(c,0,0,14,12,'#191c24')
    for(const i of [-6,6])curve(c,ivory,1.6,i-3,0,i,3,i+3,0)
    stamp(c,0,20,rose)
  })
}
function trip(t:number,s:Stage):Shot{
  if(s==='7d'){
    const page=ease(t,310,1510),r=pt(224-82*page,218-24*Math.sin(page*Math.PI))
    return {pose:hold(pt(139,229),r,.72-1.5*page,.76,{headTilt:.19-.33*page}),front(c){
      pinch(c,r);box(c,134,193,97,60,6,teal);box(c,140,197,84,51,2,ivory)
      line(c,ink,2,182,198,182,247);box(c,187,203,31,34,1,'#a7dce0')
      path(c,[182,198,r.x,r.y-19,r.x,r.y+21,182,246],'#fbd6ac')
    }}
  }
  if(s!=='day'){
    const wipe=s==='3d'?Math.sin(t*.008)*pulse(t,100,460,2110,2490):0
    const test=s==='1d'?pulse(t,250,1100,1580,2270):0
    const x=184+12*test,y=213-53*test
    const l=pt(x-31,y+7),r=pt(x+(s==='3d'?6+15*wipe:31),y+5+7*wipe)
    return {pose:hold(l,r,.46*wipe+.61*test,.79-.92*test,{headTilt:-test*.16+.05*wipe}),front(c){
      pinch(c,l,r);curve(c,'#b46246',4,150,169,177,277,217,169);camera(c,x,y)
      if(s==='3d')path(c,[r.x-15,r.y-9,r.x+7,r.y-12,r.x+14,r.y+10,r.x-6,r.y+15],'#fff3c9')
      if(test>.65)for(const i of [-1,1])line(c,teal,3,112+130*(i+1)/2,116,112+130*(i+1)/2,103,112+130*(i+1)/2-10*i,103)
    }}
  }
  const open=pulse(t,110,700,1200,1820),grip=ease(t,1440,1960),lift=ease(t,1960,2700)
  const blink=pulse(t,3780,3880,3970,4160),print=ease(t,4060,4720),take=ease(t,4720,5400)
  const scratch=pulse(t,5180,5660,6120,6490)
  const x=241-55*lift+24*take,y=243-45*lift+36*take
  const px=186-47*take,py=192+53*print-52*take
  const l=mix(pt(184-15-28*open,224),pt(px-21,py+9),ease(t,4110,4720))
  const r=mix(mix(pt(199+28*open,222),pt(x+28,y+4),grip),pt(226,100+6*Math.sin(t*.028)),scratch)
  return {pose:hold(l,r,-.65+1.4*ease(t,320,1240)-.75*lift-.81*print,.8-.86*lift+.78*print,
    {headTilt:-.21*take,blinkProgress:blink,petHead:.48*blink,tailFlickY:-18*pulse(t,2580,3210,3780,4130),earTwitch:.26*scratch}),
    front(c){
      if(scratch>.4){
        c.save();c.globalAlpha=ease(scratch,.4,1)
        curve(c,'#c9d6cd',1.6,r.x-8,r.y+38,r.x-5,r.y+18,r.x-7,r.y)
        curve(c,'#c9d6cd',1.6,r.x-7,r.y,r.x,r.y-12,r.x+5,r.y-4)
        c.restore()
      }
      pinch(c,l,r)
      if(t<2070){
        c.save();c.globalAlpha=1-ease(t,1560,2070)
        map(c,184,222+37*ease(t,1430,2070),open);c.restore()
      }
      if(print){
        c.save()
        if(!take){c.beginPath();c.rect(150,218,72,62);c.clip()}
        photo(c,px,py,-.23*take);c.restore()
      }
      camera(c,x,y)
      if(t>=2790&&t<3810)for(let i=0;i<3;i++)oval(c,171+i*13,169,4,4,t>2760+i*310?gold:ivory,ink,1.5)
    }}
}

function satchel(c:C,x:number,y:number,tight:number){
  at(c,x,y,0,()=>{
    curve(c,ink,5,-12,-18,0,-40+10*tight,12,-18)
    box(c,-24,-20,48,50,11,'#28756c')
    box(c,-24,-22,48,23,8,'#71bca0')
    box(c,-13,8,26,15,3,'#e7a052')
    path(c,[-12,-5,-2,-17,3,-11,8,-14,14,-5],ivory,ink,1.5)
    box(c,-3,-2,6,11,2,gold,ink,1.2)
  })
}
function mountain(t:number,s:Stage):Shot{
  if(s!=='day'){
    if(s==='1d'){
      const tug=ease(t,580,1380),r=pt(206,185+16*tug)
      return {pose:hold(pt(150,225),r,.39,.65,{headTilt:.19*tug,headOffsetY:6*tug}),front(c){
        pinch(c,r);satchel(c,176,218,tug);line(c,'#e3ae64',5,190,199,206,r.y,205,222+12*tug)
      }}
    }
    const open=s==='7d'?ease(t,230,1700):1,trace=s==='3d'?ease(t,390,2160):0
    const r=s==='7d'?pt(199+28*open,223):pt(151+62*trace,230-22*trace)
    return {pose:hold(pt(169-28*open,227),r,-.65+.57*open+.73*trace,.87-.63*trace,{headTilt:.23*trace}),front(c){
      pinch(c,r);map(c,184,219,open,true)
    }}
  }
  const a=ease(t,840,1780),b=ease(t,1900,2890),stride=Math.sin(Math.PI*a)-Math.sin(Math.PI*b)
  const pant=Math.sin(t*.012)*pulse(t,2770,3190,3870,4320),see=ease(t,4110,4830)
  const bird=ease(t,3920,6160),l=pt(147-12*stride,215-24*Math.max(0,stride)+17*a)
  const r=mix(pt(216-9*stride,227+23*Math.min(0,stride)),pt(223,99),see)
  return {pose:hold(l,r,.62*stride+see*(1-1.75*bird),.63-1.48*see,
    {headOffsetY:-8*Math.abs(stride)+4*pant-5*see,bodyShiftX:-7*stride,bodyTilt:.09*stride,headTilt:-.09*see,yawnAmount:Math.max(0,pant)*.35}),
    behind(c){
      path(c,[58,200,106,112,137,157,159,144,226,226],'#acc4bd','#60867e')
      path(c,[89,145,106,112,124,139,111,134,104,144,99,136],ivory,'')
      if(t>3720){
        c.globalAlpha=ease(t,3720,4200)
        for(let i=-2;i<=2;i++){
          const x=256-148*bird+22*i,y=34+11*Math.abs(i),flap=5*Math.sin(t*.008+i)
          curve(c,ink,2.7,x-10,y-flap,x-4,y-6,x,y+2);curve(c,ink,2.7,x,y+2,x+5,y-6,x+10,y-flap)
        }
      }
    },front(c){
      if(t<1550){c.globalAlpha=1-ease(t,690,1550);satchel(c,124-18*a,213,a);c.globalAlpha=1}
      // Keep a strip of real forearm visible above the tread, not two
      // isolated black circles in the stone face.
      c.save();c.beginPath();c.rect(0,0,360,320)
      for(const p of [l,r])c.roundRect(p.x-5,p.y-14,10,20,5)
      c.clip('evenodd')
      for(let j=0;j<=3;j++){
        const n=j-a-b,x=97+n*40,y=236-n*21
        if(y>284)continue
        box(c,x,y,86,21,5,'#838a86','#484c4b')
        box(c,x,y,86,8,4,'#dfdac6','#535555',1.5)
        line(c,'#646966',2,x+16,y+13,x+28,y+13)
      }
      c.restore()
      for(let i=0;i<10;i++)at(c,101,240,i*tau/10,()=>oval(c,0,-7,2.5,6,'#ffc74f','#ab6025',1))
      oval(c,101,240,4,4,'#a76035')
      if(see>.35){
        // Trace the actual forearm edge against the dark face at the salute.
        c.globalAlpha=ease(see,.35,1)
        c.beginPath();c.moveTo(r.x-7,r.y+23)
        c.quadraticCurveTo(r.x-10,r.y-2,r.x-5,r.y-5)
        c.quadraticCurveTo(r.x,r.y-9,r.x+4,r.y-5)
        finish(c,'','#d0ddd5',1.55)
      }
    }}
}

// Soup is a rear ellipse, contents, then a separate opaque near lip. A ladle
// enters the soup before the lip; a falling rice ball passes behind it.
function bowl(c:C,x:number,y:number,pot:boolean){
  at(c,x,y,0,()=>{
    box(c,-23,24,46,9,4,pot?'#6b3535':teal)
    c.beginPath();c.moveTo(-46,0);c.quadraticCurveTo(-39,34,0,30);c.quadraticCurveTo(39,34,46,0)
    c.bezierCurveTo(30,14,-30,14,-46,0);finish(c,pot?'#a94a38':'#d4efed',ink,2.4,[-46,0,92,31,'ceramic'])
    curve(c,'#fff8dca8',1.7,-42,5,0,20,42,5)
    curve(c,pot?'#f7ae60':teal,3,-39,10,0,26,39,10)
    for(let i=-2;i<=2;i++)oval(c,i*10,22-i*i,1.9,1.9,pot?ivory:teal)
    if(pot)for(const i of [-1,1])oval(c,i*47,3,8,5,'#de8348',ink)
  })
}
function steam(c:C,x:number,y:number,blow:number){
  for(const i of [-1,0,1]){
    const d=i*15+blow*12
    c.beginPath();c.moveTo(x+d,y);c.bezierCurveTo(x+d-14,y-14,x+d+12+blow*20,y-14,x+d+blow*25,y-31+7*i)
    finish(c,'','#a7bfcd88',5);finish(c,'','#fff8eae0',2.5)
  }
}
function bean(c:C,x:number,y:number,i:number){
  const n=i%3
  oval(c,x,y,5,3.4,['#8f2c37','#f5c660','#699453'][n],'#693432',1.25,i*.68)
  oval(c,x-1,y-1,1.6,.8,'#fff3b6')
}
function porridge(t:number,s:Stage):Shot{
  if(s!=='day'){
    const gather=s==='1d'?ease(t,380,1720):0
    const sort=s==='3d'?ease(t,380,2160):s==='1d'?1:0
    const sweep=s==='7d'?ease(t,290,1460):0
    const l=pt(125+38*gather+14*sort+16*sweep,233-10*gather)
    const r=pt(243-48*gather-19*sort-34*sweep,235-7*sweep)
    return {pose:hold(l,r,-.75+.85*sweep+1.13*sort-.6*gather,.84,
      {headTilt:.11*sort-.14*gather,headOffsetY:6*sweep}),front(c){
      pinch(c,l,r)
      box(c,112,226,144,34,10,'#e4ae72')
      if(s==='1d')oval(c,184,229,46,11,ivory,ink)
      for(let i=0;i<15;i++){
        const a=i%3-1
        const x=184+(1-sort)*((i%5-2)*21-10*sweep)+sort*(a*(33-12*gather)+Math.floor(i/3)*6-12)
        bean(c,x,244-15*gather-7*Math.sin(i*2)+3*a*sort,i)
      }
      if(s==='1d')bowl(c,184,229,false)
    }}
  }
  const turn=tau*2*ease(t,280,2750),lift=ease(t,2760,3710),drip=span(t,3650,4120)
  const blow=ease(t,4080,4960),x=175,y=232
  const sx=x+22*Math.cos(turn)-4*lift,sy=y+7*Math.sin(turn)-49*lift
  const grip=pt(sx+28,sy-32+23*lift),l=pt(124,234)
  return {pose:hold(l,grip,.5*Math.cos(turn)+.12*lift,.77+.14*Math.sin(turn)-.36*lift,
    {headTilt:.13*Math.sin(turn)-.14*blow,headOffsetY:6*blow,yawnAmount:.22*pulse(t,4110,4390,4920,5200)}),
    front(c){
      pinch(c,l,grip)
      oval(c,x,y,46,12,'#eb9b6a',ink)
      oval(c,x,y,41,9,'#cf7051','#ffdf98')
      for(let i=0;i<9;i++){
        const a=turn*.78+i*tau/9
        bean(c,x+32*Math.cos(a),y+7*Math.sin(a),i)
      }
      line(c,ink,9,sx,sy,grip.x+6,grip.y-3)
      line(c,'#dc9d52',5,sx,sy,grip.x+6,grip.y-3)
      oval(c,sx,sy,15,7,'#96502a',ink)
      oval(c,sx,sy-3,14,5,'#f6b46b',ink,1.3)
      if(lift>.05){bean(c,sx-4,sy-5,0);bean(c,sx+4,sy-5,2)}
      if(drip>0&&drip<1)oval(c,sx-11,sy+6+42*drip*drip,2.5,5,'#e39857','#804234',1.4)
      bowl(c,x,y,true)
      steam(c,x-6,y-11,blow)
      if(lift>.7){c.globalAlpha=(1-blow)*ease(lift,.7,1);steam(c,sx,sy-4,blow)}
    }}
}
function dough(c:C,x:number,y:number,k:number){
  oval(c,x,y,18-5*k,10+3*k,'#fff0d5','#77524d')
  curve(c,'#e2b98a',2,x-8,y+5,x,y+11,x+9,y+4)
  oval(c,x-4,y-5,5,2,'#fffdf3')
}
function solstice(t:number,s:Stage):Shot{
  if(s!=='day'){
    const pick=s==='7d'?ease(t,300,1510):0
    const press=s==='3d'?pulse(t,270,970,1450,2270):0
    const roll=s==='1d'?ease(t,120,1510):0,catchIt=s==='1d'?ease(t,550,1340):0
    const x=178+44*roll,y=230-31*pick
    const l=pt(x-19-17*roll,y+6)
    const r=pt(196+44*catchIt-15*press,y-27+30*press+25*pick+25*catchIt)
    return {pose:hold(l,r,-.34+1.19*roll,.75,{headOffsetY:6*press-4*pick,headTilt:.24*roll}),
      front(c){
        pinch(c,l,r)
        box(c,109,233,146,23,8,'#d39153');box(c,110,231,144,15,6,'#f3c282')
        for(let j=0;j<6;j++)oval(c,126+8*j,238+Math.sin(j*3)*3,2,1,ivory)
        if(s==='3d')oval(c,x,y,17+13*ease(t,440,1010),11-6*ease(t,440,1010),ivory,'#84553a')
        else dough(c,x,y,s==='1d'?1:0)
      }}
  }
  // Two working strokes, a still inspection, then a much smaller final turn.
  // Roll only under the pads; don't keep rounding the dough during the pause.
  const rub=pulse(t,380,680,740,960)-.92*pulse(t,960,1150,1200,1360)
    +.81*pulse(t,1360,1510,1570,1720)-.72*pulse(t,1720,1850,1920,2090)
    +.45*pulse(t,2260,2400,2440,2610)-.34*pulse(t,2610,2750,2790,2930)
  const round=.46*ease(t,465,1350)+.38*ease(t,1360,2070)+.16*ease(t,2260,2890)
  const inspect=pulse(t,1960,2110,2240,2410),lookDown=ease(t,2780,3120)
  const release=ease(t,3050,3370),fall=span(t,3280,3810),ripple=span(t,3810,4710)
  const reach=ease(t,3950,4920),lift=ease(t,4950,5860)
  const rim=239-32*lift
  const half=18-5*round+5-3.7*rub*rub+17*release+11*reach
  const l=pt(184-half,190+11*rub+48*reach-32*lift)
  const r=pt(184+half,190-11*rub+48*reach-32*lift)
  return {pose:hold(l,r,.12*rub,.43+.45*lookDown-.22*lift,{headTilt:.04*rub+.14*inspect-.13*lift,
      headOffsetY:6*fall-6*lift-3*inspect,blinkProgress:.73*lift,petHead:.48*lift}),
    front(c){
      pinch(c,l,r);oval(c,184,rim,46,12,'#92cdd6',ink);oval(c,184,rim,42,9,'#f6ceaa',ivory)
      for(const i of [-1,1])oval(c,184+25*i,rim-1,9,8,i<0?'#fff7de':'#ffb9aa','#ac7770',1.6)
      if(ripple>0&&ripple<1){
        c.save();c.globalAlpha=1-ripple
        oval(c,184,rim,13+23*ripple,3+5*ripple,'',ivory,2)
        for(const i of [-1,1])oval(c,184+i*(17+14*ripple),rim-5-15*Math.sin(Math.PI*ripple),2.5,4,ivory)
        c.restore()
      }
      steam(c,184,rim-10,.15)
      dough(c,184,190+49*fall*fall-32*lift+3*Math.sin(ripple*tau),round)
      // A dusting at the actual contact pads keeps black paws readable against
      // black fur. It fades on release rather than following the falling ball.
      if(release<1){
        c.save();c.globalAlpha=1-release
        for(const paw of [l,r]){
          c.beginPath();c.arc(paw.x,paw.y,6.5,.18,Math.PI-.18)
          finish(c,'','#dab891c9',2)
        }
        c.restore()
      }
      bowl(c,184,rim,false)
    }}
}

// A friendship note: the flap folds along its actual hinge, then the paw
// presses the wax. The seal is revealed only as that paw leaves the paper.
function note(t:number,s:Stage):Shot{
  if(s==='7d'){
    const k=ease(t,200,1530),r=pt(213,222-28*k)
    return {pose:hold(pt(146,234),r,.49,-.08+.95*(1-k),{headTilt:.12*k}),front(c){
      pinch(c,r);box(c,136,218,90,39,5,'#d78985')
      at(c,184,223-28*k,.17*k,()=>{box(c,-33,-17,66,34,2,ivory);line(c,rose,2,-24,-10,-24,10)})
    }}
  }
  if(s==='3d'){
    const k=ease(t,260,1940),l=pt(146,231),r=pt(151+63*k,207)
    return {pose:hold(l,r,-.66+1.32*k,.79,{headTilt:.14*k}),front(c){
      pinch(c,l,r);box(c,142,186,84,60,2,ivory)
      line(c,'#d1857c',2,143,207,144+75*k,207);path(c,[213,186,226,199,213,199],'#f4cbaa')
    }}
  }
  if(s==='1d'){
    const test=pulse(t,360,1010,1310,2030),r=pt(221-30*test,214-16*test)
    return {pose:hold(pt(147,231),r,.74-.5*test,.74,{headTilt:.18*test}),front(c){
      pinch(c,r);box(c,135,202,92,45,3,'#fee3c5')
      for(let x=147;x<218;x+=16)oval(c,x,224,5,5,x===211?rose:gold,ink,1)
      oval(c,r.x-5,r.y+7,8,8,rose,ink,1.5)
    }}
  }
  const smooth=ease(t,220,930),close=ease(t,1130,2330),press=pulse(t,2360,2780,3150,3590)
  const nose=pulse(t,3450,3970,4550,5210),push=ease(t,4000,4780),peek=ease(t,4800,5670)
  const x=184,y=184+34*push
  const l=pt(158-15*smooth,y+12),r=mix(pt(202+22*smooth-40*close,y-22+43*close),pt(227,y),ease(t,3190,3760))
  r.y-=11*press
  return {pose:hold(l,r,.48*(1-close)-.52*peek,.77-.67*peek,
    {headTilt:-.25*peek,bodyShiftX:-6*peek,headOffsetY:34*nose+24*push*nose,lieIntensity:.19*nose}),
    front(c){
      pinch(c,l,r);at(c,x,y,0,()=>{
        box(c,-43,-6,86,49,4,'#ffd4ae')
        path(c,[-42,40,0,5,42,40],'#fff3d2','#b56955',1.5)
        path(c,[-42,-6,0,-30+49*close,42,-6],'#ffe8ce')
        if(t>2770){
          oval(c,0,12,10,10,rose,'#953042')
          if(t>3140)stamp(c,0,12,ivory)
        }
      })
    }}
}

function pumpkin(c:C,x:number,y:number,eyes:number,lit?:number){
  at(c,x,y,0,()=>{
    if(lit)oval(c,0,0,43+8*lit,40+8*lit,'rgba(255,172,57,'+.22*lit+')')
    path(c,[-6,-19,-10,-31,-3,-34,5,-19],'#74944c')
    curve(c,'#56804a',3,-2,-23,11,-36,16,-26)
    for(const i of [-1,1])oval(c,16*i,2,20,24,'#e87523',ink)
    oval(c,0,2,20,25,'#ff9636','#9e4320')
    curve(c,'#ffdc7f8f',2.2,-20,-18,-29,-15,-30,-7)
    curve(c,'#82340760',2.4,29,5,29,14,21,21)
    line(c,'#ffbe53',2,-13,-16,-8,-18)
    function opening(points:number[],warm:string){
      path(c,points,'#532e35',ink,1.6)
      if(lit){
        c.save();c.globalAlpha=lit;path(c,points,warm,ink,1.6);c.restore()
      }
    }
    for(let i=0;i<2;i++){
      const k=span(eyes,i,i+1),a=-13+26*i
      if(k>0)opening([a-7,3,a-7+7*k,3-12*k,a-7+14*k,3],'#fff288')
    }
    // Previews have only the pencilled eyes. On the day the carving exists
    // before ignition; only the interior changes brightness.
    if(lit!==undefined)opening([-18,9,-9,12,-6,9,0,13,6,9,10,12,17,9,9,18,-9,18],'#ffe982')
  })
}
function haunt(t:number,s:Stage):Shot{
  if(s!=='day'){
    const up=s==='7d'?ease(t,340,1480):1
    const draw=s==='3d'?2*ease(t,270,2140):s==='1d'?2:0
    const check=s==='1d'?Math.sin(t*.004)*pulse(t,60,430,1780,2250):0
    const y=241-28*up,l=pt(148,y+6)
    const tip=pt(164+14*Math.min(draw,1)+12*ease(draw,.96,1.04)+14*Math.max(0,draw-1),y+3)
    const r=s==='3d'?pt(tip.x+14,tip.y-25):pt(220,y+4)
    return {pose:hold(l,r,.57*check-.4+.33*draw,.79,{headTilt:.28*check-.11*(1-up)}),front(c){
      pinch(c,l,r);pumpkin(c,184,y,draw)
      if(s==='3d'){
        line(c,ink,7,tip.x,tip.y,r.x+7,r.y-12);line(c,'#bda5ed',4,tip.x+3,tip.y-5,r.x+7,r.y-12)
      }
    }}
  }
  // A touch lights the lamp. The shadow crosses the cat's peripheral vision,
  // then ears, pupils and shoulders respond on successive beats.
  const touch=pulse(t,80,410,860,1350),lit=ease(t,420,830)*(1-.25*pulse(t,3580,3820,3970,4390))
  const shadow=ease(t,655,1050),ears=pulse(t,1080,1210,1310,1530)
  const eyes=pulse(t,1230,1450,1880,2490),flinch=pulse(t,1380,1610,1900,2430)
  const peek=pulse(t,2100,2600,2880,3430),catchIt=ease(t,2820,3510)
  const check=pulse(t,3680,4040,4170,4640),lick=pulse(t,4330,4690,5200,5750)
  const d=Math.sin(t*.006)*(1-catchIt),tip=pt(258+12*d-14*catchIt,184+23*d+31*catchIt)
  const l=mix(pt(149-35*touch,234-39*touch),pt(185,152+3*Math.sin(t*.027)),lick)
  const r=mix(pt(207-10*flinch,229-25*flinch),pt(tip.x-3,tip.y-3),catchIt)
  const gaze=-.75+1.64*ease(t,1190,1450)-1.51*check-.94*lick
  return {pose:hold(l,r,gaze,.67-.68*eyes-.44*peek-.33*lick,
      {tailTyping:1,tailTip:tip,tailPhase:0,bodyShiftX:-13*flinch+8*peek,
       headYaw:-.46+1.05*ease(t,1340,1630)+.18*peek-.94*check-.55*lick,
       headTilt:-.19*flinch+.26*peek-.16*check-.11*lick,earFold:.22*(1-shadow)+.79*flinch+.3*lick,
       earTwitch:1.8*ears,headOffsetY:14*flinch-6*peek+6*lick,pupilScale:1+.56*eyes,
       blinkProgress:.88*pulse(t,1850,1970,2000,2140),yawnAmount:.32*lick}),
    behind(c){
      c.globalAlpha=shadow;oval(c,269,128,50,57,'#ffd87370')
      // Same control-point layout as Kuro's fully reached tail, projected upward.
      c.beginPath();c.moveTo(221,166)
      c.bezierCurveTo(265,158,tip.x+35,tip.y-99,tip.x+11,tip.y-69)
      finish(c,'','#53334599',17)
    },front(c){pinch(c,l);pumpkin(c,111,226,2,lit)}}
}

// Christmas Eve has its own quiet still life, distinct from tomorrow's gift.
// A little bell is threaded on a pine sprig, then swings only after the nudge.
function sprig(c:C,x:number,y:number){
  at(c,x,y,-.25,()=>{
    line(c,'#75453a',4,-30,2,31,2)
    for(let i=0;i<7;i++){
      const k=i*7-21
      line(c,'#24756a',4,k,2,k-13,-9)
      line(c,'#459477',4,k,2,k-15,11)
    }
    for(const i of [-1,0,1])oval(c,12+7*i,3-6*Math.abs(i),4,4,rose,ink,1.3)
  })
}
function bell(c:C,x:number,y:number,tilt:number,clapper:number){
  at(c,x,y,tilt,()=>{
    oval(c,0,-2,5,5,'',ink,3);oval(c,clapper,30,5,6,'#e27831',ink)
    c.beginPath();c.moveTo(-19,26);c.bezierCurveTo(-9,23,-18,0,0,0)
    c.bezierCurveTo(18,0,9,23,19,26);c.closePath();finish(c,gold,ink,2,[-19,0,38,26,'gold'])
    box(c,-20,24,40,7,3,'#e5992d')
    line(c,ivory,3,-6,7,-8,15)
    star(c,4,15,6,ivory)
  })
}
function eve(t:number,s:Stage):Shot{
  if(s==='7d'){
    const pull=ease(t,390,1610)
    return {pose:hold(pt(152,227),pt(205+20*pull,211-16*pull),-.45+.97*pull,.73,{headTilt:.15*pull}),front(c){
      sprig(c,171,226);sprig(c,198+10*pull,216-17*pull)
    }}
  }
  if(s==='3d'){
    const tie=ease(t,300,2170),l=pt(149,226),r=pt(225-35*tie,188+21*tie)
    return {pose:hold(l,r,.63-.69*tie,.69,{headTilt:-.17*tie}),front(c){
      pinch(c,l,r);sprig(c,179,218);curve(c,rose,5,159,215,168,251-51*tie,r.x,r.y)
    }}
  }
  if(s==='1d'){
    const thread=ease(t,430,1820)
    const r=pt(226-34*thread,219-25*thread)
    return {pose:hold(pt(143,205),r,.71-.49*thread,.8,{headOffsetY:4*thread}),front(c){
      pinch(c,r);sprig(c,173,194);line(c,rose,4,173,196,183,203);bell(c,r.x-9,r.y+9,-.18*(1-thread),0)
    }}
  }
  const lift=ease(t,300,1580),tap=pulse(t,1880,2290,2380,2870),rest=ease(t,3970,5050)
  const dt=Math.max(0,t-2180),swing=.67*Math.sin(dt*.009)*Math.exp(-dt/820)
  const x=177,y=206-31*lift+36*rest,l=pt(x-32,y+5),r=pt(222-23*tap,y+23)
  return {pose:hold(l,r,.19-.42*swing,.64,{blinkProgress:.91*rest,petHead:.48*rest,headTilt:.12*lift-.24*rest}),
    front(c){
      pinch(c,l,r);sprig(c,x,y);line(c,rose,4,x,y,x,y+9)
      bell(c,x,y+11,swing,Math.sin(Math.max(0,dt-80)*.009)*7*Math.exp(-dt/1120))
    }}
}

function sock(t:number,s:Stage):Shot{
  const pull=s==='7d'?ease(t,320,1600):1
  const shake=s==='3d'?Math.sin(t*.014)*pulse(t,200,620,1660,2140):0
  const cuff=s==='3d'?ease(t,540,1840):s==='1d'?1:0
  const peek=s==='1d'?pulse(t,210,960,1540,2240):0
  const x=186+6*shake,y=224-36*pull+7*shake-10*peek
  const l=pt(x-18,y),r=pt(x+18,y-5*cuff)
  return {pose:hold(l,r,.19*shake,.54+.34*peek,{headOffsetY:14*peek,headTilt:-.21*peek+.08*shake}),
    front(c){
      pinch(c,l,r)
      at(c,x,y,.08*shake,()=>{
        const h=13+28*pull
        c.beginPath();c.moveTo(-14,0);c.lineTo(-14,h-8);c.bezierCurveTo(-46,h-3,-38,h+29,-15,h+19)
        c.lineTo(7,h+9);c.quadraticCurveTo(17,h+6,14,h-6);c.lineTo(14,0)
        c.closePath();finish(c,rose,ink,2.4,[-34,0,48,h+19,'velvet'])
        curve(c,ivory,3,-23,h,-13,h+3,-14,h+16)
        star(c,0,26,8,ivory)
        box(c,-20,-4-7*cuff,40,12+7*cuff,6,ivory,ink,2,'cotton')
        oval(c,0,-3-7*cuff,18,2+4*peek,'#602f3f',ink)
      })
    }}
}
function gift(t:number,s:Stage):Shot{
  if(s!=='day')return sock(t,s)
  const untie=ease(t,230,1160),pop=ease(t,1320,2640),duck=ease(t,2650,4430)
  const emerge=ease(t,4470,5370),tail=ease(t,3400,4800)
  const rim=218-28*duck
  const lidX=184-111*pop,lidY=212-17*Math.sin(pop*Math.PI),angle=1.18*pop
  const l=mix(pt(162-34*untie-11*pop,211-10*untie+17*pop),pt(142,rim+2),duck)
  const r=mix(pt(lidX+48*Math.cos(angle),lidY+48*Math.sin(angle)),pt(225,rim+2),ease(t,1790,2460))
  return {pose:hold(l,r,-.72*untie+.72*duck,.74-.92*emerge,
      {bodySquash:1,headOffsetY:61*duck-12*emerge,headTilt:-.12*pop+.2*emerge,
       blinkProgress:pulse(t,3740,4210,4570,4850),tailTyping:1,tailTip:pt(268-5*tail,218-52*tail+4*Math.sin(t*.007)),
       earTwitch:.24*emerge}),
    behind(c){
      box(c,117,rim-13,134,64,6,'#743445')
    },
    front(c){
      // The lid arcs clear of the left ear. The mouth of the box stays in
      // front of the chest; after the dive only the ears and eyes peek over it.
      c.save();pinch(c,l,r)
      box(c,118,rim,132,275-rim,7,'#ce3846')
      box(c,119,rim+4,130,9,3,'#a52640','')
      box(c,171,rim+1,24,273-rim,0,'#ffca5a','#a34c25',1.5,'silk')
      line(c,'#641b3654',2.7,197,rim+6,197,271)
      line(c,'#ffebaeaa',1.6,174,rim+6,174,270)
      for(const x of [145,221])for(const y of [239,260])star(c,x,y,6,ivory)
      line(c,'#ffad87',3,124,rim+3,244,rim+3)
      at(c,lidX,lidY,angle,()=>{
        box(c,-72,-11,144,22,5,'#e54750')
        box(c,-13,-11,24,22,1,'#fbb941',ink,2,'silk')
        for(const i of [-1,1]){
          oval(c,i*13,-19+7*untie,17-12*untie,8-5*untie,'',gold,5,i*-.45)
          curve(c,gold,5,0,-12,i*29,-33+16*untie,i*(27+29*untie),-3+10*untie)
        }
        oval(c,0,-12,7,6,'#ffcf53','#a35322',1.5)
      })
      c.restore()
    }}
}

const catalog:Record<string,[number,Story]>={
  ghost:[6000,lotus],'mid-autumn':[6400,harvest],national:[6500,trip],'double-ninth':[6200,mountain],
  laba:[5600,porridge],'winter-solstice':[6500,solstice],valentine:[5800,note],halloween:[6000,haunt],
  'christmas-eve':[5600,eve],christmas:[6000,gift],
}
// Inspection and contact poses often occur before the return-to-rest beat.
const freeze:Record<string,Partial<Record<Stage,number>>>={
  national:{'1d':1290},christmas:{'1d':1210},halloween:{'1d':1090,day:3850},
  'mid-autumn':{'1d':1260},'double-ninth':{day:5010},'winter-solstice':{'3d':1130},
  valentine:{day:3090},laba:{day:5150},
}
const previewMs={'7d':2000,'3d':2600,'1d':2300}

export function festivalBFrame(id:string,elapsedMs:number,phase:Stage,reduced:boolean):Frame|undefined{
  const key=id.replace(/^holiday-/,'')
  if(!Object.hasOwn(catalog,key))return
  const [duration,story]=catalog[key], ms=phase==='day'?duration:previewMs[phase]
  const t=key==='ghost'?0:reduced?(freeze[key]?.[phase]??ms):Math.max(0,Math.min(ms,elapsedMs))
  const {pose,behind,front}=story(t,phase)
  return {ms,pose:{time:t/1000,tailPhase:t*.002,bodyShiftX:0,bodySquash:1,bodyTilt:0,headOffsetY:0,
    headTilt:0,blinkProgress:0,earFold:0,earTwitch:0,lieIntensity:0,pupilScale:1,tailTyping:0,
    tailFlickX:0,tailFlickY:0,tailCurl:0,petHead:0,petBody:0,yawnAmount:0,huntIntensity:0,sleepiness:0,...pose},
    paint(c,layer){
      const draw=layer==='behind'?behind:front
      if(!draw)return
      c.save();c.lineJoin='round';c.lineCap='round';draw(c);c.restore()
    }}
}

// Daily theatre only. Live keyboard/mouse payloads never feed these scripted beats.
type Rig=Record<string,number|boolean|{x:number;y:number}>
const stills={pet:.92,hunt:1.08,pounce:.72,type:.58,wink:.43,groom:.92,stretch:1.18,look:1.33,ears:.84,tail:.86,doze:1.85,slowBlink:.83,yawn:1.11,surprise:.29,curious:.62} as const
type Gesture=keyof typeof stills
const left={x:164,y:235},right={x:204,y:235}
function ease(x:number){const p=Math.min(1,Math.max(0,x));return p*p*(3-2*p)}
function paw(rest:typeof left,a:number,x:number,y:number){return {x:rest.x+x*a,y:rest.y+y*a}}
export function dailyStill(id:string|undefined){return id&&Object.hasOwn(stills,id)?stills[id as Gesture]:undefined}
const keyBeats=[.24,.41,.58,1.26,1.44,1.65]
export function typingBeat(t:number){
 for(let i=keyBeats.length-1;i>=0;i--)if(keyBeats[i]<=t)return i
 return -1
}
export function dailyGesture(id:string|undefined,t:number){
 if(!id||!Object.hasOwn(stills,id)||!Number.isFinite(t))return
 const b={yaw:0,pitch:0,tilt:0,shift:0,headY:0,hunt:0,sleep:0,lie:0,blink:0,pet:0,paw:0,both:0,ears:0,tail:0,mouth:0,stare:0}
 const rig:Rig={}
 const pulse=(a:number,c:number,d:number,e:number)=>ease((t-a)/(c-a))*(1-ease((t-d)/(e-d)))
 const paws=(l:number,lx:number,ly:number,r:number,rx:number,ry:number)=>{
  rig.leftPawActive=l>.035;rig.rightPawActive=r>.035
  rig.leftPaw=paw(left,l,lx,ly);rig.rightPaw=paw(right,r,rx,ry)
 }
 const gaze=(x:number,y:number)=>{rig.eyeGazeX=x;rig.eyeGazeY=y}
 const blink=(v:number)=>{rig.blinkProgress=v}
 switch(id as Gesture){
  case 'pet':{
   const spot=pulse(.03,.21,.38,.58),lean=pulse(.26,.64,1.27,1.78),lift=pulse(1.14,1.41,1.53,1.98)
   b.yaw=-.38*spot-.31*lean;b.tilt=-.43*lean+.11*lift;b.headY=7*lean-5*lift;b.pet=lean
   rig.petHead=lean;rig.earFold=.58*lean;blink(.97*lean);gaze(-.65*spot,-.44*lift);break
  }
  case 'hunt':{
   const lock=pulse(.02,.22,1.76,2.27),crouch=pulse(.24,.71,1.66,2.26)
   const ready=pulse(.84,1.08,1.27,1.6)
   b.hunt=.96*crouch;b.shift=-9*crouch+3*ready;b.headY=20*crouch;b.pitch=.44*crouch
   b.yaw=.4*lock;gaze(.88*lock,.38*lock);rig.earFold=.38*crouch
   rig.tailFlickX=Math.sin(t*22)*5.5*ready;rig.tailFlickY=-4*ready;paws(0,0,0,0,0,0)
   break
  }
  case 'pounce':{
   const brace=pulse(.12,.3,.44,.57),jump=pulse(.43,.63,.68,.91),land=pulse(.68,.86,1.12,1.55)
   const check=pulse(1.05,1.2,1.38,1.72)
   b.shift=-17*brace+33*jump+11*land;b.headY=16*brace-21*jump+15*land;b.hunt=.86*brace+.35*land
   b.pitch=.21*brace-.37*jump+.31*land;b.stare=.62*jump;b.tilt=.16*check
   blink(.66*pulse(.75,.84,.93,1.05));gaze(.74*brace+.76*check,.35*land)
   const reach=Math.max(jump,.81*land);paws(reach,1,-39,reach,29,-29)
   rig.bodySquash=1-.11*brace+.08*jump-.1*land
   break
  }
  case 'type':{
   // The rhythm renderer plants a paw but does not release it. Rebuild each
   // stroke from the cue clock so replay, 12 fps and the still all agree.
   const work=pulse(.05,.21,1.78,2.09),read=pulse(.73,.85,1.01,1.12),check=pulse(.83,.98,1.06,1.23)
   let aim=0,echo=0
   paws(0,0,0,0,0,0)
   for(const [i,hit] of keyBeats.entries()){
    if(t<hit-.145||t>hit+.184)continue
    const side=i%2?'right':'left',sign=i%2?1:-1,rest=i%2?right:left
    const reach=pulse(hit-.145,hit-.036,hit+.071,hit+.184)
    const lift=pulse(hit-.145,hit-.081,hit-.061,hit)
    const press=pulse(hit-.048,hit,hit+.067,hit+.12)
    const rebound=pulse(hit+.067,hit+.117,hit+.127,hit+.184)
    rig[side+'PawActive']=Math.max(reach,lift,rebound)>.035
    rig[side+'Paw']={x:rest.x+(i%2?13:-10)*reach,y:rest.y-15*lift+6*press-7*rebound}
    aim+=sign*pulse(hit-.145,hit-.075,hit+.006,hit+.09)
    echo+=sign*pulse(hit+.017,hit+.054,hit+.079,hit+.155)
   }
   b.pitch=.42*work-.58*check;b.headY=9*work-12*check;b.yaw=.23*check
   gaze(.49*aim+.35*read,.72*work-.99*read)
   rig.earTwitch=.88*echo+1.45*pulse(.84,.93,1,1.12)
   blink(.82*pulse(1.82,1.91,1.96,2.08));break
  }
  case 'wink':{
   const first=pulse(.30,.39,.46,.58),second=.75*pulse(1.04,1.12,1.16,1.28)
   const look=pulse(.09,.24,1.33,1.73)
   blink(Math.max(first,second));b.tilt=.18*look;b.yaw=.21*look
   gaze(.63*look,.03);break
  }
  case 'groom':{
   const lift=pulse(.19,.52,1.68,2.19),wet=pulse(.31,.44,.56,.69)
   const stroke=(pulse(.58,.73,.83,1.01)+pulse(1.06,1.22,1.32,1.53)+.55*pulse(1.55,1.66,1.74,1.89))
   paws(lift,7+32*stroke,-42-29*stroke,0,0,0)
   b.tilt=-.33*lift;b.headY=7*lift-5*stroke;b.yaw=-.16*lift
   b.mouth=.17*wet;blink(.25*lift+.72*Math.min(1,stroke));gaze(-.54*lift,.58*wet)
   break
  }
  case 'stretch':{
   const start=pulse(.06,.25,.37,.60),reach=pulse(.28,.78,1.38,2.17),weight=pulse(.55,.89,1.48,2.15),r=pulse(.41,.89,1.49,2.22)
   b.headY=-4*start+8*weight;b.lie=.62*weight;b.pitch=.23*weight
   paws(reach,-32,-31,r,36,-32);blink(.78*weight)
   rig.tailFlickX=7*weight;rig.tailFlickY=-12*weight
   break
  }
  case 'look':{
   const eyeL=pulse(.03,.19,.59,.83),eyeR=pulse(.78,1.02,1.52,1.98)
   const neckL=pulse(.15,.39,.64,.91),neckR=pulse(.96,1.24,1.55,2.14)
   b.yaw=-.99*neckL+.98*neckR;b.tilt=.23*b.yaw;gaze(-1.18*eyeL+1.14*eyeR,0)
   blink(.6*pulse(.76,.85,.88,1.01));break
  }
  case 'ears':{
   const tap=pulse(.05,.22,.29,.47),turn=pulse(.32,.63,1.12,1.81),second=pulse(.88,1.0,1.07,1.31)
   rig.earTwitch=7*tap-4.2*second;b.yaw=.87*turn;b.tilt=.17*turn;b.pitch=-.12*turn
   gaze(.77*pulse(.15,.36,1.11,1.69),-.21*turn);break
  }
  case 'tail':{
   const flick=pulse(.22,.6,1.45,1.91),peek=pulse(.5,.72,1.39,1.9)
   rig.tailFlickX=26*flick*Math.sin(t*8.5-3.4);rig.tailFlickY=-10*flick*(1+.7*Math.sin(t*8.5-2.3))
   gaze(.66*peek,.27*peek);b.yaw=.17*peek;break
  }
  case 'doze':{
   const nod=.71*pulse(.02,.34,.43,.64)+pulse(.64,.93,1.19,1.51)
   const curl=pulse(.9,1.61,2.91,3.63),wake=pulse(2.93,3.42,3.53,3.97)
   b.sleep=curl;b.lie=.87*curl;b.headY=13*nod-6*wake;b.pitch=.22*nod+.23*curl-.21*wake
   b.tilt=-.16*curl;blink(Math.max(curl,.84*nod,.64*pulse(3.44,3.53,3.61,3.8)))
   gaze(.45*wake,-.40*wake);break
  }
  case 'slowBlink':{
   const nod=pulse(.21,.62,1.03,1.63),close=pulse(.18,.56,1.02,1.56)
   b.headY=7*nod-3*pulse(1.42,1.62,1.71,2.02);b.tilt=-.20*nod;b.pet=.25*nod
   blink(.99*close);rig.earFold=.25*nod;gaze(0,-.15*nod);break
  }
  case 'yawn':{
   const inhale=pulse(.10,.31,.47,.68),open=pulse(.49,.89,1.28,1.77),recover=pulse(1.62,1.91,2.2,2.63)
   b.mouth=.94*open;b.pitch=-.39*open+.19*recover;b.headY=4*inhale-12*open+3*recover
   blink(Math.max(.52*inhale,.99*open,.61*recover));rig.earFold=.39*open
   const cover=.69*pulse(.68,.98,1.22,1.72);paws(cover,19,-66,0,0,0);break
  }
  case 'surprise':{
   const start=pulse(.04,.12,.19,.32),jump=pulse(.14,.28,.37,.73),peek=pulse(.79,1.12,1.42,1.91)
   b.shift=-22*jump+7*peek;b.headY=-22*jump+5*peek;b.stare=1*Math.max(start,jump)
   b.pitch=-.23*jump+.32*peek;b.tilt=.16*peek;rig.earFold=.61*start+.21*jump
   rig.earTwitch=5.5*start-1.8*peek;gaze(.64*peek,-.53*jump);break
  }
  case 'curious':{
   const look=pulse(.07,.27,.68,1.04),tip=pulse(.26,.59,.92,1.28),answer=pulse(1.25,1.55,1.79,2.18)
   b.shift=5*tip;b.yaw=.45*look-.27*answer;b.tilt=.46*tip-.27*answer
   b.pitch=.15*tip;rig.earTwitch=4.2*pulse(.49,.67,.72,.94)-2.7*answer
   gaze(.88*look-.46*answer,.26*tip);blink(.64*pulse(1.02,1.15,1.25,1.43));break
  }
 }
 return {body:b,rig}
}

export type GrabSample={x:number;y:number;at:number}
export type GrabPhase='held'|'flick'|'land'
export type PetGrab={phase:GrabPhase;started:number;direction:number}
export const FLICK_MS=260
export const LAND_MS=370
const clamp=(v:number,min=0,max=1)=>Math.min(max,Math.max(min,v))
const smooth=(v:number)=>{const t=clamp(v);return t*t*(3-2*t)}
export function releaseFlick(samples:readonly GrabSample[],now:number){
 if(!Number.isFinite(now))return 0
 const s=samples.filter(p=>now-p.at<=105&&now>=p.at)
 if(s.length<3||s.some(p=>![p.x,p.y,p.at].every(Number.isFinite)))return 0
 const [a,b]=[s[0],s.at(-1)!], elapsed=b.at-a.at,dx=b.x-a.x
 if(elapsed<24||Math.abs(dx)<42)return 0
 const side=Math.sign(dx)
 let biggest=0,vertical=0,lastForward=a.at
 for(let i=1;i<s.length;i++){
  const dt=s[i].at-s[i-1].at,d=s[i].x-s[i-1].x
  if(dt<=0||dt>55||side*d< -3||Math.abs(d)>120)return 0
  biggest=Math.max(biggest,side*d)
  vertical+=Math.abs(s[i].y-s[i-1].y)
  if(side*d>0)lastForward=s[i].at
 }
 // Require a drag's worth of travel outside the largest capture delta.
 // Vertical wobble cannot cancel itself out or keep a stopped throw alive.
 if(Math.abs(dx)-biggest<6||Math.abs(dx)<2*vertical||now-lastForward>44)return 0
 const speed=dx/elapsed
 return Math.abs(speed)<.86?0:clamp(speed,-2.4,2.4)
}
export function grabFrame(phase:GrabPhase,age:number,direction:number,reduced:boolean){
 if(!Number.isFinite(age)||age<0||phase==='flick'&&(reduced||age>=FLICK_MS)||phase==='land'&&age>=LAND_MS)return null
 const side=direction<0?-1:1
 const takeoff=phase==='flick'?smooth(age/85):0
 const lift=phase==='held'?(reduced?.75:smooth(age/145)):phase==='flick'?1-takeoff:0
 const soar=takeoff*(1-smooth((age-170)/(FLICK_MS-170)))
 const plant=phase==='land'&&!reduced?smooth(age/55)*(1-smooth((age-135)/210)):0
 const lag=phase==='held'&&!reduced?Math.sin(age/82)*lift*Math.exp(-age/480):0
 const held=phase==='held'
 const sway=held&&!reduced?Math.sin(age/103)*Math.exp(-age/490):0
 const trail=held&&!reduced?Math.sin(Math.max(0,age-72)/121)*Math.exp(-age/650):0
 const reaching=25*soar
 // Keep the supporting pads in rig space while the shoulders absorb the landing.
 const active=lift>.04||phase==='flick'||phase==='land'&&!reduced&&age<345
 return {
   // The seated rig keeps the hips fixed. Use the renderer's suspended rig
   // for the grip only; below .22 it fades the entire silhouette.
   scruffDrag:held?.22+.78*lift:0,isScruffDragging:held,
   scruffHoldTime:held?(reduced?.25:Math.min(age/1000,.25)):0,
   scruffSwing:held?side*(.10+.33*sway):0,
   scruffSwingY:held?-.30*sway:0,
   scruffTailSwing:held?-.17+side*.35*trail:0,
   headPitch:.16*lift-.16*soar+.24*plant,headTilt:-side*.12*lift+side*.16*soar,
   headOffsetY:-10*lift-7*soar+4*plant,pupilScale:1+.20*soar,
   bodyTilt:side*(.05*lift+.12*soar-.035*plant),earFold:.20*lift+.23*soar+.14*plant,
   tailFlickX:-side*(5*lift+14*soar)+9*lag,tailFlickY:7*lag-5*soar,
   leftPawActive:active,rightPawActive:active,
   leftPaw:{x:164+(side<0?-reaching:7*lift),y:235-(side<0?16:23)*lift-29*soar},
   rightPaw:{x:204+(side>0?reaching:-7*lift),y:235-(side>0?16:23)*lift-29*soar},
 }
}

import type {DemoEventId} from './kuro-motion'
import type {Pose} from './runtime'

export const APP_PORTAL={id:'app-switch',pose:'notice',ms:3420} as const satisfies {id:DemoEventId;pose:Pose;ms:number}
type ForegroundIcon={app:'wechat'|'codex';icon:HTMLCanvasElement|null}

/** Decode once, after consent. null signal = no scene; null pixels = a neutral prop. */
export function decodeForegroundIcon(value:unknown):ForegroundIcon|null {
 if(!value||typeof value!=='object'||Array.isArray(value))return null
 const {app,width,height,rgba}=value as Record<string,unknown>
 if((app!=='wechat'&&app!=='codex')||width!==32||height!==32)return null
 if(rgba===null)return {app,icon:null}
 if(!Array.isArray(rgba)||rgba.length!==4096)return null
 let visible=false
 for(let i=0;i<rgba.length;i++){
  const channel=rgba[i]
  if(!Number.isInteger(channel)||channel<0||channel>255)return null
  if(i%4===3&&channel>0)visible=true
 }
 if(visible&&typeof document!=='undefined'){
  try{
   const icon=document.createElement('canvas')
   icon.width=32;icon.height=32
   const c=icon.getContext('2d')
   if(c){
    const image=c.createImageData(32,32)
    image.data.set(rgba)
    c.putImageData(image,0,0)
    return {app,icon}
   }
  }catch{ /* A missing canvas must not block an otherwise authorized scene. */ }
 }
 return {app,icon:null}
}

function smooth(t:number,start:number,end:number){
 const u=Math.max(0,Math.min(1,(t-start)/(end-start)))
 return u*u*(3-2*u)
}

/** Absolute seconds since the current cue began, independent of the rendering frame rate. */
export function appPortalFrame(seconds:number,reduced=false){
 if(!Number.isFinite(seconds)||seconds<0||seconds>=APP_PORTAL.ms/1000)return null
 const t=reduced?2.26:seconds
 const pulse=(a:number,b:number,c:number,d:number)=>smooth(t,a,b)*(1-smooth(t,c,d))
 const peek=pulse(.16,.65,2.24,2.79),proud=pulse(2.12,2.45,2.97,3.36)
 const probe=.73*pulse(.64,.84,.9,1.07)+pulse(1.03,1.29,1.62,2.05)
 const lift=smooth(t,1.32,1.96),rise=smooth(t,1.36,1.99),settle=smooth(t,2.03,2.38)
 return {
  stage:reduced?'reduced':t<.67?'peek':t<1.35?'fish':t<2.24?'lift':'proud',
  t,opening:pulse(.03,.47,2.18,2.84),
  cat:{
   headYaw:-.65*peek+.16*proud,headTilt:-.20*peek+.17*proud,headPitch:.48*peek-.3*proud,
   headOffsetY:(11+3*Math.sin(t*8))*peek-10*proud,eyeGazeX:-.72*peek,eyeGazeY:.45*peek,
   blinkProgress:pulse(2.72,2.84,2.96,3.10)*.95,pupilScale:1+.31*probe,
   bodyShiftX:-8*peek+5*proud,tailFlickX:proud*Math.sin(t*12)*21,
   leftPawActive:probe>.05,leftPaw:{x:164-probe*64,y:235+probe*(17-54*lift)},
  },
  icon:{
   x:89-21*rise-10*settle,y:251-66*rise+6*settle+2.1*Math.sin(t*9)*(1-settle),
   scale:.26+.63*rise,angle:-.19+.17*settle,alpha:pulse(1.35,1.58,2.8,3.13),
  },
 }
}

type PortalFrame=NonNullable<ReturnType<typeof appPortalFrame>>
type Context=CanvasRenderingContext2D
function opening(c:Context,{opening:width,t}:PortalFrame){
 if(width<.02)return
 c.save()
 // drawScene clears its destination. Composite behind the paw, front-to-back, without a second canvas.
 c.globalCompositeOperation='destination-over'
 c.translate(89,252);c.scale(width,.78+.22*width)
 const ellipse=(x:number,y:number,rx:number,ry:number)=>{
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2)
 }
 for(let i=0;i<5;i++){
  const a=i*1.43+t*1.8
  ellipse(Math.cos(a)*(42+i*2),Math.sin(a)*13-(i%2)*4,1.4,1.4)
  c.fillStyle=i%2?'#a780ed':'#dbc7ff';c.fill()
 }
 c.lineWidth=1.3
 ellipse(0,0,39,9);c.strokeStyle='#a78ffc';c.setLineDash([12,18,9,40]);c.lineDashOffset=t*26;c.stroke()
 c.setLineDash([])
 ellipse(0,0,45,13);c.strokeStyle='#7566ac';c.stroke();c.fillStyle='#070911';c.fill()
 const glow=c.createRadialGradient(0,0,1,0,0,62)
 glow.addColorStop(0,'#07081500');glow.addColorStop(.64,'#07081500')
 glow.addColorStop(.81,'#9875f14e');glow.addColorStop(1,'#a191ff00')
 ellipse(0,0,63,22);c.fillStyle=glow;c.fill()
 c.restore()
}

function prop(c:Context,image:CanvasImageSource|null){
 c.beginPath();c.roundRect(-31,-31,62,62,14);c.fillStyle='#f7f6ff';c.fill()
 c.lineWidth=1.6;c.strokeStyle='#b2a5da';c.stroke()
 if(image){
  try{c.drawImage(image,-26,-26,52,52);return}
  catch{ /* A disposed image uses the same fallback as absent pixels. */ }
 }
 // One neutral window symbol for all apps. No app-specific art or text.
 c.beginPath();c.roundRect(-20,-16,40,32,5);c.fillStyle='#8877be';c.fill()
 c.fillStyle='#f0ecff';c.fillRect(-16,-6,32,18);c.fillRect(-15,-13,4,4);c.fillRect(-8,-13,4,4)
}

/** Paint after the existing KuroCat renderer. No frame loop, event listeners or metadata. */
export function drawAppPortal(c:Context,frame:PortalFrame,image:CanvasImageSource|null){
 c.save()
 try{
  c.setTransform(c.canvas.width/360,0,0,c.canvas.height/320,0,0)
  opening(c,frame)
  const p=frame.icon
  if(p.alpha>0){
   c.globalCompositeOperation='source-over';c.globalAlpha*=p.alpha
   c.translate(p.x,p.y);c.rotate(p.angle);c.scale(p.scale,p.scale)
   prop(c,image)
  }
 }finally{c.restore()}
}

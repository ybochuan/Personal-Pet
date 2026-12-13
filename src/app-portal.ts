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
 const weight=reduced?1:pulse(0,.14,3.26,3.42)
 const peek=pulse(.16,.6,2.24,2.8),proud=pulse(2.09,2.49,2.97,3.32)
 const load=pulse(.07,.19,.27,.47)
 const dip=pulse(.55,.81,.86,1.04),grab=pulse(1.07,1.31,3,3.32)
 const lift=smooth(t,1.36,1.99),settle=smooth(t,2,2.36)
 const look=pulse(.06,.37,2.54,3.19)
 const bodyShiftX=reduced?0:3*load-8*pulse(.32,.71,.91,1.04)-10*pulse(1.07,1.32,1.58,2.22)+4*proud
 const opening=pulse(.08,.54,2.01,2.68)*(1-.07*pulse(.73,.84,.86,1.03)-.12*pulse(1.21,1.32,1.38,1.59))
 const icon={
  x:89-18*lift+7*Math.sin(Math.PI*lift)+4*settle,y:252-71*lift+6*settle,
  scale:.28+.62*lift,angle:-.11-.12*Math.sin(Math.PI*lift)+.15*settle,alpha:pulse(1.35,1.62,2.71,2.99),
 }
 // Grip the edge of the actual rotated/scaled tile until it fades, then lower the paw.
 const edge=31*icon.scale+3
 const leftPaw={
  x:164-46*dip+(icon.x+edge*Math.cos(icon.angle)-164)*grab,
  y:235+13*dip+(icon.y+edge*Math.sin(icon.angle)-235)*grab-7*Math.sin(Math.PI*(dip+grab)),
 }
 return {
  stage:reduced?'reduced':t<.67?'peek':t<1.35?'fish':t<2.24?'lift':'proud',
  t,weight,opening,
  cat:{
   headYaw:-.65*peek+.16*proud,headTilt:-.20*peek+.17*proud,headPitch:(.48-.34*lift)*peek-.22*proud,
   headOffsetY:10*peek+5*dip-7*lift*peek-10*proud,eyeGazeX:-.78*look,eyeGazeY:(.54-.49*lift)*look,
   blinkProgress:pulse(2.72,2.84,2.96,3.10)*.95,pupilScale:1+.22*dip+.31*grab,
   bodyShiftX,bodyTilt:.03*load-.064*peek+.04*proud,tailFlickX:reduced?0:13*dip-12*grab+proud*Math.sin(t*10)*15,
   leftPawActive:dip+grab>0||bodyShiftX!==0,leftPaw,
   rightPawActive:bodyShiftX!==0,rightPaw:{x:204,y:235},
  },
  icon,
 }
}

type PortalFrame=NonNullable<ReturnType<typeof appPortalFrame>>
type Context=CanvasRenderingContext2D
type PaintGlass=(c:Context,material:'glass',x:number,y:number,w:number,h:number)=>void
function opening(c:Context,{opening:width,t}:PortalFrame){
 if(width<.02)return
 c.save()
 // drawScene clears its destination. Composite behind the paw, front-to-back, without a second canvas.
 c.globalCompositeOperation='destination-over'
 c.translate(89,252);c.scale(width,.78+.22*width)
 c.globalAlpha*=Math.min(1,width*2.5)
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
 // The entire effect sits behind the cat. Paint the moving glints first,
 // then the deep well, its elliptical lip and the softer outer bloom.
 const well=c.createLinearGradient(0,-12,0,11)
 well.addColorStop(0,'#7363b5');well.addColorStop(.28,'#211e4b')
 well.addColorStop(.68,'#0c0c20');well.addColorStop(1,'#37265a')
 ellipse(0,0,42.5,10.7);c.fillStyle=well;c.fill()
 const rim=c.createLinearGradient(-12,-13,8,13)
 rim.addColorStop(0,'#7362ae');rim.addColorStop(.4,'#ac92e5')
 rim.addColorStop(.74,'#f4e4ff');rim.addColorStop(1,'#9784db')
 ellipse(0,0,45,13);c.strokeStyle='#7566ac';c.stroke();c.fillStyle=rim;c.fill()
 // Compress the gradient, not just its path, for a feathered elliptical halo.
 c.scale(1,.35)
 const glow=c.createRadialGradient(0,0,1,0,0,62)
 glow.addColorStop(0,'#07081500');glow.addColorStop(.64,'#07081500')
 glow.addColorStop(.81,'#9875f14e');glow.addColorStop(1,'#a191ff00')
 ellipse(0,0,62,62);c.fillStyle=glow;c.fill()
 c.restore()
}

function prop(c:Context,image:CanvasImageSource|null,paintMaterial?:PaintGlass){
 // Keep the front and lower bevel inside the original 62-unit grip target.
 const edge=c.createLinearGradient(-22,-31,24,31)
 edge.addColorStop(0,'#fffbf6');edge.addColorStop(.44,'#dddcfa')
 edge.addColorStop(.75,'#9892c3');edge.addColorStop(1,'#66598d')
 c.beginPath();c.roundRect(-31,-31,62,62,14);c.fillStyle=edge;c.fill()
 c.lineWidth=1.6;c.strokeStyle='#8c81b3';c.stroke()
 const face=c.createLinearGradient(-20,-31,14,26)
 face.addColorStop(0,'#ffffff');face.addColorStop(.55,'#f4f2fc');face.addColorStop(1,'#d3cfe9')
 c.beginPath();c.roundRect(-29.5,-30,59,57.5,12.75);c.fillStyle=face;c.fill()
 c.lineWidth=1;c.strokeStyle='#fffdff';c.stroke()
 paintMaterial?.(c,'glass',-29.5,-30,59,57.5)
 if(image){
  try{c.drawImage(image,-26,-26,52,52);return}
  catch{ /* A disposed image uses the same fallback as absent pixels. */ }
 }
 // One neutral window symbol for all apps. No app-specific art or text.
 c.beginPath();c.roundRect(-20,-16,40,32,5);c.fillStyle='#8877be';c.fill()
 c.fillStyle='#f0ecff';c.fillRect(-16,-6,32,18);c.fillRect(-15,-13,4,4);c.fillRect(-8,-13,4,4)
}

/** Paint after the existing KuroCat renderer. No frame loop, event listeners or metadata. */
export function drawAppPortal(c:Context,frame:PortalFrame,image:CanvasImageSource|null,paintMaterial?:PaintGlass){
 c.save()
 try{
  c.setTransform(c.canvas.width/360,0,0,c.canvas.height/320,0,0)
  opening(c,frame)
  const p=frame.icon
  if(p.alpha>0){
   c.globalCompositeOperation='source-over';c.globalAlpha*=p.alpha
   c.translate(p.x,p.y);c.rotate(p.angle);c.scale(p.scale,p.scale)
   prop(c,image,paintMaterial)
  }
 }finally{c.restore()}
}

import type {WardrobeDecision} from './weather-wardrobe'
import {steadyRainMarks} from './ambient-pet-props.ts'

export type PetWardrobe=WardrobeDecision['layer']
export type WardrobeAnchor={headCenter?: {x:number;y:number}}
type Wearable='umbrella'|'sunhat'|'scarf'

export function wardrobeLayers(wardrobe?: PetWardrobe): Wearable[] {
  const result:Wearable[]=[]
  if(wardrobe?.prop==='umbrella')result.push('umbrella')
  if(wardrobe?.outfit==='scarf'||wardrobe?.outfit==='sunhat')result.push(wardrobe.outfit)
  return result
}

export function drawPetWardrobe(c:CanvasRenderingContext2D, anchor?:WardrobeAnchor, wardrobe?:PetWardrobe,time=0,still=false) {
  const layers=wardrobeLayers(wardrobe)
  const head=anchor?.headCenter
  if(!layers.length||!head||!Number.isFinite(head.x)||!Number.isFinite(head.y))return
  c.save()
  c.scale(c.canvas.width/360,c.canvas.height/320)
  const rain=wardrobe?.prop==='umbrella'
  const anchorX=head.x,anchorY=head.y
  if(rain){
    c.save()
    c.lineCap='round';c.lineWidth=1.45;c.strokeStyle='#4384ac'
    const rainAlpha=c.globalAlpha
    for(const d of steadyRainMarks(true,time,still)){
      // No strokes across the cat's face or through the umbrella.
      if(d.x>245&&d.x<305&&d.y<anchorY-54)continue
      c.globalAlpha=rainAlpha*d.opacity;c.beginPath()
      c.moveTo(d.x,d.y);c.lineTo(d.x-3.1,d.y+d.length);c.stroke()
    }
    c.restore()
  }
  c.translate(anchorX,anchorY)
  c.lineCap='round';c.lineJoin='round';c.lineWidth=2
  for(const layer of layers){
    if(layer==='umbrella'){
      c.save();c.translate(67,-80);c.rotate(.19)
      c.strokeStyle='#71536d';c.beginPath();c.moveTo(0,1);c.lineTo(0,65);c.quadraticCurveTo(1,76,11,74);c.stroke()
      c.fillStyle='#d88eaa';c.beginPath();c.moveTo(-54,0);c.quadraticCurveTo(-43,-30,0,-33);c.quadraticCurveTo(44,-31,54,0)
      c.quadraticCurveTo(37,-9,19,2);c.quadraticCurveTo(0,-7,-19,2);c.quadraticCurveTo(-38,-9,-54,0);c.closePath();c.fill();c.stroke()
      c.strokeStyle='#f5c7d4';c.beginPath();c.moveTo(-19,0);c.quadraticCurveTo(-14,-23,0,-31);c.quadraticCurveTo(14,-22,19,0);c.stroke()
      // At the right canopy edge: two staggered drops, not a second scene.
      c.strokeStyle='#4d91b4';c.lineWidth=1.45
      for(let n=0;n<2;n++){
        const p=still?(n===0?.22:.65):(time*(.95+n*.14)+n*.49)%1
        c.globalAlpha=.69-p*.28;c.beginPath();c.moveTo(53+n*4,4+p*20)
        c.lineTo(53+n*4,8+p*22);c.stroke()
      }
      c.restore()
    }else if(layer==='sunhat'){
      c.fillStyle='#e6bc76';c.strokeStyle='#835d43';c.beginPath();c.ellipse(1,-42,42,8,-.08,0,2*Math.PI);c.fill();c.stroke()
      c.fillStyle='#f4d89a';c.beginPath();c.moveTo(-25,-44);c.quadraticCurveTo(-22,-66,-6,-68);c.quadraticCurveTo(20,-73,27,-48);c.quadraticCurveTo(3,-44,-25,-44);c.fill();c.stroke()
      c.strokeStyle='#b97964';c.lineWidth=3;c.beginPath();c.moveTo(-24,-48);c.quadraticCurveTo(0,-51,24,-51);c.stroke()
    }else{
      c.fillStyle='#76aab8';c.strokeStyle='#3c6878';c.beginPath();c.moveTo(-37,34);c.quadraticCurveTo(0,47,37,32)
      c.lineTo(38,42);c.quadraticCurveTo(1,57,-36,44);c.closePath();c.fill();c.stroke()
      c.beginPath();c.moveTo(14,43);c.lineTo(32,40);c.quadraticCurveTo(30,56,42,67);c.lineTo(27,75);c.quadraticCurveTo(11,58,14,43);c.fill();c.stroke()
    }
  }
  c.restore()
}

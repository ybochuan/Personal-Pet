/** Paint in prop-local coordinates, with one soft key light from above left.
 * No screen-space filters; tiny particles keep solid paints. Gradients are
 * reserved for large features, visible beads or a shared particle pass. */
type C=CanvasRenderingContext2D

export function fabric(c:C,x:number,y:number,x2:number,y2:number,lit:string,base:string,shade:string){
  const g=c.createLinearGradient(x,y,x2,y2)
  g.addColorStop(0,lit)
  g.addColorStop(.48,base)
  g.addColorStop(1,shade)
  return g
}

export function glaze(c:C,x:number,y:number,r:number,lit:string,base:string,shade:string){
  const g=c.createRadialGradient(x-r*.32,y-r*.38,0,x,y,r)
  g.addColorStop(0,lit)
  g.addColorStop(.6,base)
  g.addColorStop(1,shade)
  return g
}

// The current canopy silhouette is the clipping mask. Each fabric panel rolls
// away from the light towards its rib, including while folding or worn at rest.
export function canopyPanels(c:C,cx:number,y:number,r:number,h:number){
  c.save()
  c.clip()
  c.translate(cx,y)
  const seam=(i:number)=>i*r*.5
  for(let i=-2;i<2;i++){
    const x=seam(i),right=seam(i+1)
    c.beginPath();c.moveTo(0,0)
    c.quadraticCurveTo(.82*x,.24*h,x,h)
    c.lineTo(x,h+5);c.lineTo(right,h+5);c.lineTo(right,h)
    c.quadraticCurveTo(.82*right,.24*h,0,0)
    c.fillStyle=fabric(c,x,h*.75,right,h*.72,'#fff3d385','#ffe2b90a','#71255069')
    c.fill()
  }
  c.beginPath();c.moveTo(-.74*r,.45*h)
  c.quadraticCurveTo(-.55*r,.13*h,-.2*r,.095*h)
  c.strokeStyle='#fff4d9ac';c.lineWidth=1.8;c.stroke()
  c.restore()
}

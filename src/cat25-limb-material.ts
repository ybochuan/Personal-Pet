/** One warm black/ivory material for all projections of the black cat. */
export const cat25LimbMaterial = {
  edge: '#322727',
  crease: 'rgba(67,49,43,.60)',
  fur(ctx:CanvasRenderingContext2D,x:number,y:number,nx:number,ny:number,r:number,depth=0,light=1) {
    const sign=nx*light+ny*.85>0?-1:1
    // The lit side is the upper-left side of the screen, not the wrist axis.
    const v=ctx.createLinearGradient(x+sign*nx*r,y+sign*ny*r,x-sign*nx*r,y-sign*ny*r)
    v.addColorStop(0,depth?'#201d20':'#292525')
    v.addColorStop(.25,depth?'#302b2c':'#423b38')
    v.addColorStop(.48,depth?'#262225':'#302a29')
    v.addColorStop(.76,depth?'#19171a':'#211d20')
    v.addColorStop(1,'#141216')
    return v
  },
  sock(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,depth=0,light=1) {
    const v=ctx.createRadialGradient(x-.31*r*light,y-.43*r,Math.max(.01,r*.09),x-.07*r*light,y-.17*r,r*1.34)
    v.addColorStop(0,depth?'#fff8ef':'#fffdf7')
    v.addColorStop(.38,depth?'#f5ede3':'#fff5e7')
    v.addColorStop(.7,depth?'#e8dcd0':'#eee1d3')
    v.addColorStop(1,depth?'#b3a49b':'#bcaba0')
    return v
  }
}

// Progress is linear time over the ~850 ms exit. The host moves the artwork;
// all pad coordinates here are relative to Kuro's fixed 360 x 320 rig.
export function edgeWalkPose(side:'left'|'right',progress:number,reduced=false){
  const t=reduced||!Number.isFinite(progress)?1:Math.max(0,Math.min(1,progress))
  const inward=side==='left'?1:-1
  const face=(v:number)=>v===0?0:inward*v
  const ease=(start:number,end:number)=>{
    const u=Math.max(0,Math.min(1,(t-start)/(end-start)))
    return u*u*(3-2*u)
  }
  const arc=(u:number)=>4*u*(1-u)
  // A little double support separates swings. While planted the pad travels
  // back under the advancing shoulder; shorten the last two steps to stop.
  const a=ease(.065,.245),b=ease(.27,.45),c=ease(.47,.64),d=ease(.67,.85)
  const leadLift=arc(a)+.9*arc(c),trailLift=arc(b)+.72*arc(d)
  const leadX=14*a-21*ease(.26,.47)+16*c-9*ease(.65,.85)
  const trailX=-6*ease(.065,.26)+17*b-17*ease(.46,.65)+6*d
  const lead={x:184+inward*(20+leadX),y:235-17*leadLift}
  const trail={x:184+inward*(-20+trailX),y:235-16*trailLift}
  const [leftPaw,rightPaw]=inward>0?[trail,lead]:[lead,trail]
  const look=ease(0,.083)-ease(.73,.96)
  const turn=ease(.025,.174)-ease(.78,1)
  const lean=ease(.065,.205)-ease(.7,.93)
  const balance=leadLift-trailLift
  const rise=leadLift+trailLift
  const stop=arc(ease(.77,.98))
  return {
    bodyShiftX:0,bodyTilt:face(.114*lean-.043*balance),
    eyeGazeX:face(.86*look),eyeGazeY:.19*lean,
    headYaw:face(.64*turn),headTilt:face(.088*turn-.033*balance),
    headPitch:.13*lean+.09*stop,headOffsetY:2*lean-5*rise+2.7*stop,
    earTwitch:1.8*arc(ease(0,.17))+.95*stop,
    tailFlickX:face(13*balance-7*lean),tailFlickY:-12*lean+5*rise+4*stop,
    // Active selects explicit pad coordinates even inside the idle snap radius.
    leftPaw,rightPaw,leftPawActive:leftPaw.x!==164||leftPaw.y!==235,
    rightPawActive:rightPaw.x!==204||rightPaw.y!==235,
  }
}

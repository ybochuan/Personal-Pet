import {paintCatContact} from './cat25-contact.ts'
import {cat25Step} from './cat25-gait.ts'

/** A complete, direction-independent three-quarter walk in the 360 × 320 pet stage. */
export type Cat25SidePose = {
  direction: 1 | -1
  /** 0 looks straight at the viewer, 1 shows the full walking profile. */
  view?: number
  /** Screen walk only: carry the tail down onto the seated rig at handoff. */
  returnToIdle?: number
  groundAlpha?: number
  groundStride?: number
  bodyRise?: number
  phase: number
  stride: number
  settle: number
  blink: number
  gaze: number
  lean: number
}

type Ink = string | CanvasGradient
const TAU = Math.PI * 2
const SCALE = .63
const ground = 430
const clamp = (v: number, min = 0) => Number.isFinite(v) ? Math.max(min, Math.min(1, v)) : 0

// Local art coordinates face left; the gait supplies the real stride on the desktop.

export function drawCat25Side(ctx: CanvasRenderingContext2D, pose: Cat25SidePose): void {
  const direction = pose.direction < 0 ? -1 : 1
  const view = clamp(pose.view ?? 1)
  const mix = (front: number, side: number) => front + (side - front) * view
  const phase = clamp(pose.phase) % 1
  const settle = clamp(pose.settle)
  const stride = clamp(pose.stride) * (1 - settle) * view
  const gaze = -direction * clamp(pose.gaze, -1)
  const lean = -direction * clamp(pose.lean, -1) * (1 - settle)
  const blink = clamp(pose.blink)
  const a = cat25Step(phase,stride,pose.groundStride), b = cat25Step(phase+.5,stride,pose.groundStride)
  const crouch=(1-clamp(pose.bodyRise??1))*view
  const restA=pose.groundStride===undefined?0:cat25Step(.05,0,pose.groundStride).x
  const restB=pose.groundStride===undefined?0:cat25Step(.55,0,pose.groundStride).x
  const cycle = TAU * phase
  const rise = -3.2 * (a.lift + b.lift) + 13*crouch
  const sway = Math.sin(cycle) * stride
  const shoulder = 4 * lean + 2 * sway
  const rump = -3 * sway + 4*crouch
  const rim = '#fffaf1'

  function gradient(g: CanvasGradient, ...stops: [number, string][]) {
    for (const [at, ink] of stops) g.addColorStop(at, ink)
    return g
  }
  function fill(ink: Ink) { ctx.fillStyle = ink; ctx.fill() }
  function stroke(ink: Ink, width: number) {
    ctx.strokeStyle = ink
    ctx.lineWidth = width
    ctx.stroke()
  }
  function oval(x: number, y: number, rx: number, ry: number, ink: Ink) {
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU)
    fill(ink)
  }

  const legs = [
    { rear: true, far: true, gait: a, base: mix(201, 277), reach: 19 },
    { rear: false, far: true, gait: b, base: mix(201, 130), reach: 21 },
    { rear: true, far: false, gait: b, base: mix(245, 318), reach: -9 },
    { rear: false, far: false, gait: a, base: mix(245, 162), reach: -19 },
  ].map(leg => ({
    ...leg, x: leg.base + (pose.groundStride===undefined?stride*leg.reach:0) + leg.gait.x - (leg.gait===a?restA:restB),
    y: ground - mix(leg.rear ? 46 : 0, leg.far ? 9 : 0) - leg.gait.lift * (leg.rear ? 26 : 34),
  }))

  function tail(outline: boolean) {
    const wave = Math.sin(cycle - 1.12) * stride
    // Keep the curled tip on the same screen side when direction flips at face-on.
    const tx = (front: number, side: number) => mix(223 - direction * (front - 223), side)
    const idle=clamp(pose.returnToIdle??0)
    // Convert the common front rig's tail anchors into this rig's local units.
    // Lower before the pose switch, not after it.
    const x=(normal:number,stage:number)=>normal+(223-direction*(stage-184)/SCALE-normal)*idle
    const y=(normal:number,stage:number)=>normal+(ground+(stage-245)/SCALE-normal)*idle
    const tipX = x(tx(280, 380 + 10 * wave + 4 * lean - 5 * settle),275)
    const tipY = y(mix(114, 155 + 7 * wave + 8 * settle),203)
    const crest = x(tx(250, 350 + 6 * wave),260)
    ctx.beginPath()
    ctx.moveTo(x(tx(225,303+rump),218),y(278+rise,227))
    ctx.bezierCurveTo(x(tx(238,367+rump),247),y(262+rise,234),x(tx(207,309+6*sway),252),y(mix(150,196),210),crest,y(mix(122,161+5*settle),209))
    ctx.quadraticCurveTo(x(tx(265,363+wave*9),270),y(mix(110,148+6*settle),198),tipX,tipY)
    if (outline) { stroke(rim, 39); return }
    stroke('#181618', 35)
    stroke(gradient(ctx.createLinearGradient(crest - 20, tipY - 19, crest, tipY + 108),
      [0, '#454144'], [.11, '#2a2828'], [.3, '#201e20'], [.8, '#171619'], [1, '#0d0c0e']), 33)
  }

  function torso(outline: boolean) {
    ctx.save()
    ctx.translate(223, rise)
    ctx.scale(mix(.5, 1), 1)
    ctx.translate(-mix(234, 223), 0)
    ctx.beginPath()
    ctx.moveTo(120 + shoulder, 305)
    ctx.bezierCurveTo(139 + shoulder, 259, 197, 280, 237, 262 + sway * 3)
    ctx.bezierCurveTo(277 + rump, 245, 323 + rump, 252, 341 + rump, 286)
    ctx.bezierCurveTo(371 + rump, 349, 326 + rump, 349, 270, 363)
    ctx.bezierCurveTo(202, 384, 106 + shoulder, 379, 120 + shoulder, 305)
    if (outline) stroke(rim, 3.5)
    else {
      fill(gradient(ctx.createLinearGradient(231, 255, 249, 373),
        [0, '#494442'], [.09, '#2d2a2b'], [.23, '#211f20'], [.65, '#19181a'], [.96, '#111013'], [1, '#1f1e1e']))
      ctx.save()
      ctx.clip()
      oval(165 + shoulder, 305, 99, 78, gradient(ctx.createRadialGradient(154, 303, 31, 165, 312, 94),
        [0, '#000000cd'], [.56, '#0404074e'], [1, '#00000000']))
      ctx.restore()
    }
    ctx.restore()
  }

  function legShape(leg: typeof legs[number], outline: boolean) {
    const { x, y, far, rear, gait } = leg
    const root = mix(far ? 202 : 244, rear ? (far ? 286 : 312) + rump : (far ? 153 : 170) + shoulder)
    const top = (rear ? 304 : 316) + rise
    const size = mix(rear ? .72 : 1.05, far ? .94 : 1)
    const tilt = view * ((rear ? -.1 : 0) - .008 * (x - root) * (pose.groundStride===undefined?1:gait.lift) + .27 * gait.curl)
    const sin = Math.sin(tilt) * size, cos = Math.cos(tilt) * size
    // Rotate about the ball of the foot. Its circular underside is tangent
    // to the ground throughout stance, even when the wrist changes angle.
    const pt = (u: number, v: number): [number, number] =>
      [x + u * cos - v * sin, y - 17 * size + u * sin + v * cos]
    function toes() {
      ctx.bezierCurveTo(...pt(-16, -11), ...pt(-21, -9), ...pt(-21, 1))
      ctx.bezierCurveTo(...pt(-21, 11), ...pt(-11, 17), ...pt(-1, 17))
      ctx.bezierCurveTo(...pt(11, 17), ...pt(19, 12), ...pt(19, -1))
      ctx.quadraticCurveTo(...pt(19, -9), ...pt(18, -19))
    }
    ctx.beginPath()
    if (rear) {
      ctx.moveTo(root - 34, top - 2)
      ctx.bezierCurveTo(root - 38, top + 45, ...pt(-22, -49), ...pt(-16, -18))
    } else {
      ctx.moveTo(root - 23, top - 6)
      ctx.bezierCurveTo(root - 18, top + 19, ...pt(-15, -48), ...pt(-16, -18))
    }
    // One continuous silhouette from the shoulder through the white sock.
    toes()
    if (rear) {
      const [ankleX, ankleY] = pt(18, -19)
      const hock = (root + 38) * .42 + ankleX * .58 + 9 * view
      const joint = top + (ankleY - top) * .59
      ctx.bezierCurveTo(ankleX + 1, ankleY - 12, hock + 2, joint + 15, hock, joint)
      ctx.bezierCurveTo(hock - 2, joint - 15, root + 38, top + 15, root + 30, top - 12)
      ctx.bezierCurveTo(root + 18, top - 49, root - 30, top - 40, root - 34, top - 2)
    } else {
      ctx.bezierCurveTo(...pt(18, -44), root + 26, top + 37, root + 32, top + 5)
      ctx.bezierCurveTo(root + 37, top - 40, root - 21, top - 42, root - 23, top - 6)
    }
    if (outline) { stroke(rim, 3.6); return }
    const fur = gradient(ctx.createLinearGradient(...pt(-27, -25), ...pt(29, -25)),
      [0, '#0b0a0d'], [.23, '#181619'], [.58, '#201e20'], [.82, '#1c1a1b'], [1, '#141315'])
    const sock = gradient(ctx.createRadialGradient(...pt(-4, -4), 2, ...pt(-5, -3), 26),
      [0, '#fffbf6'], [.54, '#f8f2eb'], [1, '#b7aaa0'])
    fill(far && rear ? '#0f0e11' : fur)
    ctx.save()
    ctx.clip()
    ctx.beginPath()
    ctx.moveTo(...pt(-24, -24))
    ctx.bezierCurveTo(...pt(-4, -28), ...pt(6, -19), ...pt(24, -21))
    ctx.lineTo(...pt(27, 20))
    ctx.lineTo(...pt(-25, 20))
    fill(sock)
    if (far) fill('rgba(50,34,26,' + .28 * (rear ? 1 : view) + ')')
    for (const toe of [-9, 3]) {
      ctx.beginPath()
      ctx.moveTo(...pt(toe, 18))
      ctx.quadraticCurveTo(...pt(toe - 3, 11), ...pt(toe - 1, 5))
      stroke('#3828228c', 1.3)
    }
    ctx.restore()
    ctx.beginPath()
    ctx.moveTo(...pt(-16, -18))
    toes()
    stroke('#201a1d', 1.6)
  }

  function eye(x: number, y: number, width: number, yaw: number) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(yaw)
    const open = 1 - blink
    if (open > .08) {
      ctx.scale(width / 22.5, open)
      oval(0, 0, 23.6, 26.1, '#08090a')
      oval(0, 0, 22.5, 25, gradient(ctx.createRadialGradient(3, 10, 3, 0, 3, 28),
        [0, '#e6fa5c'], [.55, '#d4f43d'], [.85, '#bfe322'], [1, '#a9c72a']))
      const pupil = gaze * 6 - view
      oval(pupil, 0, 5.9, 15.9, '#0b0a0c')
      oval(pupil - 1.4, -8, 1.6, 2, '#ffffff35')
    } else {
      ctx.beginPath()
      ctx.moveTo(-width * .88, 0)
      ctx.quadraticCurveTo(0, 8, width * .88, -1)
      stroke('#716968', 2.7)
    }
    ctx.restore()
  }

  function head(outline: boolean) {
    ctx.save()
    ctx.translate(mix(85, 0) + shoulder + gaze * 3, mix(-6, 0) + rise * .7 + 2 * Math.sin(cycle * 2 - .55) * stride + 4 * settle)
    ctx.translate(136, 263)
    ctx.rotate(.025 * sway + .034 * lean)
    ctx.translate(-136, -263)
    ctx.beginPath()
    ctx.moveTo(mix(67, 84), mix(232, 220))
    ctx.quadraticCurveTo(mix(73, 94), 184, mix(87, 112), 163 - sway * 3)
    ctx.bezierCurveTo(mix(100, 127), 151, mix(123, 136), 185, mix(127, 144), 204)
    ctx.quadraticCurveTo(140, 203, mix(149, 153), mix(204, 206))
    ctx.quadraticCurveTo(174, 157, 189, 165 + sway * 3)
    ctx.bezierCurveTo(203, 169, 209, 195, mix(209, 212), mix(232, 236))
    ctx.bezierCurveTo(mix(251, 249), 311, mix(189, 181), 350, 106, 332)
    ctx.bezierCurveTo(mix(54, 45), 324, mix(31, 36), 277, mix(67, 84), mix(232, 220))
    if (outline) stroke(rim, 3.6)
    else {
      fill(gradient(ctx.createLinearGradient(155, 157, 161, 242),
        [0, '#585351'], [.12, '#2b282a'], [.43, '#171517'], [1, '#101013']))
      ctx.beginPath()
      ctx.moveTo(mix(67, 84), mix(232, 220))
      ctx.bezierCurveTo(mix(94, 115), 197, 178, 192, mix(209, 212), mix(232, 236))
      ctx.bezierCurveTo(mix(251, 249), 311, mix(189, 181), 350, 106, 332)
      ctx.bezierCurveTo(mix(54, 45), 324, mix(31, 36), 277, mix(67, 84), mix(232, 220))
      fill(gradient(ctx.createRadialGradient(122, 274, 18, 139, 288, 94),
        [0, '#191719'], [.53, '#1b191b'], [.76, '#211f20'], [.87, '#2b2829'], [1, '#484340']))
      ctx.save()
      ctx.clip()
      oval(140, 322, 90, 48, gradient(ctx.createLinearGradient(137, 280, 141, 340),
        [0, '#05030700'], [.77, '#07060860'], [1, '#070609a6']))
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const x = side < 0 ? mix(81, 65) : mix(195, 167)
          const y = mix(281, side < 0 ? 275 : 286) + 8 * i
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.quadraticCurveTo(x + 13 * side, y - 4 + 3 * i, x + side * (31 - i * 3), y + 7 * (i - 1) + (side > 0 ? 3 : 0))
          stroke('#b7ada6db', 2.9)
        }
      }
      ctx.restore()
      eye(mix(108, 86), mix(261, 257), mix(22.5, 16.4), .19 * view)
      eye(mix(168, 142), mix(261, 263), 22.5, .12 * view)
    }
    ctx.restore()
  }

  ctx.save()
  try {
    ctx.setTransform(ctx.canvas.width / 360, 0, 0, ctx.canvas.height / 320, 0, 0)
    ctx.translate(184, 245)
    ctx.scale(-direction * SCALE, SCALE)
    ctx.translate(-223, -ground)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    paintCatContact(ctx,{
      x:mix(223,225),y:ground-mix(2,6),width:mix(68,118),depth:mix(7.2,8.8),
      alpha:pose.groundAlpha??1,
      paws:legs.map(leg=>({x:leg.x,y:ground-mix(leg.rear?46:0,leg.far?9:0),
        weight:(1-leg.gait.lift)*(leg.rear?view:1)})),
    })
    // Outline the union before the opaque pass; never draw white joint seams.
    for (const outline of [true, false]) {
      tail(outline)
      legShape(legs[0], outline)
      torso(outline)
      legShape(legs[2], outline)
      legShape(legs[1], outline)
      legShape(legs[3], outline)
      head(outline)
    }
  } finally { ctx.restore() }
}

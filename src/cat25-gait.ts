type Facing = 1 | -1
type Locomotion = 'walk' | 'turn' | 'stop' | 'look'

export interface Cat25Gait {
  direction: Facing
  phase: number       // one complete left/right stride, [0,1)
  stride: number      // leg excursion; zero plants all four paws
  settle: number      // degree of recovery to standing
  blink: number
  gaze: number        // signed screen space, not mirrored rig space
  lean: number
  weight: number      // amount of side view; zero is the front rig
  groundStride?:number // real travel per cycle, in 360-unit canvas coordinates
  bodyRise?:number     // seated preparation to standing, only for idle roaming
}

/** Body-relative stride in the side rig. During stance x cancels screen travel. */
export function cat25Step(phase:number,stride:number,groundStride?:number){
  const cycle=Math.floor(phase),p=phase-cycle
  const u=Math.max(0,(p-.6)/.4)
  const lift=Math.sin(Math.PI*u)**2
  return {cycle,x:(p-.3-u*u*(3-2*u))*(groundStride??118*stride)/.63,
    lift:lift*stride,curl:Math.sin(2*Math.PI*u)*lift*stride}
}

function ease(t: number, start: number, end: number) {
  const u = Math.max(0, Math.min(1, (t - start) / (end - start)))
  return u * u * (3 - 2 * u)
}

// Stateless sampling keeps the preview and desktop in step even at 12 Hz.
// A turn starts facing 'direction'; its second half faces the other way.
export function cat25Locomotion(
  mode: Locomotion, progress: number, direction: Facing, reduced = false,
): Cat25Gait {
  const t = reduced || !Number.isFinite(progress) ? 1 : Math.max(0, Math.min(1, progress))
  const ramp = (start: number, end: number) => ease(t, start, end)
  const beat = (start: number, full: number, release: number, end: number) =>
    ramp(start, full) * (1 - ramp(release, end))
  const signed = (v: number) => v === 0 ? 0 : direction * v

  if (mode === 'walk') {
    // Match use-pet-layout's 880 ms cubic travel, not the frame clock.
    // .05 starts halfway through double support with a 60% stance.
    const distance = ramp(0, 1)
    const phase = (.05 + 2 * distance) % 1
    const stride = beat(.055, .18, .76, .925)
    const sway = .075 * Math.sin(phase * 2 * Math.PI) * stride
    return {
      direction, phase, stride, weight: beat(.045, .21, .825, 1),
      settle: ramp(.81, 1), blink: beat(.778, .833, .847, .938),
      gaze: signed(.88 * beat(0, .105, .66, .94)),
      lean: signed(.61 * beat(.065, .245, .655, .86) + sway - .13 * beat(.79, .88, .89, 1)),
    }
  }

  if (mode === 'turn') {
    // First the eyes find the new direction. Tuck the feet under the chest
    // and cross a visible front pose before mirroring the side silhouette.
    const pivot = ramp(.09, .46), reveal = ramp(.54, .91)
    return {
      direction: t < .5 ? direction : direction === 1 ? -1 : 1,
      phase: (.05 + .5 * (pivot + reveal)) % 1,
      stride: .32 * (beat(.065, .18, .29, .45) + beat(.55, .67, .76, .91)),
      weight: 1 - pivot + reveal, settle: ramp(.76, 1),
      blink: beat(.355, .414, .431, .524),
      gaze: signed(-.93 * beat(0, .215, .73, 1)),
      lean: signed(.17 * beat(0, .09, .12, .25) - .51 * beat(.21, .57, .69, 1)),
    }
  }

  if (mode === 'stop') {
    // Ease out over half a cycle: one last short step, brace, then release.
    const coast = Math.min(1, t / .66)
    return {
      direction, phase: .05 + .5 * coast * (2 - coast),
      stride: .84 * (1 - ramp(.07, .68)), weight: 1 - ramp(.53, 1),
      settle: ramp(.49, 1), blink: beat(.57, .64, .67, .81),
      gaze: signed(.68 * (1 - ramp(.24, .83))),
      lean: signed(.5 * (1 - ramp(0, .38)) - .29 * beat(.24, .46, .49, .9)),
    }
  }

  // Pause on the first point of interest, blink, then search the other side.
  // Keep the feet planted; gaze moves before the shoulders on both glances.
  return {
    direction, phase: .05, stride: 0, weight: 0, settle: 1,
    blink: beat(.362, .423, .442, .533),
    gaze: signed(.96 * beat(.012, .13, .32, .47) - .79 * beat(.46, .55, .765, .945)),
    lean: signed(.42 * beat(.078, .24, .36, .56) - .31 * beat(.535, .68, .825, 1)),
  }
}

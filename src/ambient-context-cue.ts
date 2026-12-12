import type {foregroundScene} from './foreground-scene'

type ForegroundId = NonNullable<ReturnType<typeof foregroundScene>>['id']
const categories = new Set<ForegroundId>([
  'site-changed','office-word','office-excel','office-slides','messenger','explorer','thinking','typing','search'
])

type AmbientSample = {
  now:number
  idleMs:number | null
  cue:unknown
  enabled:boolean
  quiet?:boolean
  hidden?:boolean
  fullscreen?:boolean
  busy?:boolean
  typing?:boolean
}

const stableMs = 20_000
const cooldownMs = 120_000
const pauseMin = 2_000
const pauseMax = 9_000

/** Pure synchronous gate. Use the current confirmed category and system idle duration,
 * never a simulated activity timer. No history, delayed jobs or pending scenes. */
export function createAmbientContextCue() {
  let current:ForegroundId | null = null
  let since = 0, sampled = -Infinity, lastActivity = -Infinity, blockedThrough = -Infinity

  function reset() {
    current = null
    sampled = lastActivity = -Infinity
  }

  function interrupt(now:number) {
    reset()
    if (Number.isFinite(now)) blockedThrough = Math.max(blockedThrough, now + cooldownMs)
  }

  function sample(s:AmbientSample):ForegroundId | null {
    const {now,idleMs,cue} = s
    if (s.enabled !== true || s.hidden || s.quiet || s.fullscreen ||
        !Number.isFinite(now) || now < 0 || idleMs === null ||
        !Number.isFinite(idleMs) || idleMs < 0 || idleMs > pauseMax ||
        !categories.has(cue as ForegroundId)) {
      reset()
      return null
    }

    // A sleeping or suspended app must observe a new stretch of activity.
    const activity = now - idleMs
    if (cue !== current || now < sampled || now - sampled > pauseMax || activity - lastActivity > pauseMax) {
      current = cue as ForegroundId
      since = now
    }
    sampled = now
    lastActivity = activity
    if (now - since < stableMs || idleMs < pauseMin) return null

    // If a higher-priority scene won this pause, wait for new real activity.
    // Compare input time, not sample time: a pause cannot spill past cooldown.
    if (s.busy || s.typing) {
      blockedThrough = Math.max(blockedThrough, now)
      return null
    }
    if (activity <= blockedThrough) return null
    interrupt(now)
    return cue as ForegroundId
  }

  return {sample, interrupt, reset}
}

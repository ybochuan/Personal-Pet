<script setup lang="ts">
import {onMounted, onUnmounted, ref, watch} from 'vue'
import {
  assertLocalRoleSheet, localRoleFrame, localRoleLayout, localRoleStage, type LocalRolePack,
} from './local-role-pack'
import {classifyLocalRoleCue, drawLocalRoleAccent, sampleLocalRoleMotion} from './local-role-motion'

const props = defineProps<{
  pack: LocalRolePack
  cue: string
  serial?: number
  paused?: boolean
  quiet?: boolean
  reducedMotion?: boolean
  eco?: boolean
}>()
const emit = defineEmits<{finished:[cue:string]; error:[]}>()
const node = ref<HTMLCanvasElement>()
const media = window.matchMedia('(prefers-reduced-motion: reduce)')
const {size, footX, footY} = localRoleStage
let context:CanvasRenderingContext2D|null = null
let layout:ReturnType<typeof localRoleLayout>|null = null
let timer:number|undefined
let started = 0
let done = false

function stop() {
  window.clearTimeout(timer)
  timer = undefined
}

function paint() {
  stop()
  const ctx = context
  if (!ctx || !layout || document.hidden || props.paused) return
  const {manifest, image} = props.pack
  const still = props.quiet || props.reducedMotion || media.matches
  const now = performance.now()
  const ms = still ? 0 : now - started
  let cue = done || props.quiet ? 'idle' as const : classifyLocalRoleCue({pose:props.cue})
  let clip = manifest.clips[cue]
  let sprite = localRoleFrame(manifest,cue,ms)
  let motion = sampleLocalRoleMotion(cue,ms,{reducedMotion:still})

  // An authored clip owns its timing. Missing cues borrow idle frames and use
  // the independent response track, even when idle itself is a still image.
  const ended = clip ? sprite.ended : !motion.loop && ms >= motion.durationMs
  if (!still && cue !== 'idle' && ended) {
    done = true
    started = now
    emit('finished',cue)
    cue = 'idle'
    clip = manifest.clips.idle
    sprite = localRoleFrame(manifest,cue,0)
    motion = sampleLocalRoleMotion(cue,0)
  }
  const authored = clip && clip.count > 1 ? clip : undefined
  const {x,y,width,height} = layout
  ctx.clearRect(0,0,size,size)
  ctx.save()
  try {
    if (!authored) {
      ctx.translate(footX+motion.x*width,footY+motion.y*height)
      ctx.rotate(motion.rotate*Math.PI/180)
      ctx.scale(motion.scale,motion.scale)
      ctx.translate(-footX,-footY)
    }
    ctx.translate(x,y)
    ctx.drawImage(image,sprite.x,sprite.y,manifest.frameWidth,manifest.frameHeight,0,0,width,height)
    if (!authored) drawLocalRoleAccent(ctx,motion.accent,width,height)
  } catch {
    layout = null
    emit('error')
    return
  } finally {
    ctx.restore()
  }
  if (still || (cue === 'idle' && sprite.ended)) return
  // One pending callback, no catch-up loop or display-refresh polling.
  const fps = authored?.fps ?? (cue === 'idle' || cue === 'sleep' ? 12 : 30)
  timer = window.setTimeout(paint,Math.ceil(1000/(props.eco ? Math.min(fps,12) : fps)))
}

function restart() {
  stop()
  const {manifest,image} = props.pack
  try {
    assertLocalRoleSheet(manifest,'naturalWidth' in image ? image.naturalWidth : image.width,
      'naturalHeight' in image ? image.naturalHeight : image.height)
  } catch {
    layout = null
    context?.clearRect(0,0,size,size)
    emit('error')
    return
  }
  layout = localRoleLayout(manifest)
  done = false
  started = performance.now()
  paint()
}

onMounted(() => {
  const canvas = node.value!
  canvas.width = canvas.height = Math.round(size * Math.max(1,Math.min(2,window.devicePixelRatio || 1)))
  context = canvas.getContext('2d')
  if (!context) { emit('error'); return }
  context.scale(canvas.width/size,canvas.height/size)
  document.addEventListener('visibilitychange',paint)
  media.addEventListener('change',paint)
  restart()
})
watch(() => [props.pack,props.cue,props.serial],restart)
watch(() => [props.paused,props.quiet,props.reducedMotion,props.eco],paint)
onUnmounted(() => {
  stop()
  document.removeEventListener('visibilitychange',paint)
  media.removeEventListener('change',paint)
  context = null
})
</script>

<template>
  <canvas ref="node" class="local-role-art" :data-local-role-cue="cue" aria-hidden="true"></canvas>
</template>

<style scoped>
.local-role-art { display:block; position:absolute; inset:0; width:100%; height:100%; pointer-events:none }
</style>

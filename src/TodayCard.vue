<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref,shallowRef,watch} from 'vue'
import {
  canSnooze,doneToday,openTasks,rankedTasks,reminderAt,taskStatus,TaskInputError,
  type TaskAction,type TaskList,type TodayStorage
} from './today-tasks'

const props=withDefaults(defineProps<{
  storage?:TodayStorage
  remindersEnabled?:boolean
  externalScheduler?:boolean
  muted?:boolean
  weather?:string
  calendar?:readonly string[]
}>(),{remindersEnabled:false,muted:false})
const emit=defineEmits<{remind:[]; taskAction:[kind:'add'|'complete'|'snooze']}>()

let store=openTasks(props.storage),timer=0,mounted=false,suspended=false
const state=shallowRef<TaskList>(),now=ref(Date.now())
const title=ref(''),date=ref(''),time=ref(''),message=ref('')
const unavailable=ref(false),expanded=ref(false)
const enabled=computed(()=>props.remindersEnabled&&!props.muted)
const count=computed(()=>state.value?.tasks.length??0)
const done=computed(()=>state.value?doneToday(state.value,now.value):0)
const rows=computed(()=>state.value?rankedTasks(state.value,expanded.value?Infinity:3):[])
watch(date,d=>{if(!d)time.value=''})

function refresh(){
  if(!mounted)return
  window.clearTimeout(timer)
  if(suspended||document.hidden)return
  now.value=Date.now()
  let remind=false
  try{
    const result=store.apply({type:'check',enabled:props.remindersEnabled&&!props.externalScheduler,muted:props.muted},now.value)
    state.value=result.state
    if(count.value<=3)expanded.value=false
    unavailable.value=false
    remind=result.remind
  }catch{
    unavailable.value=true
    return
  }
  // One visible timer. Re-read wall time after sleep, resume or a clock change.
  let delay=60000
  if(enabled.value&&!props.externalScheduler)for(const task of state.value.tasks){
    const at=reminderAt(task)
    if(at!==undefined)delay=Math.min(delay,Math.max(1,at-now.value))
  }
  timer=window.setTimeout(refresh,delay)
  if(remind)emit('remind')
}
function edit(action:Exclude<TaskAction,{type:'check'}>){
  if(unavailable.value||suspended||document.hidden)return false
  if(action.type==='snooze'&&!enabled.value)return false
  try{
    const {changed}=store.apply(action,Date.now())
    if(!changed)return false
    emit('taskAction',action.type)
    message.value=''
  }catch(e){
    if(e instanceof TaskInputError)message.value=e.message
    else {unavailable.value=true;window.clearTimeout(timer)}
    return false
  }
  refresh()
  return true
}
function add(){
  if(edit({type:'add',title:title.value,date:date.value,time:time.value})){
    title.value='';date.value='';time.value=''
  }
}
watch([()=>props.storage,()=>props.remindersEnabled,()=>props.muted],([storage],[before])=>{
  if(storage!==before){
    store=openTasks(storage);state.value=undefined;expanded.value=false
    title.value='';date.value='';time.value='';message.value=''
  }
  refresh()
})
function pause(){suspended=true;window.clearTimeout(timer)}
function resume(){suspended=false;refresh()}
onMounted(()=>{
  mounted=true
  window.addEventListener('focus',refresh)
  window.addEventListener('storage',refresh)
  window.addEventListener('pagehide',pause)
  window.addEventListener('pageshow',resume)
  document.addEventListener('visibilitychange',refresh)
  refresh()
})
onUnmounted(()=>{
  mounted=false
  window.clearTimeout(timer)
  window.removeEventListener('focus',refresh)
  window.removeEventListener('storage',refresh)
  window.removeEventListener('pagehide',pause)
  window.removeEventListener('pageshow',resume)
  document.removeEventListener('visibilitychange',refresh)
})
</script>

<template>
<section class="today-card" aria-label="今日卡">
  <div class="heading">
    <h3>今天</h3>
    <span v-if="done&&!unavailable">已完成 {{done}} 项</span>
  </div>
  <div v-if="weather||$slots.weather" class="weather"><slot name="weather">{{weather}}</slot></div>
  <h4 class="tasks-heading">待办</h4>
  <div v-if="unavailable" class="issue" role="alert">
    本机待办暂时无法读写，已暂停提醒。<button type="button" @click="refresh">重试</button>
  </div>
  <template v-else-if="state">
    <ul v-if="count" aria-label="待办">
      <li v-for="task in rows" :key="task.id">
        <div class="entry"><b>{{task.title}}</b><small>{{taskStatus(task,now)}}</small></div>
        <button v-if="enabled&&canSnooze(task,now)" type="button" @click="edit({type:'snooze',id:task.id})">10 分钟后再提醒</button>
        <button type="button" :aria-label="'完成：'+task.title" @click="edit({type:'complete',id:task.id})">完成</button>
      </li>
    </ul>
    <div v-else class="empty" role="status">{{done?'待办都完成了，歇一会儿吧。':'暂无待办。'}}</div>
    <button v-if="count>3" class="more" type="button" :aria-expanded="expanded" @click="expanded=!expanded">
      {{expanded?'只看前三项':'查看全部 '+count+' 项'}}
    </button>
  </template>
  <form autocomplete="off" @submit.prevent="add">
    <input v-model="title" type="text" maxlength="120" aria-label="待办标题" placeholder="记一件事" :disabled="unavailable">
    <label>日期<input v-model="date" type="date" :disabled="unavailable"></label>
    <label>时间<input v-model="time" type="time" :disabled="!date||unavailable"></label>
    <button type="submit" :disabled="unavailable||!title.trim()">添加</button>
  </form>
  <div v-if="message" role="alert" class="issue">{{message}}</div>
  <div v-if="calendar?.length||$slots.calendar" class="agenda" aria-label="今日日程">
    <slot name="calendar"><div v-for="(line,i) in calendar" :key="i">{{line}}</div></slot>
  </div>
  <small>{{storage?'保存在本机':'仅本次，关闭后不保留'}} · 日期和时间可选 · {{!remindersEnabled?'到点提醒未开启':muted?'提醒已暂停':'仅设定具体时刻才提醒'}}。完成后只保留当天计数。</small>
</section>
</template>

<style scoped>
.today-card{display:grid;gap:9px;margin:0;padding:14px;border:1px solid var(--line,#e4e9e4);border-radius:16px;background:rgba(98,152,137,.045);font-size:13px;overflow-wrap:anywhere;min-width:0;grid-template-columns:minmax(0,1fr)}
.heading,li,form,.issue,label{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
h3{font-size:16px;margin:0}.weather{width:100%;min-width:0}.agenda{display:grid;gap:4px;line-height:1.5}.tasks-heading{font-size:13px;margin:5px 0 0;padding-top:10px;border-top:1px solid var(--line,#e4e9e4)}
small,.heading span,.empty,label{color:var(--sub,#69756f);font-size:12px}
ul{margin:0;padding:0;list-style:none}li{padding:7px 0;border-top:1px solid var(--line,#e4e9e4)}
.entry{display:grid;gap:3px;flex:1 1 135px;min-width:0}.entry b{font-weight:600}
button,input{max-width:100%;color:inherit;font:inherit;border-radius:9px;padding:6px 9px}
button{background:rgba(98,152,137,.12);font-size:12px;border:0;cursor:pointer}button:disabled{opacity:.5;cursor:default}
.more{justify-self:start;background:transparent}
input{min-width:0;border:1px solid #cbdad1;background:var(--paper,#fffefa)}
input[type=text]{flex:1 1 170px}label{gap:4px}label input{color:var(--green,#255949)}
button[type=submit]{background:var(--green,#255949);color:#fff}.issue{color:#934524}
@media(max-width:540px){input[type=text]{flex-basis:100%}.weather{margin-left:0}label{flex:1 1 130px}}
</style>

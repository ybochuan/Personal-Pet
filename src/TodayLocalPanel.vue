<script setup lang="ts">
import {onBeforeUnmount,ref} from 'vue'
import TodayCard from './TodayCard.vue'
import WeatherTheatrePanel from './WeatherTheatrePanel.vue'
import LiveWeatherPanel from './LiveWeatherPanel.vue'
import {useLiveWeather,type LiveWeather} from './use-live-weather'
import {MAX_ICS_BYTES,previewCalendarFile} from './local-calendar'
const props=defineProps<{muted:boolean;taskStorage?:Pick<Storage,'getItem'|'setItem'>;liveWeather?:LiveWeather}>()
const emit=defineEmits<{weatherPlay:[code:number|string,night:boolean]}>()
const liveWeather=props.liveWeather??useLiveWeather()
const reminders=ref(false), notice=ref(false)
const preview=ref<Awaited<ReturnType<typeof previewCalendarFile>>>()
const busy=ref(false),error=ref(false)
let epoch=0
function clearCalendar(){++epoch;preview.value=undefined;busy.value=false;error.value=false}
async function pick(e:Event){
 const input=e.currentTarget as HTMLInputElement
 const file=input.files?.item(0);input.value=''
 if(!file)return
 clearCalendar();const token=epoch
 if(file.size>MAX_ICS_BYTES){error.value=true;return}
 busy.value=true
 try{
  const result=await previewCalendarFile(file,{nowMs:Date.now(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone})
  if(token===epoch)preview.value=result
 }catch{if(token===epoch)error.value=true}
 finally{if(token===epoch)busy.value=false}
}
onBeforeUnmount(clearCalendar)
</script>

<template>
<section data-today-panel class="today-local">
 <TodayCard :storage="taskStorage" :reminders-enabled="reminders" :muted="muted" @remind="notice=true">
  <template #weather>
   <LiveWeatherPanel :state="liveWeather" :muted="muted" />
   <WeatherTheatrePanel :muted="muted" @play="(code,night)=>emit('weatherPlay',code,night)" />

  </template>
  <template #calendar>
   <details class="calendar-details"><summary>导入本地日历</summary>
   <label class="today-local__file">导入本地 .ics <input type="file" accept=".ics,text/calendar" data-ics-file @change="pick" /></label>
   <button v-if="preview||busy||error" data-ics-clear type="button" @click="clearCalendar">清空预览</button>
   <p v-if="busy" role="status">正在读取…</p>
   <p v-if="error" role="alert">无法导入此日历。请检查文件格式及大小。</p>
   <ol v-if="preview?.events.length"><li v-for="(event,i) in preview.events" :key="i">{{event.localDate}} {{event.localTime ?? '全天'}} · {{event.title}}</li></ol>
   <p v-else-if="preview">没有可预览的日程。</p>
   <p v-if="preview?.unsupportedRecurring">该文件含未展开的重复规则。</p>
   <small v-if="preview">仅本次预览，不同步账号、不修改原文件。</small>
   </details>
  </template>
 </TodayCard>
 <label><input v-model="reminders" type="checkbox" /> 设置窗口内提醒</label>
 <p v-if="notice" role="status">Personal Pet：有一项待办到时间了。<button type="button" @click="notice=false">知道了</button></p>
</section>
</template>
<style scoped>
.today-local {margin-block:0 14px;min-inline-size:0;overflow-wrap:anywhere}
.calendar-details {border-top:1px solid var(--line);padding-top:6px}.calendar-details summary{cursor:pointer;display:revert;padding:6px 0;color:var(--green);font-weight:600}.today-local__file {display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.today-local__file input {max-inline-size:100%;min-inline-size:0}
.today-local p {margin-block:6px}
</style>

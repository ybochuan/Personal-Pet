<script setup lang="ts">
import {ref,watch} from 'vue'
import {
 anniversaryScenes,leadOptions,quietAnniversary,readOccasions,saveOccasions,
 type Anniversary,type OccasionSettings
} from './occasion-schedule'
import type {TodayStorage} from './today-tasks'

const props=defineProps<{storage?:TodayStorage}>()
const emit=defineEmits<{change:[]}>()
const settings=ref<OccasionSettings>()
const draft=ref<Anniversary>(),deleting=ref<number>(),error=ref('')

function load(){
 draft.value=undefined;deleting.value=undefined;error.value=''
 try{settings.value=props.storage&&readOccasions(props.storage)}
 catch{settings.value=undefined}
}
watch(()=>props.storage,load,{immediate:true})

function save(value:OccasionSettings){
 if(!props.storage)return false
 try{
  settings.value=saveOccasions(props.storage,value)
  error.value=''
  emit('change')
  return true
 }catch{
  try{settings.value=readOccasions(props.storage)}catch{settings.value=undefined}
  error.value='未能保存。请检查日期和本机存储后重试。'
  return false
 }
}
function edit(item?:Anniversary){
 if(!settings.value)return
 deleting.value=undefined
 draft.value=item?{...item,leadDays:[...item.leadDays]}:{
  id:settings.value.next,title:'',scene:'anniversary-birthday',date:'',yearly:true,enabled:true,leadDays:[1]
 }
}
function changeScene(){
 if(draft.value&&quietAnniversary(draft.value.scene)){
  draft.value.enabled=false
  draft.value.leadDays=[]
 }
}
function update(item:Anniversary){
 const s=settings.value
 if(!s)return
 const next=item.id===s.next?
  {...s,next:s.next+1,anniversaries:[...s.anniversaries,item]}:
  {...s,anniversaries:s.anniversaries.map(a=>a.id===item.id?item:a)}
 if(save(next))draft.value=undefined
}
function remove(id:number){
 const s=settings.value
 if(s&&save({...s,anniversaries:s.anniversaries.filter(a=>a.id!==id)}))deleting.value=undefined
}
</script>

<template>
<section aria-label="节日与纪念日" class="occasions">
 <div class="row heading">
  <h3 class="settings-group-title">节日与纪念日</h3>
  <label v-if="settings"><input v-model="settings.enabled" type="checkbox" @change="save(settings)">桌面自动播放</label>
 </div>
 <div v-if="!settings" role="alert">本机记录暂时不可用。<button type="button" @click="load">重试</button></div>
 <template v-else>
  <p>仅在本机按当地日期播放，桌面不显示名称。{{settings.enabled?'安静或全屏时暂停。':'目前只在剧场手动预演。'}}</p>
  <div v-if="settings.enabled" class="row" role="group" aria-label="节日预告">
   节日当天播放
   <label v-for="d in leadOptions" :key="d"><input v-model="settings.leadDays" :value="d" type="checkbox" @change="save(settings)">提前 {{d}} 天</label>
  </div>
  <details>
   <summary>我的纪念日 · {{settings.anniversaries.length}}</summary>
   <ul v-if="settings.anniversaries.length" aria-label="本机纪念日">
    <li v-for="item in settings.anniversaries" :key="item.id" class="row">
     <div class="record">
      <strong>{{item.title}}</strong>
      <p>{{item.date}} · {{item.yearly?'每年':'一次'}} · {{anniversaryScenes.find(s=>s.id===item.scene)?.title}} · {{item.enabled?'已启用':'已停用'}}</p>
     </div>
     <template v-if="deleting===item.id">
      <button type="button" @click="remove(item.id)">确认删除</button>
      <button type="button" @click="deleting=undefined">取消</button>
     </template>
     <template v-else-if="!draft">
      <button type="button" @click="edit(item)">编辑</button>
      <button type="button" @click="update({...item,enabled:!item.enabled})">{{item.enabled?'停用':'启用'}}</button>
      <button type="button" @click="deleting=item.id">删除</button>
     </template>
    </li>
   </ul>
   <button v-if="!draft" type="button" @click="edit()">新建纪念日</button>
   <form v-else autocomplete="off" @submit.prevent="update(draft)">
    <div class="fields">
     <label>纪念日名称<input v-model.trim="draft.title" type="text" maxlength="60" required placeholder="仅自己可见"></label>
     <label>纪念日类型<select v-model="draft.scene" @change="changeScene">
      <option v-for="item in anniversaryScenes" :key="item.id" :value="item.id">{{item.title}}</option>
     </select></label>
     <label>公历日期<input v-model="draft.date" type="date" min="1000-01-01" max="9999-12-31" required></label>
     <label>重复<select v-model="draft.yearly"><option :value="true">每年</option><option :value="false">仅一次</option></select></label>
     <label v-if="draft.yearly&&draft.date.endsWith('-02-29')">平年安排<select v-model="draft.leapDay" required>
      <option :value="undefined" disabled>请选择</option>
      <option value="skip">仅闰年播放</option><option value="feb28">2 月 28 日</option><option value="mar1">3 月 1 日</option>
     </select></label>
    </div>
    <div class="row" role="group" aria-label="纪念日预告">
     <label><input v-model="draft.enabled" type="checkbox">此项自动播放</label>
     <template v-if="draft.enabled&&!quietAnniversary(draft.scene)">
      <label v-for="d in leadOptions" :key="d"><input v-model="draft.leadDays" :value="d" type="checkbox">提前 {{d}} 天</label>
     </template>
    </div>
    <p v-if="quietAnniversary(draft.scene)">开启后，当天只安静陪伴，不预告、不播放其他庆祝场景。</p>
    <div class="row">
     <button type="submit" :disabled="!draft.title.trim()||!draft.date||(draft.yearly&&draft.date.endsWith('-02-29')&&!draft.leapDay)">保存</button>
     <button type="button" @click="draft=undefined">取消</button>
    </div>
   </form>
  </details>
  <p v-if="error" role="alert">{{error}}</p>
 </template>
</section>
</template>

<style scoped>
.occasions,form{display:grid;gap:10px;grid-template-columns:minmax(0,1fr);font-size:13px;line-height:1.5}
.row,label{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.heading{justify-content:space-between}
h3,p,ul{margin:0}
p{color:var(--settings-muted)}
summary{cursor:pointer;color:var(--settings-action);font-weight:600;padding-block:4px}
ul{padding:0;list-style:none}
li{border-top:1px solid var(--settings-border);padding-block:8px}
.record{flex:1 1 170px;min-inline-size:0}
.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,155px),1fr));gap:8px}
.fields label{display:grid;min-inline-size:0;gap:4px}
input:not([type=checkbox]),select,button{font:inherit;border:1px solid var(--settings-control-border);border-radius:8px;min-inline-size:0;padding:6px 9px}
input[type=checkbox]{margin:0}
button{background:var(--settings-track);color:var(--settings-text)}
button[type=submit]{color:var(--settings-on-action);background:var(--settings-action)}
</style>

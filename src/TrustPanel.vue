<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {historyLine,trustTiers as tiers} from './trust-history'
import {invoke} from '@tauri-apps/api/core'
const props=defineProps<{snapshot:any;canControl:boolean}>()
const emit=defineEmits<{changed:[];care:[kind:'feed'|'play']}>()
const busy=ref(false),error=ref(''),resetArmed=ref(false),fact=ref(''),topic=ref('rest')
const memory=ref<{available:boolean;suppressed:string[];facts:{id:number;topic:string;text:string}[]}>()
const relation=computed(()=>props.snapshot?.relationship)
const clock=computed(()=>props.snapshot?.clock)
const options=computed(()=>props.snapshot?.options??{decision:false,approach:false,memory:false,crossDay:true})
watch(()=>options.value.memory,on=>{if(!on){memory.value=undefined;fact.value=''}},{flush:'sync'})
const phases:Record<string,string>={calm:'平稳',startled:'刚受惊',early:'在退避',middle:'还在缓一缓',late:'慢慢放松',repair:'恢复熟悉',waiting:'等待稳定相处'}
const topics:Record<string,string>={food:'食物',play:'玩耍',rest:'休息',reading:'阅读',work:'工作'}
async function control(request:Record<string,unknown>,asMemory=false){
 if(!props.canControl||busy.value)return
 busy.value=true;error.value=''
 try{
  const result=await invoke<any>('trust_exchange',{request})
  if(asMemory){memory.value=result;if(request.command&&Object.hasOwn(request.command,'text'))fact.value=''}
  else emit('changed')
 }catch(e){
  if(e==='Timeout'){emit('changed');error.value='回应超时，正在核对状态。请先查看记录再重试。'}
  else error.value=e==='Busy'?'相处记录正忙，请稍后再试。':'本机记录暂不可用，未替你确认保存。'
 }
 finally{busy.value=false}
}
function change(key:string,v:boolean){
 const o={...options.value,[key]:v};void control({action:'setOptions',decision:o.decision,approach:o.approach,memory:o.memory,cross_day:o.crossDay})
}
function mem(command:Record<string,unknown>){void control({action:'memory',command},true)}
</script>

<template>
 <section class="pet-trust" aria-label="亲近度">
  <h3>亲近度</h3>
  <p v-if="relation">{{relation.enabled?(tiers[relation.tier]??'未知档位'):'未开启'}}<template v-if="relation.enabled"> · {{relation.paused?'已锁定':phases[relation.phase]??'平稳'}}</template></p>
  <p>默认关闭。仅记录你和小猫直接相处，不读取按键、网页或窗口内容；窗体让位不计分。安静模式下，在电脑前陪它待着也算相处，不会打扰你。</p>
  <button id="trust-enabled" :disabled="busy||!canControl" :aria-pressed="relation?.enabled===true" @click="control({action:'enable',on:!relation?.enabled})">{{relation?.enabled?'关闭亲近度':'开启亲近度'}}</button>
  <div v-if="snapshot?.clockReview" class="trust-clock">
   <p>系统时间突然跨日，已暂停相处计时。请先核对电脑日期，确认后会按实际间隔结算。</p>
   <button :disabled="busy||!canControl" @click="control({action:'confirmClock'})">日期正确，恢复计时</button>
  </div>
  <template v-if="relation?.enabled">
   <button v-if="!relation.paused" :disabled="busy" @click="emit('care','feed')">喂小猫一口</button>
   <button v-if="!relation.paused" :disabled="busy" @click="emit('care','play')">和小猫玩一次</button>
   <button :disabled="busy" :aria-pressed="relation.paused" @click="control({action:'lock',on:!relation.paused})">{{relation.paused?'继续相处':'锁定当前状态'}}</button>
   <label>受惊敏感度 <select :value="relation.sensitivity??'medium'" :disabled="busy" @change="control({action:'sensitivity',level:($event.target as HTMLSelectElement).value})"><option value="low">低</option><option value="medium">中</option><option value="high">高</option></select></label>
   <label><input type="checkbox" :checked="options.crossDay" :disabled="busy" @change="change('crossDay',($event.target as HTMLInputElement).checked)">跨日记录（连续三天未相处后可能慢慢变冷）</label>
   <div v-if="clock?.prompt" class="trust-clock">
    <p>系统时区已变化。继续按 {{clock.zone}} 记日，还是改用 {{clock.systemZone}}？切换不会重复结算。</p>
    <button :disabled="busy" @click="control({action:'zone',switch:false})">保留当前时区</button>
    <button :disabled="busy" @click="control({action:'zone',switch:true})">下个结算日切换</button>
    <button :disabled="busy" @click="control({action:'zoneDismiss'})">忽略此次变化</button>
   </div>
   <p v-else-if="clock?.pendingZone">日界切换已排定：{{clock.pendingZone}}</p>
   <button v-if="!resetArmed" type="button" :disabled="busy" @click="resetArmed=true">重置亲近度</button>
   <template v-else><p>清除这一段关系及记录？你的话题隐私偏好不会被清掉。</p><button :disabled="busy" @click="resetArmed=false;control({action:'reset',confirm:true})">确认重置</button><button @click="resetArmed=false">取消</button></template>
   <details v-if="relation.recent?.length"><summary>最近相处</summary><ul><li v-for="(x,i) in relation.recent" :key="i">{{historyLine(x)}}</li></ul></details>
  </template>
  <label><input type="checkbox" :checked="options.decision" :disabled="busy" @change="change('decision',($event.target as HTMLInputElement).checked)">允许日常小动作</label>
  <label><input type="checkbox" :checked="options.approach" :disabled="busy||!options.decision" @change="change('approach',($event.target as HTMLInputElement).checked)">允许主动靠近（关闭亲近度后仍可偶尔靠近，不移动窗口）</label>
  <label><input type="checkbox" :checked="options.memory" :disabled="busy" @change="change('memory',($event.target as HTMLInputElement).checked)">允许本机记忆（仅记手动添加的事实）</label>
  <details><summary>管理记忆与不提话题</summary>
   <button :disabled="busy" @click="mem({action:'list'})">读取记录</button>
   <select v-model="topic"><option v-for="(name,key) in topics" :key="key" :value="key">{{name}}</option></select>
   <button :disabled="busy" @click="mem({action:'suppress',topic,suppressed:!(memory?.suppressed??[]).includes(topic)})">{{memory?.suppressed.includes(topic)?'恢复这个话题':'不主动提这个话题'}}</button>
   <template v-if="options.memory">
    <input v-model="fact" maxlength="160" placeholder="你想让猫记住的一句话">
    <button :disabled="!fact.trim()||busy" @click="mem({action:'remember',topic,text:fact})">记住</button>
    <button :disabled="!fact.trim()||busy" @click="mem({action:'search',topic,query:fact})">搜索</button>
   </template>
   <p v-if="memory&&!memory.available">记忆检索不可用，不会主动提及话题。</p>
   <ul v-if="options.memory&&memory?.facts.length"><li v-for="f in memory.facts" :key="f.id">{{topics[f.topic]}} · {{f.text}} <button :disabled="busy" @click="mem({action:'forget',id:f.id})">忘记</button></li></ul>
  </details>
  <p v-if="error" role="alert">{{error}}</p>
 </section>
</template>
<style scoped>
.pet-trust{display:grid;gap:8px;width:100%;margin:12px 0;padding:12px;border:1px solid var(--line);border-radius:8px}
h3,p{margin:0}label{display:block}input:not([type=checkbox]),select{max-width:100%;padding:6px;color:inherit;background:var(--settings-surface,var(--paper));border:1px solid var(--line);border-radius:6px}
details{overflow-wrap:anywhere}button{justify-content:flex-start}
</style>

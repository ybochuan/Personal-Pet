<script setup lang="ts">
import {onUnmounted,ref,shallowRef,watch} from 'vue'
import {approveExcerpt,prepareExcerpt,readExcerpt,excerptFollowUp,type Excerpt,type ExcerptSource,type LocalReply} from './local-excerpt'
import type {DemoEventId} from './kuro-motion'
const props=defineProps<{disabled:boolean}>()
const emit=defineEmits<{react:[cue:DemoEventId]}>()
const source=ref<ExcerptSource>('auto'),text=ref(''),file=shallowRef<File>()
const preview=shallowRef<Excerpt>(),reading=shallowRef<LocalReply>()
const message=ref(''),tip=ref(''),busy=ref(false)
const chooser=ref<HTMLInputElement>();let epoch=0
function invalid(){epoch++;preview.value=undefined;reading.value=undefined;message.value='';tip.value='';busy.value=false}
function erase(){invalid();text.value='';file.value=undefined;if(chooser.value)chooser.value.value=''}
function toggled(e:Event){if(!(e.currentTarget as HTMLDetailsElement).open)erase()}
function choose(e:Event){
 invalid();text.value=''
 const f=(e.target as HTMLInputElement).files?.[0]
 if(f&&!/\.(txt|md|log|csv)$/i.test(f.name)){file.value=undefined;message.value='请选择 .txt、.md、.log 或 .csv 文本。';return}
 file.value=f
}
watch(source,invalid)
watch(()=>props.disabled,stop=>{if(stop)erase()})
onUnmounted(erase)
function typed(e:Event){invalid();file.value=undefined;if(chooser.value)chooser.value.value='';text.value=(e.target as HTMLTextAreaElement).value}
async function makePreview(){
 invalid();if(props.disabled)return
 const ticket=epoch;busy.value=true
 try{
  let data=text.value
  const f=file.value
  if(f)data=await f.slice(0,16384).text()
  if(ticket!==epoch)return
  const p=prepareExcerpt(data,source.value)
  if(!p){message.value='这段为空，或者不是可用的纯文本。';return}
  preview.value=p
 }catch{if(ticket===epoch)message.value='没能打开这段文本，请重选或手动粘贴。'}
 finally{if(ticket===epoch)busy.value=false}
}
function agree(){
 const p=preview.value;if(!p||props.disabled)return
 const out=readExcerpt(p,approveExcerpt(p))
 erase()
 if(out){reading.value=out;emit('react',out.cue)}
}
</script>
<template>
<details class="local-excerpt" @toggle="toggled">
  <summary>让猫看一眼 <span>临时读一段 · 仅本机</span></summary>
  <div class="read-controls">
    <label>场景 <select v-model="source" :disabled="disabled"><option value="auto">让小猫判断</option><option value="code">Codex / 代码</option><option value="web">网页 / 视频</option><option value="document">文件 / 笔记</option></select></label>
    <label>文本片段
      <textarea data-excerpt-input placeholder="手动粘贴一小段，或在下面选一个文本文件" rows="3" maxlength="12000" :value="text" :disabled="disabled" @input="typed"></textarea>
    </label>
    <label>或选择文本文件 <input ref="chooser" data-excerpt-file type="file" accept=".txt,.md,.log,.csv,text/plain" :disabled="disabled" @change="choose"></label>
    <p>不会读取当前网页、后台窗口或剪贴板。最多预览 3200 字符，常见密钥格式会尽量隐藏，但请先自行删去敏感信息。</p>
    <button data-excerpt-preview :disabled="disabled||busy||(!text.trim()&&!file)" @click="makePreview">预览将要读的片段</button>
    <p v-if="message" role="status">{{message}}</p>
  </div>
  <section v-if="preview" class="read-box" aria-label="待确认文本">
    <strong>仅分析下面这段 · {{preview.text.length}} 字符</strong>
    <p v-if="preview.clipped||preview.redacted">只使用截取和遮盖后的内容。</p>
    <pre data-excerpt-reviewed>{{preview.text}}</pre>
    <button data-excerpt-approve :disabled="disabled" @click="agree">同意，只读这一次</button>
    <button data-excerpt-cancel @click="erase">取消并清空</button>
  </section>
  <section v-if="reading" class="read-box" aria-live="polite">
    <div class="read-kicker">我读到了</div>
    <blockquote data-excerpt-quote>{{reading.quote}}</blockquote>
    <p data-excerpt-question>{{reading.question}}</p>
    <button v-for="(h,i) in reading.hints" :key="h" @click="tip=excerptFollowUp(reading,i===1?1:0)">{{h}}</button>
    <button data-excerpt-clear @click="erase">清除此片段</button>
    <p v-if="tip" role="status">{{tip}} 小猫没有替你执行。</p>
  </section>
</details>
</template>
<style scoped>
.local-excerpt{margin-top:12px;border:1px solid rgba(89,145,132,.23);border-radius:14px;padding:0 12px;background:rgba(98,152,137,.045)}
summary{cursor:pointer;font-weight:650;padding:11px 0}summary span{font-size:12px;font-weight:400;margin-left:8px;opacity:.75}
.read-controls{display:grid;gap:7px}.read-controls label{display:block;font-size:13px}
.read-controls p,.read-box p,.read-kicker{font-size:12px;margin:4px 0 6px}
select,textarea,input,button{font:inherit;color:inherit;max-width:100%}
textarea{display:block;width:100%;resize:vertical;box-sizing:border-box;padding:7px;margin-top:4px;border:1px solid rgba(89,145,132,.32);border-radius:8px;background:rgba(245,251,246,.9)}
input[type=file]{margin-top:2px;margin-inline-start:4px;font-size:12px}
button{width:max-content;margin:2px 6px 6px 0;padding:5px 8px;border:1px solid rgba(89,145,132,.32);border-radius:8px;background:rgba(98,152,137,.08);font-size:12px}
.read-box{padding:10px;margin:10px 0;border-radius:9px;background:rgba(98,152,137,.13)}
pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:10em;overflow:auto;font-size:12px}
blockquote{border-left:3px solid var(--accent);margin:4px 0;padding-left:7px;font-size:13px;overflow-wrap:anywhere}
</style>


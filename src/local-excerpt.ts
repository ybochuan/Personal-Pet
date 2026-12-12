import type {DemoEventId} from './kuro-motion'
export type ExcerptSource='auto'|'code'|'web'|'document'
export type Excerpt=Readonly<{text:string;source:ExcerptSource;clipped:boolean;redacted:boolean}>
export type LocalReply=Readonly<{quote:string;question:string;cue:DemoEventId;hints:readonly [string,string]}>
export const LOCAL_EXCERPT_LIMIT=3200
const grants=new WeakMap<object,Excerpt>()
export function prepareExcerpt(raw:string,source:ExcerptSource):Excerpt|null{
 const prefix=raw.slice(0,LOCAL_EXCERPT_LIMIT+12)
 if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(prefix))return null
 const limited=prefix.slice(0,LOCAL_EXCERPT_LIMIT).trim()
 if(!limited)return null
 const text=limited.replace(/(\b(?:api[_-]?key|access[_-]?token|secret|password|passwd)\s*[:=]\s*)[^\s,;]+/gi,'$1[已隐藏]')
  .replace(/\bBearer\s+[a-zA-Z0-9_.~-]{12,}/gi,'Bearer [已隐藏]')
  .replace(/\b(?:sk-[a-zA-Z0-9_-]{13,}|eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{7,}\.[a-zA-Z0-9_-]{7,})\b/g,'[已隐藏]')
 return Object.freeze({text,source,clipped:raw.length>LOCAL_EXCERPT_LIMIT,redacted:text!==limited})
}
export function approveExcerpt(p:Excerpt){const g=Object.freeze({});grants.set(g,p);return g}
export function readExcerpt(p:Excerpt,g:object|null):LocalReply|null{
 if(!g||grants.get(g)!==p)return null
 grants.delete(g)
 const rows=p.text.split(/\r?\n/).map(x=>x.trim()).filter(x=>x.length>=4&&!/^[#*_\-\s]+$|^.*\u005b已隐藏\u005d$/.test(x))
 const primary=(rx?:RegExp)=>(rx?rows.find(x=>rx.test(x)):undefined)??rows[0]??p.text
 const make=(needle:RegExp|undefined,cue:DemoEventId,question:string,hints:readonly [string,string]):LocalReply=>{
  const x=primary(needle)
  return {quote:x.slice(0,104),question,cue,hints}
 }
 const s=p.text
 const failure=/\bFAIL(?:ED)?\b|exit(?: code)?\s*[1-9]|traceback|error:|报错|断言失败|测试失败/i
 const diff=/\bdiff\b|\bpatch\b|重构|差异|补丁|修改了/i
 const compare=/\bvs\.?\b|实测|评测|比较|对比|功耗|噪音|续航/i
 const steps=/第.{1,3}步|步骤|教程|操作流程|安装方法|先.{0,18}然后/i
 const rule=/须|必须|不得|例外|条件|条款|附件/i
 if((p.source==='code'||p.source==='auto')&&failure.test(s))return make(failure,'task.failed','这条看起来是失败线索。先缩小复现范围，还是先核对运行环境？',['只复跑最早失败的一项','核对命令、工作目录和版本'])
 if((p.source==='code'||p.source==='auto')&&diff.test(s))return make(diff,'typing','这里说到了变更。先看影响范围，还是先补一个回归用例？',['圈出变动的入口','挑一个旧行为写断言'])
 if((p.source==='web'||p.source==='auto')&&compare.test(s))return make(compare,'search','这段适合做对比。你更想对齐评测条件，还是先找结论适用的范围？',['先对齐版本、场景和指标','先区分实测和作者判断'])
 if(steps.test(s))return make(steps,'file-opened','它像一段操作说明。想记成步骤，还是先标出容易漏掉的前提？',['按顺序记步骤','列前提、失败信号和恢复办法'])
 if((p.source==='document'||p.source==='auto')&&rule.test(s))return make(rule,'answer-ready','这段像一条规则。先理清适用条件，还是回到原文核对例外？',['先写出谁、何时、做什么','核对原文及版本'])
 return make(undefined,'thinking','这句最值得接着看。你想先压成一句要点，还是把不明确的地方列出来？',['试着用一句话复述','把没交代清楚的地方标出来'])
}



export function excerptFollowUp(r:LocalReply,choice:0|1){
 const sample=r.quote.length>72?r.quote.slice(0,72)+'…':r.quote
 const route:Record<string,readonly [string,string]>={
  'task.failed':['从这一条开始做最小复现：只重跑出错的测试，记下第一条失败和退出码。','把这次命令、目录、依赖版本写成三行，再比较上一次通过的环境。'],
  typing:['先列被改的入口，再核对谁还在调用它。','挑一个不该变的旧行为，让它变成一条回归断言。'],
  search:['把对比项写成「指标、条件、结果」。没说清的条件先留空。','把观察值与作者判断分开，别替原文补一条结论。'],
  'file-opened':['先排出操作顺序，再记每一步该看到什么。','圈出工具、版本或权限的前提，再写出失败时能怎么恢复。'],
  'answer-ready':['把适用对象、条件、要求各写一行。','回到原条款核对生效范围和例外，不把示例当规则。']
 }
 const next=(route[r.cue]??['先用一句话复述它，不补材料没说的结论。','把这段没说清的细节写成一个能核对的问题。'])[choice]
 return '围绕「'+sample+'」：'+next
}


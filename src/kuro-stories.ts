import {demoEventPlans,theatreCues,type DemoEventId,type TheatreCue} from './kuro-motion.ts'
import type {Pose} from './runtime'

type Cue=DemoEventId|TheatreCue['id']
type Step={cue:Cue;ms:number;caption:string}
export type StoryChoice={id:string;label:string;reply:string}
export type KuroStory={id:string;group:string;title:string;steps:readonly Step[];question:string;choices:readonly StoryChoice[]}

// A story can switch from an event prop to a full theatre action, never both.
// Use the same clock as the individual preview so the last gesture isn't cut off.
const isEvent=(cue:Cue):cue is DemoEventId=>Object.hasOwn(demoEventPlans,cue)
export function storyFrame({cue}:Pick<Step,'cue'>){
 if(isEvent(cue)){
  const {pose,ms}=demoEventPlans[cue]
  return {event:cue,theatre:undefined,pose,ms}
 }
 const theatre=theatreCues.find(q=>q.id===cue)!
 const pose:Pose=cue==='pet'||cue==='hunt'||cue==='pounce'||cue==='type'||cue==='stretch'||cue==='wink'||cue==='groom'?cue:'notice'
 return {event:undefined,theatre,pose,ms:theatre.ms}
}
function beat(cue:Cue,caption:string):Step{
 return {cue,caption,ms:storyFrame({cue}).ms}
}
const quiet={id:'quiet',label:'先不打扰',reply:'好，我在旁边。'} as const
const choice=(id:string,label:string,reply:string):StoryChoice=>({id,label,reply})

export const storyGroups=['Codex','B 站','工作与休息'] as const
export const kuroStories=[
 {id:'codex-working',group:'Codex',title:'正在编程',steps:[
  beat('app-switch','咦，这边开工啦？'),beat('typing','哒哒，给你伴个奏。'),beat('thinking','下一步……有主意了！')],
  question:'先看测试，还是比一比改了哪儿？',choices:[
   choice('test','先看测试','先挑一个最容易出错的例子，看看改完能不能过。'),
   choice('diff','先看差异','从改过的那几行往外看，谁还在用它们？'),quiet]},
 {id:'codex-stuck',group:'Codex',title:'测试卡住',steps:[
  beat('task.failed','哎，爪子先停一下。'),beat('curious','从哪一行开始不对劲？')],
  question:'从第一条报错查起，还是看看环境？',choices:[
   choice('error','第一条报错','先对照预期值和实际值。后面那串红字可能是跟着来的。'),
   choice('env','查环境','对照上次能跑通的目录、依赖版本和配置，找一处不同。'),quiet]},
 {id:'codex-done',group:'Codex',title:'改动就绪',steps:[
  beat('answer-ready','先瞧一眼结果。'),beat('task.finished','演到打勾啦，击个掌！')],
  question:'收尾时，先核对结果还是理一理待办？',choices:[
   choice('verify','核对验证','构建通过和实机跑通分开记。没试过的，先留空。'),
   choice('next','整理待办','先挑出现在能做的一件。剩下的注明在等什么。'),quiet]},
 {id:'bili-tutorial',group:'B 站',title:'看教程',steps:[
  beat('site-changed','这一步，慢一点看。'),beat('turnPage','翻一页，留给笔记。')],
  question:'想记操作步骤，还是弄懂一个概念？',choices:[
   choice('steps','记步骤','每一步旁边留一格，写下做对时会看到什么。'),
   choice('idea','记概念','试着用自己的话讲一遍，再举个反例。'),quiet]},
 {id:'bili-review',group:'B 站',title:'看评测',steps:[
  beat('search','先找两组数据。'),beat('look','左边和右边，条件一样吗？')],
  question:'想对比实测，还是看看自己的设备合不合适？',choices:[
   choice('bench','对比实测','先对齐版本、画质和场景，再比数值才公平。'),
   choice('hardware','看设备','同款芯片装进笔记本，功耗和散热也会影响表现。'),quiet]},
 {id:'bili-leisure',group:'B 站',title:'随便逛逛',steps:[
  beat('browse','往下划，再划一下。'),beat('tail','尾巴倒是先看入迷了。')],
  question:'就图一乐，还是留着下次回看？',choices:[
   choice('relax','随便看看','那就只管开心，今天不交笔记。'),
   choice('later','以后回看','记个时间点就好，下次直接跳到喜欢的那段。'),quiet]},
 {id:'lanrag-research',group:'工作与休息',title:'LanRAG 查资料',steps:[
  beat('search','先找关键词。'),beat('answer-ready','这句有出处吗？'),beat('read','回到原文，逐行看。')],
  question:'先核对正文，还是找配套附件？',choices:[
   choice('source','核对正文','对上版本和条款，再看补充说明里有没有例外。'),
   choice('related','找配套附件','先核对附件对应的主件版本。能下载，不一定就要填。'),quiet]},
 {id:'work-break',group:'工作与休息',title:'工作间歇',steps:[
  beat('task.running','进度条慢慢爬……'),beat('stretch','趁这会儿，伸个懒腰。')],
  question:'跟我歇一分钟，还是等它跑完？',choices:[
   choice('break','歇一分钟','手离开键盘，抬头看看远处。我的爪子也歇会儿。'),
   choice('later','等它跑完','行，我先把爪子收好。'),quiet]},
] as const satisfies readonly KuroStory[]

// Hand-picked theatre scenes only. IDs mirror the calendar where available;
// there is no clock, date inference, task mutation, personal data or notification.
export const previewStoryGroups=[...storyGroups,'节日','纪念日','待办'] as const
function preview(group:'节日'|'纪念日'|'待办',id:string,title:string,steps:Step[],question:string,answer:StoryChoice):KuroStory{
 return {group,id,title,steps,question,choices:[answer,quiet]}
}
const holidays=[
 preview('节日','holiday-new-year','元旦',[
  beat('turnPage','把旧年翻过去。'),beat('stretch','新年，先伸个长长的懒腰！')],
  '新一页，想怎么开头？',choice('wish','写个小愿望','小到明天就能试一试的那种，最合适。')),
 preview('节日','holiday-spring-eve','除夕',[
  beat('ears','听，年夜饭要开席了。'),beat('catchFish','年年有鱼，捞到啦！')],
  '这条鱼留到明早好不好？',choice('relax','留到明早','好，我忍住。明早让它来拜年。')),
 preview('节日','holiday-spring','春节',[
  beat('look','昨天那条年鱼呢？'),beat('wink','嘘，它托我来拜年！')],
  '想听小猫的吉祥话吗？',choice('wish','听一句','愿你年年有余，也有大把晒太阳的闲工夫。')),
 preview('节日','holiday-lantern','元宵节',[
  beat('read','灯谜：白白胖胖，肚里黑。'),beat('curious','热水里头打个滚？')],
  '猜猜看，碗里是什么？',choice('guess','芝麻汤圆','猜中啦。咬开之前，先吹一吹。')),
 preview('节日','holiday-longtaitou','龙抬头',[
  beat('groom','先把胡须理整齐。'),beat('ears','龙抬头，小猫竖耳朵。')],
  '看看我精神不精神？',choice('relax','神气得很','那我再挺一会儿，胡须可不能歪。')),
 preview('节日','holiday-qingming','清明',[
  beat('read','一页旧事，慢慢读。'),beat('slowBlink','不急着翻过去。')],
  '就这样坐一会儿吧。',choice('relax','静静坐着','嗯，我在。')),
 preview('节日','holiday-labor','劳动节',[
  beat('stretch','辛苦的爪子，伸一伸。'),beat('groom','洗把脸，换个心情。')],
  '休息时想做点什么？',choice('relax','什么也不做','好呀，发呆也算一件正经事。')),
 preview('节日','holiday-children','儿童节',[
  beat('hunt','假装地上有个小纸团……'),beat('pounce','嘿，扑住了！')],
  '要把纸团滚回来吗？',choice('play','滚回来','这回慢一点，给我的短爪留点面子。')),
 preview('节日','holiday-dragon-boat','端午节',[
  beat('ears','咚，咚，听龙舟鼓。'),beat('pounce','跟着鼓点，划一桨！')],
  '小猫这桨划得齐吗？',choice('play','再喊一声','一、二，嘿哟！端午安康。')),
 preview('节日','holiday-qixi','七夕',[
  beat('look','天河这头，天河那头。'),beat('tail','尾巴也来搭一小段桥。')],
  '要给桥那头捎句话吗？',choice('wish','听听猫的版本','今晚抬头看，我们能看见同一片星星。')),
 preview('节日','holiday-ghost','中元节',[
  beat('slowBlink','把脚步放轻。'),beat('read','慢慢读一段旧时光。')],
  '可以什么都不说。',choice('relax','陪我一会儿','我在这里。')),
 preview('节日','holiday-mid-autumn','中秋节',[
  beat('look','窗子这边，窗子那边。'),beat('slowBlink','月光落在胡须上了。')],
  '月亮像什么？',choice('relax','一只圆盘子','我也这么想。刚好装得下一整晚的月光。')),
 preview('节日','holiday-national','国庆节',[
  beat('turnPage','翻开纸上的旅行。'),beat('look','一边是山，一边是海。')],
  '从哪儿出发？',choice('trip','去海边','那我负责看浪，你负责看着我别踩湿爪子。')),
 preview('节日','holiday-double-ninth','重阳节',[
  beat('stretch','登高之前，活动活动。'),beat('look','站得高，能看得很远。')],
  '在山顶歇一会儿？',choice('relax','吹吹风','这阵风，很像小时候走过的那段路。')),
 preview('节日','holiday-laba','腊八节',[
  beat('curious','腊八粥里有几种豆子？'),beat('groom','数着数着，先洗把脸。')],
  '闻到年味了吗？',choice('relax','有一点了','一碗热粥下肚，年就近了。')),
 preview('节日','holiday-winter-solstice','冬至',[
  beat('stretch','夜有多长？我量一量。'),beat('doze','量到一半……呼……')],
  '是不是把自己量困了？',choice('relax','小睡一会儿','好，长夜正适合一个暖暖的梦。')),
 preview('节日','holiday-valentine','情人节',[
  beat('pet','蹭一下，算是打招呼。'),beat('slowBlink','再送你一个慢眨眼。')],
  '知道猫语里这是什么意思吗？',choice('relax','翻译一下','意思是：和你待在一起，我很放心。')),
 preview('节日','holiday-halloween','万圣夜',[
  beat('hunt','悄悄躲好，准备吓你。'),beat('surprise','呀！谁先吓到谁了？')],
  '刚刚那一下算谁赢？',choice('play','算平手','成交。下次我的尾巴可不能先露出来。')),
 preview('节日','holiday-christmas-eve','平安夜',[
  beat('ears','远处像有铃铛在响。'),beat('slowBlink','轻一点，别惊动夜色。')],
  '听一句晚安吗？',choice('relax','晚安','愿你一觉安稳，醒来有暖光。')),
 preview('节日','holiday-christmas','圣诞节',[
  beat('pounce','扑向想象中的礼物。'),beat('tail','最喜欢的，还是纸箱！')],
  '纸箱可以留给我吗？',choice('play','归你啦','那我可要在里面打个滚。圣诞快乐！')),
]

const anniversaries=[
 preview('纪念日','anniversary-birthday','生日',[
  beat('ears','悄悄听一个愿望。'),beat('slowBlink','闭上眼，不用说出来。'),beat('tail','祝你生日快乐！')],
  '还想听一句祝福吗？',choice('wish','再听一句','愿新一岁，有喜欢的事，也有慢慢做的时间。')),
 preview('纪念日','anniversary-together','相识与结婚',[
  beat('turnPage','翻到故事的开头。'),beat('pet','往你身边靠一点。')],
  '要重温第一面吗？',choice('relax','想一想','那天最先记住的，会不会只是一个小动作？')),
 preview('纪念日','anniversary-family','家人与朋友',[
  beat('look','想念的人，也许在远方。'),beat('pet','先把这份暖意给你。')],
  '想听一句家常的问候吗？',choice('relax','听一句','有空一起吃顿饭吧，慢慢聊。')),
 preview('纪念日','anniversary-pet-home','宠物到家',[
  beat('curious','第一次进门，探探头。'),beat('pounce','鼓起勇气，往前扑。'),beat('pet','后来，这里就是家了。')],
  '还记得刚到家时的模样吗？',choice('relax','记得呀','小心翼翼的第一步，走成了熟门熟路。')),
 preview('纪念日','anniversary-milestone','个人里程碑',[
  beat('read','回头看看来时的路。'),beat('wink','这一段，值得记住。')],
  '给那时的自己留句话？',choice('wish','听听你的','谢谢你，那天又往前走了一小步。')),
 preview('纪念日','anniversary-memorial','追思日',[
  beat('turnPage','轻轻翻过一页。'),beat('slowBlink','给思念留一点时间。')],
  '不用说话。',choice('relax','静静陪我','嗯。')),
 preview('纪念日','anniversary-quiet','自定义安静日',[
  beat('slowBlink','我在。'),beat('read','安静看一会儿书。')],
  '慢慢来。',choice('relax','坐一会儿','好。')),
]

// Label each beat, including when shown outside the preview panel. No choice
// offers to mark complete, reschedule, retry or write to an external source.
const taskBeat=(cue:Cue,text:string)=>beat(cue,'预演 · '+text)
const tasks=[
 preview('待办','todo-created','新建成功',[
  taskBeat('typing','写下一件小事。'),taskBeat('turnPage','给它留一行。')],
  '一条待办怎么写更顺手？',choice('hint','看个例子','把“报告”改成“写报告的开头两句”，更容易动手。')),
 preview('待办','todo-soon','即将到期',[
  taskBeat('look','看看时间。'),taskBeat('ears','听，快到点了。')],
  '开工前，可以先准备什么？',choice('hint','理理思路','把需要的材料放到一起，先找出缺的那一份。')),
 preview('待办','todo-due','到期',[
  taskBeat('ears','耳朵收到信号。'),taskBeat('answer-ready','到点，轻轻提示。')],
  '提醒出现时，先看哪儿？',choice('hint','看看时间','先核对时间和事项。这里是演示，没有更改待办。')),
 preview('待办','todo-batch','多项同时到期',[
  taskBeat('copy','一张，又一张。'),taskBeat('paste','叠起来，提醒一次。')],
  '赶在一起了，怎么排？',choice('hint','先分轻重','先看哪件会让别人等，再挑最紧迫的一件。')),
 preview('待办','todo-overdue','已逾期',[
  taskBeat('turnPage','翻回前一页。'),taskBeat('curious','先看看卡在哪儿。')],
  '过了时间，还能怎么接着做？',choice('hint','拆小一点','先找一个两分钟能做的动作，不必一口气补完。')),
 preview('待办','todo-snoozed','主动延后',[
  taskBeat('slowBlink','先缓一缓。'),taskBeat('doze','我也眯一会儿。')],
  '演到延后时，要留意什么？',choice('relax','看看区别','延后的是提醒，不是截止时间。预演不会设置闹钟。')),
 preview('待办','todo-syncing','正在同步',[
  taskBeat('task.running','等进度条走一走。'),taskBeat('look','还在等回音。')],
  '没收到确认，算完成了吗？',choice('hint','还不能算','对，先等来源确认，别急着再提交一遍。')),
 preview('待办','todo-done','完成成功',[
  taskBeat('answer-ready','先等确认回来。'),taskBeat('task.finished','确认后才打勾。'),taskBeat('wink','这时才庆祝！')],
  '想听一句收尾的话吗？',choice('relax','听一句','事情一件件来，做完一件就值得松口气。')),
 preview('待办','todo-failed','同步失败',[
  taskBeat('task.failed','没同步上，先停。'),taskBeat('read','回头核对状态。')],
  '如果超时了，先做什么？',choice('hint','看处理建议','先看原来的清单，确认改动没有生效再重试。只读清单要回到来源处理。')),
 preview('待办','todo-changed','任务已变更',[
  taskBeat('file-opened','翻开最新的一份。'),taskBeat('look','和旧的对一对。')],
  '发现变更，该看哪一份？',choice('hint','核对来源','以来源里的最新内容为准，别用旧提醒覆盖新安排。')),
]
export const previewStories:readonly KuroStory[]=[...kuroStories,...holidays,...anniversaries,...tasks]

import type {DemoEventId} from './kuro-motion'
type Step={cue:DemoEventId;ms:number;caption:string}
export type StoryChoice={id:string;label:string;reply:string}
export type KuroStory={id:string;group:string;title:string;steps:readonly Step[];question:string;choices:readonly StoryChoice[]}
const quiet={id:'quiet',label:'先不打扰',reply:'好，我就在旁边待会儿。'} as const
export const storyGroups=['Codex','B 站','工作与休息'] as const
export const kuroStories=[
 {id:'codex-working',group:'Codex',title:'正在编程',steps:[
  {cue:'app-switch',ms:820,caption:'抬头看新窗口'},{cue:'typing',ms:1320,caption:'跟着敲两下键盘'},{cue:'thinking',ms:1200,caption:'歪头等结果'}],
  question:'这轮是要先跑测试，还是先看差异？',choices:[{id:'test',label:'先看测试',reply:'先看有没有失败，尤其是这次改到的那块。'}, {id:'diff',label:'先看差异',reply:'先看变更范围，再看哪一段最容易影响旧行为。'},quiet]},
 {id:'codex-stuck',group:'Codex',title:'测试卡住',steps:[
  {cue:'task.failed',ms:1100,caption:'耳朵一抖，停住手'},{cue:'thinking',ms:1220,caption:'歪头想原因'}],
  question:'先看第一条报错，还是先检查环境？',choices:[{id:'error',label:'第一条报错',reply:'先找最早失败的断言，后面一串可能只是连带报错。'}, {id:'env',label:'查环境',reply:'先确认运行目录、依赖版本和测试配置是不是同一套。'},quiet]},
 {id:'codex-done',group:'Codex',title:'改动就绪',steps:[
  {cue:'task.finished',ms:1040,caption:'竖耳庆祝'},{cue:'answer-ready',ms:1140,caption:'转头递上收尾便签'}],
  question:'要先核对验证结果，还是整理剩下的待办？',choices:[{id:'verify',label:'核对验证',reply:'把实跑过的和没跑的分开，别把构建通过当成实机通过。'},{id:'next',label:'整理待办',reply:'可以按现在能做、等环境、等确认，先分成三堆。'},quiet]},
 {id:'bili-tutorial',group:'B 站',title:'看教程',steps:[
  {cue:'site-changed',ms:970,caption:'凑过去看播放页'},{cue:'file-opened',ms:1320,caption:'把笔记本翻开'}],
  question:'这个教程想记成步骤清单，还是先挑关键概念？',choices:[{id:'steps',label:'记步骤',reply:'可以记三列：做什么、看到什么结果、失败时怎么排查。'}, {id:'idea',label:'记概念',reply:'记一个定义、一处容易误解的点、一个能复现的小例子。'},quiet]},
 {id:'bili-review',group:'B 站',title:'看评测',steps:[
  {cue:'search',ms:1050,caption:'左右扫两行资料'},{cue:'thinking',ms:1200,caption:'对着两边想了一会儿'}],
  question:'想对比实测表现，还是先看适不适合你的设备？',choices:[{id:'bench',label:'对比实测',reply:'先确认版本、画质和测试场景相同，再对比数值。'}, {id:'hardware',label:'看设备',reply:'把最低要求和实际体验分开看，笔记本还有功耗与散热差异。'},quiet]},
 {id:'bili-leisure',group:'B 站',title:'随便逛逛',steps:[
  {cue:'site-changed',ms:860,caption:'抬眼看新一条视频'},{cue:'app-switch',ms:1160,caption:'挪个位置，不挡住屏幕'}],
  question:'只是放松一下，还是看到值得稍后再看的内容？',choices:[{id:'relax',label:'随便看看',reply:'好，放松就放松，不用把每一段都变成笔记。'}, {id:'later',label:'以后回看',reply:'记一句你为什么想回看，比囤一长串标题更有用。'},quiet]},
 {id:'lanrag-research',group:'工作与休息',title:'LanRAG 查资料',steps:[
  {cue:'search',ms:980,caption:'顺着几行资料看过去'},{cue:'answer-ready',ms:1220,caption:'听到结果，转身看引用'}],
  question:'当前结论要先核对正文，还是找制度的配套附件？',choices:[{id:'source',label:'核对正文',reply:'先回到确切版本和条款，必要时看补充说明的适用条件。'}, {id:'related',label:'找配套附件',reply:'先核对绑定主件和版本，能下载不表示必填。'},quiet]},
 {id:'work-break',group:'工作与休息',title:'工作间歇',steps:[
  {cue:'task.running',ms:980,caption:'看看进度还在走'},{cue:'thinking',ms:1160,caption:'慢慢眨眼，等你决定'}],
  question:'要不要歇一分钟，还是等这件事跑完再说？',choices:[{id:'break',label:'歇一分钟',reply:'可以。起身伸一下手腕，回来再接着做。'}, {id:'later',label:'等它跑完',reply:'那我不催。结束了再看结果。'},quiet]},
] as const satisfies readonly KuroStory[]


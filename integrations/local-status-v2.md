# Personal Pet · 主动状态 v2（离线候选）

只有应用明确知道结果时才生成一条状态。无需看窗口标题、监控文件、跟踪键盘或读取对话。这个候选只把固定状态转换为已有动作编号和短句。**没有接入桌宠、LanRAG、Codex、VS Code 或任何传输通道。**

## 试一条合成事件

在源码根目录使用 Node.js 22.18 或以上版本，无需安装项目依赖：

```powershell
node --test tests/local-status-v2.test.mjs
node --input-type=module -e "import {encodeStatus,mapStatus} from './integrations/local-status-v2.mjs'; const frame=encodeStatus('lanrag','answer.ready',true); console.log(frame, mapStatus(frame,'lanrag',true))"
```

合成输入：`{"v":2,"source":"lanrag","event":"answer.ready"}`

只返回本地映射：`{ cue: 'answer-ready', line: '回答已就绪。' }`。示例中的 `true` 只为离线演示；真实接入时每次用本机当前的逐来源开关，默认关闭。

## 允许的 10 种组合

| 来源 | 允许状态 | 触发条件 |
| --- | --- | --- |
| `lanrag` | `answer.ready`、`attention.required` | UI 完整呈现一次成功回答，或明确需要查看。流式分块、取消、失败不能当作已答。 |
| `codex`、`vscode` | `task.finished`、`task.failed`、`attention.required` | 发起方已确认任务成功、失败，或有待查看的提示。 |
| `script` | `task.finished`、`task.failed` | 脚本自己报告任务终态。 |

- [编码与映射](local-status-v2.mjs)：`encodeStatus(source, event, enabled)` 只返回固定字符串。`encodeTaskResult(source, exitCode, enabled)` 仅用于已有明确进程结果的任务，安全整数 0 表示成功，非零表示失败；未获取结果则不发。取消不要调用，退出码本身不会传递。
- `mapStatus(frame, pairedSource, enabled)` 只返回不可变的 `{cue, line}`。`pairedSource` 须由接收端独立核实，不能取自帧内 `source`。禁用、撤销、跨来源、未知或不合规输入都返回 `null`，不回显输入。这是接口约束，不是已实现的身份认证。
- `answer.ready` 映射到 `answer-ready`；任务成功、失败各用同名动作。`attention.required` 只复用 `app-switch` 的视线移动动画，提示“请回原应用查看。”不切换窗口、不代为批准、不触发命令。
- [合成样例](local-status-v2.ndjson) 每行一帧。去掉行分隔符后，只认 10 个精确 ASCII 字符串，固定字段顺序 `v/source/event`，版本为数字 2，最多 64 字节。不能在入口先解析再序列化：重排、空白、转义别名、重复键及额外字段全部拒绝。不接受标题、路径、正文、地址、令牌、文档信息、命令或任意备注。不要把这些数据交给编码器。
- [旧版 v1](README.md) 保持不变，`answer-ready` 和 `task.finished + outcome` 是它的旧格式，不得自动降级或交叉解析。v2 不依赖浏览器扩展，不要求桌宠或原应用启动。

## 未来接线条件（本次未实现）

按来源单独启用、可即时撤销。Windows 只考虑本机当前登录用户和会话的最小权限命名管道，拒绝远程客户端，双向核实身份并单独配对来源。同一用户并不代表同一应用。先限长再分配，严格解码；连接超时、断开和撤销均丢弃，不重放、不阻塞原任务。时效、去重、限流、勿扰和隐藏规则需在接收端另验。本次没有管道、端口、后台订阅、文件轮询、持久记录、远程转发或真实桌面验收。

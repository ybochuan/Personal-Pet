# Personal Pet · 外部事件 v1

这组工具回答两个问题：应用可以告诉 Personal Pet 什么？不接触原始内容，能否把信号做对？

**当前可运行的是生产器、校验器和离线测试，尚未连接桌宠。** 桌面预览中的按钮是模拟入口。可选扩展只改变浏览器徽标。没有安装扩展、注册宿主、监听端口或改动 LanRAG、VS Code。

## 先跑一条

在源码根目录运行。只用项目要求的 Node.js，无须另装依赖：

```powershell
node integrations/emit.mjs script task.finished code success
node integrations/emit.mjs lanrag answer-ready docs
node integrations/emit.mjs browser paste text
node --test integrations/integrations.test.mjs
```

每次调用生成一行 JSON，时间取当前 UTC。格式错误时退出码为 2，标准输出为空，标准错误只给固定用法。例如 `node integrations/emit.mjs browser copy text success` 应被拒绝：复制动作没有任务结果。演示参数只能填枚举，不要向命令行传文件路径、真实网址或正文。

```json
{"v":1,"source":"script","event":"task.finished","category":"code","at":"2026-01-01T01:02:26.000Z","outcome":"success"}
```

## 哪些事件可以接收

| 来源 | 允许事件 | 何时发 |
| --- | --- | --- |
| `browser` | `site-changed`、`click`、`copy`、`paste` | 已授权页面的活动信号，不含域名、坐标、选区和剪贴板内容 |
| `lanrag` | `file-opened`、`answer-ready` | 阅读器实际打开，或回答完整呈现一次；不按流式分块发送 |
| `script` | `file-opened`、`task.finished` | 由脚本主动通知；不拦截系统文件操作 |
| `vscode` | `task.finished` | 任务进程结束；不读取命令、目录、输出或工程名 |

- `v` 固定为数字 1；`category` 只能是 `code / docs / pdf / word / text / general`。无法分类选 `general`。分类描述交互场景，不分析粘贴内容。
- `at` 使用 RFC 3339 的 UTC 子集：大写 T 和 Z，允许 1 到 9 位小数秒，不接受时区偏移和闰秒。仅 `task.finished` 可带 `outcome`，值为 `success` 或 `failed`，结果不明时省略。
- [结构定义](event-v1.schema.json) 请开启 date-time 格式校验。[运行时校验](mv3/event-v1.mjs) 的 `parseFrame` 接受去掉传输分隔符后的单行字符串，最多 512 个 UTF-8 字节，拒绝重复键、额外字段和不合规日期。不可直接用普通 JSON 解析替代重复键校验。
- [九条示例](samples.ndjson) 使用固定时间，只用于结构测试。将来在线接收时另验时效。新增字段、来源或事件先协商新版本，不能在 v1 里藏任意字符串。来源名称不是身份凭证。

## 接自己的应用

[adapters.mjs](adapters.mjs) 导出下列函数。它们只生成对象，不执行任务、不读取数据库。其他语言也可按相同结构生成。

```js
import { lanrag, makeEvent, scriptTask, watchVSCodeTasks } from './integrations/adapters.mjs'

const opened = lanrag('file-opened', 'pdf')     // 仅在实际打开后
const ready = lanrag('answer-ready')            // 成功完成一次回答
const openedWord = makeEvent('script', 'file-opened', 'word')
const done = scriptTask(0, 'code')              // 0 成功，非 0 失败，不明传 undefined
```

VS Code 扩展可在用户开启后，把 `watchVSCodeTasks(vscode.tasks, publish)` 返回的对象交给 `context.subscriptions.push(...)`，关闭时调用 `.dispose()`。其中 `publish` 是接收一个已校验对象的本地回调；本例没有外发实现。只订阅 [onDidEndTaskProcess](https://code.visualstudio.com/api/references/vscode-api#tasks)，没有底层进程的任务不会触发。不要再订阅任务结束事件来重复发送。

**LanRAG 推荐接点：** 放在阅读器加载成功、问答终态成功的 UI 回调，随时可以停用。不要从 Core、Host、模型请求或 SQLite 反推用户动作。 Personal Pet 没开、断开或超时，原应用照常返回，不重发历史消息。

## 可选浏览器验证件

[mv3/](mv3/manifest.json) 是独立的 Chrome / Edge Manifest V3 原型，不随桌宠启动或安装。仅在决定验证时，手动在浏览器扩展管理页以开发者模式加载这个子目录；不用时移除即可。

1. 仅匹配两个 HTTPS 示例站点：`example.com` 映射为 docs，`example.org` 映射为 code。静态内容脚本对这两站有页面访问权，未启用动作监听前仅等待扩展指令。禁止无痕窗口和子框架，不申请全站、浏览历史、剪贴板、存储或 Native Messaging 权限。
2. 在示例页面点扩展图标开启，本页徽标显示 ON。单击页面、选字复制，预期分别为 TAP、COPY。若页面收到可信的粘贴事件，徽标显示 PST；不读取粘贴内容，不保证不可编辑区域触发粘贴。再次点图标停止并清空徽标，离页也停止。
3. 只处理可见且聚焦页面的可信动作，跳过已标记敏感控件；同类事件 750 毫秒内合并。页面到扩展仅发送动作名，扩展在本机按来源映射类别，再校验并更新当前页徽标，不记录历史。
4. 此处 `site-changed` 表示用户主动在当前示例页面开启验证，**不跟踪切换标签页、地址栏、全站导航或后台页面**。两域仅作演示，未纳入任何工作站点。自动化测试基于模拟浏览器接口，不代表已在真实浏览器或 Windows 通过验收。

参考：[Chrome 内容脚本](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)、[无痕限制](https://developer.chrome.com/docs/extensions/reference/manifest/incognito)、[扩展徽标](https://developer.chrome.com/docs/extensions/reference/api/action)。

## 下一步：本机单向传输（设计，不是已实现的功能）

1. Rust 在用户开启某项集成时才创建 Windows 本机命名管道。显式配置当前登录会话的最小权限 DACL，拒绝远程客户端，使用首实例保护。不要使用默认 ACL，也不要把创建管道实例的权限授给客户端。客户端核对服务端身份，服务端核对对端用户和会话；同用户内另按授权来源配对，不能只信 JSON 中的 `source`。[Windows 管道权限](https://learn.microsoft.com/en-us/windows/win32/ipc/named-pipe-security-and-access-rights) · [CreateNamedPipe](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-createnamedpipea)
2. 应用信号以 4 字节小端长度加 UTF-8 JSON 传输，正文 1 至 512 字节。先限长再分配，严格解码；若对端超时、断开、过期或授权撤销则丢弃。来源鉴权和版本校验后再限频、去重、应用勿扰规则。只映射本地动作，不执行命令，不接收任意文案，不留事件日志。不启用 HTTP、WebSocket 或云中转。
3. 浏览器另需单独授权的 Native Messaging 宿主。由服务工作线程联络，宿主仅允许确定的扩展 ID，重新校验并限定为 browser，再转发本机管道。示例 CLI 是换行 JSON，不能拿去当原生宿主。[Chrome 宿主协议](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) · [Edge 宿主协议](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/native-messaging)
4. 真机验收顺序：脚本一次成功、一次失败；跨用户、跨会话、伪造来源、超长帧、重复键、失效授权均不触发；关闭 Personal Pet 时不阻塞原任务；再测扩展、LanRAG 和 VS Code。每个来源应能单独关闭。

# Personal Pet 开发约定

适用于整个仓库。默认用中文沟通。用户当前指令优先于这里的工作约定。

## 接手与同步

1. 运行 `git status -sb`、`git remote -v`、`git log -3 --oneline`，核对当前目录、分支及已有改动。阅读 README.md 和 TASK_BACKLOG.md。
2. 与 Dot 协作时先执行 `git fetch origin`。本地 main 干净且落后时用 `git pull --ff-only origin main`。分叉时先比较双方提交，保留未提交工作。不要强制覆盖或批量清理。
3. 选定任务后记录编号、范围、状态与验收条件。只有用户明确要求时才提交、推送或发布。按路径暂存，检查 `git diff --cached --check` 和暂存内容，避免混入本地资料。

## 修改边界

- Vue 入口在 src/App.vue，画布在 src/KuroCanvas.vue。优先复用 src 下的动作、布局与状态模块。窗口行为参考 docs/windows-interactions.zh-CN.md，演出参考 docs/motion-polish.zh-CN.md。
- 原生逻辑在 src-tauri/。保留 lancompanion 内部标识、存储键与已有偏好。涉及版本变更时核对 npm、Cargo、Tauri 配置和锁文件。
- 保持系统输入、前台应用和定位的授权边界。测试使用模拟数据，避免在日志或提交中包含真实输入、位置或密钥。
- 不手改生成物。保留第三方许可，修改依赖时同步锁文件。新增行为补对应测试，修复缺陷先复现。

## 验证与交接

Node.js 22.18+。首次安装或锁文件变更后用 `npm ci`。在仓库根目录运行以下命令。

```powershell
node --test tests/*.test.mjs ambient-qa/*.test.mjs integrations/*.test.mjs
npm run build
git diff --check
git status -sb
```

build 包含类型检查和离线页生成。改动 Windows 原生行为时另跑 `npm run icons`、`cargo test --manifest-path src-tauri/Cargo.toml` 和 `npm run desktop:build`，用本次生成的程序验证。视觉脚本和环境依赖见 README.md。

交接时更新任务清单，写清代码版本、命令、结果和未验项目。区分自动化、网页预览、Windows 实机与发布状态。没有运行的检查保留待验。

## 设置与托盘设计规则

设置页改动先读 [界面设计规范](docs/design-system.zh-CN.md) 和 [可读性回归证据](docs/evidence/settings-readability-2026-12-13.zh-CN.md)。浅色暖白＋焦糖、深色石墨＋琥珀；只改设置范围，不改角色、场景、剧场演出、跟踪权限或窗口几何。Windows 托盘保持原生、可随时恢复互动。明暗两套检查常态、选中、悬停及键盘焦点，不以 Edge 结果代替 WebView2。

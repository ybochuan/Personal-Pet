# Personal Pet

一只陪你工作的 Windows 桌面猫。拖到喜欢的位置，按住左键可以移动；轻点摸头，右键打开小菜单。关闭设置不会带走小猫。桌宠和本地知识库互不依赖。

## 先试这几件事

- **移动鼠标。** 在猫的窗口或预览舞台内移动指针，眼睛先看过来，前爪再推着鼠标走。左、右键分别压下薄荷色、杏色键面，松开后爪尖回弹。停手后爪先收回，鼠标再淡出。窗口外不捕捉鼠标。
- **看场景。** 在设置里预览阅读、钓鱼、应用联动与天气动作。可用安静、省电模式，缩放范围 70%–160%。动作不会改动用户选定的缩放。
- **换外观。** 可切换黑猫、短毛皮肤或预览[本地配色示例](docs/role-packs/README.zh-CN.md)。
- **管理今天。** 本地待办和日历支持在桌宠设置中查看，外部应用的[事件适配示例](integrations/README.md)不是默认运行的连接服务。

## 数据流与权限

Windows 版的前台应用联动、图标读取、按键节奏与固定快捷键反馈需要单独启用。按键练习区和系统级按键活动不同：练习区可响应这个输入区内的具体按键，系统级反馈不把连续字符送到界面。鼠标动画仅使用当前窗口内最新的相对位置及左右键状态，不保存鼠标轨迹，不替你点击其他程序。

天气可手选城市或按需定位。查询城市和预报会请求 [Open-Meteo](https://open-meteo.com/)，附近定位按 0.1° 截取坐标再查询；不使用天气服务时无须提供位置。小剧场中的示范动作本身不是对外部网站、日历或第三方账号的访问授权。

## 从源码运行

使用 Node.js 22.18+。Windows 原生构建还需要 Rust MSVC、Visual Studio C++ 工具、Windows SDK 和 WebView2，详见 [Tauri Windows 准备说明](https://v2.tauri.app/start/prerequisites/)。

```powershell
npm ci
npm test
node --test ambient-qa/*.test.mjs integrations/*.test.mjs
npm run build
```

网页开发用 `npm run dev`；`npm run build` 同时生成 `dist/` 和可直接打开的 `Personal Pet.html`。网页可试动作，不能验证 Windows 托盘、系统联动或原生定位授权。

```powershell
npm run desktop
# 或仅生成 Windows Release 可执行文件，不制作安装器：
npm run desktop:build
```

原生命令先由 Tauri CLI 根据 `app-icon.svg` 生成所需图标。默认输出为 `src-tauri/target/release/lancompanion.exe`；若设置了 `CARGO_TARGET_DIR` 则路径随之改变。为保持既有用户的偏好、位置及集成兼容，包名、程序内部标识和存储键不随界面更名迁移。

可选的自动化视觉检查需要 Windows、Edge 和 Playwright。可在本地安装 `npm install --no-save --package-lock=false playwright`，或设置 `PET_PLAYWRIGHT_ROOT` 指向已安装它的工程目录，然后对构建后的离线页面运行：

```powershell
node scripts/verify-companion-offline.mjs
node scripts/verify-mouse.mjs
```

第二个脚本在 `mouse-proof/` 写入本次桌宠画布和按键检查结果，不截取整张桌面。除非已经单独启动专门的测试进程，否则不要设置 `PET_CDP_PORT`。

## 来源和许可

- `src/vendor/kurocat/` 中的 `spec.js`、`renderer.js` 与 `black.kurocat`、`shorthair.kurocat` 来自 [KuroCat v1.7.3](https://github.com/chanke17/KuroCat/tree/v1.7.3) 的 `homepage/pet/` 与 `skins/`。本项目适配道具显隐、练习按键和鼠标分侧按压等，未引入上游客户端。© 2026 chanke17，[MIT 许可原文](public/third-party/KuroCat-LICENSE.txt)。
- 界面图标来自 [Lucide](public/third-party/Lucide-LICENSE.txt)（ISC，含 Feather MIT 部分）。依赖另见 [Vue](public/third-party/Vue-LICENSE.txt)、[Tauri JS API](public/third-party/Tauri-API-LICENSE.txt) 的许可和各依赖发行包。字体使用系统字体，不分发字体文件。
- `public/characters/inkcat/` 是项目早期原创 SVG 角色资源，`app-icon.svg` 是本项目的独立矢量应用图标。上述第三方许可只适用于相应组件，并非整仓授权。

# Personal Pet 本地配色包 v1

在设置的「KuroCat 皮肤」下打开「本地配色」，选择同目录的 `mist.json`。预览中的「雾青」只在小样显示。点「应用此配色」后才改变当前桌宠；点击原版黑猫或原版短毛即可切回。配色只在本次运行期间有效，不自动读取目录、不联网、不写文件，也不把文件路径或原始内容写入偏好设置。

「取消」、折叠、隐藏设置窗或更换选择都会废弃未确认的小样。选到错误示例 `rejected.json` 时，原来的皮肤不变，也不能继续应用上一份预览。无效包不会被复制到隔离目录；只丢弃待导入内容，不改原文件。若已选数据在双窗传递时不合法，或额外配色无法解析，渲染端回退到原版黑猫。

## 如何改一份自己的配色

复制 `mist.json` 后直接改颜色即可。限制如下：

- 一次选一个 1–4096 字节的 UTF-8 JSON 文件。文件名主干为 1–48 个字母、数字、短横线或下划线，支持中文；不用 Windows 设备名。不接受目录、压缩包或额外资源。文件类型为 application/json 或空。
- 必填且仅允许七个字段：`formatVersion` 为数字 1；`id` 以 `local-` 开头，后面 1–26 个小写字母、数字或短横线，首个字符为字母；`base` 为 `black` 或 `shorthair`；`name` 和 `author` 各 1–24 个字符，字母或数字起头，可含空格、下划线、中点、短横线。
- `license` 为 `personal`（个人自用）、`CC0-1.0`、`CC-BY-4.0` 或 `MIT`。这只是配色作者的声明，不验证权利归属，也不更改底图许可。
- `palette` 必含 `body`。可选 `legs`、`paws`、`earOuter`、`earInner`、`tail`、`tailTip`、`belly`、`stripes`、`whiskers`、`nose`、`crease`。只用 `#RRGGBB` 纯色。未指定部分沿用底图，短毛的原版花纹仍在。
- 不接受重复键、行为规则、台词、路径、链接、脚本、图片、SVG、纹理和自定义几何。原生 .kurocat 全量格式、任意角色包和商店均不在此功能范围内。旧版角色目录 `public/characters` 不作为外部导入入口。

## 素材与验证

只使用 beta2 已有的 KuroCat v1.7.3 两款原版、规格助手和渲染器。项目原始来源记录：`homepage/pet/{spec,renderer}.js`、`skins/{black,shorthair}.kurocat`，渲染器沿用既有 hideDesk 适配。MIT，© 2026 chanke17，见 [完整许可](../../public/third-party/KuroCat-LICENSE.txt)。两个 JSON 示例为本次合成的演示数据，不含第三方图片。错误示例仅含不允许的字段与虚构相对路径，不会读取该路径。

在源码根目录运行 `node --test tests/role-pack.test.mjs`、`npm test`、`npm run typecheck`。Web 与 Windows 双窗验收应分别确认：预览时大猫不变、取消不改变当前选择、应用后两窗同步、切回两款原版、重启不恢复导入包。组件轻量宿主和 Node 物理步测试不能替代 WebView2 像素验收。

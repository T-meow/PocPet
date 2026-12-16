# PocPet Agent Rules

## 语言与生图

- 日常功能先接中文，英文界面可回退中文并保留已有翻译；英文 i18n 仅随 1.9.0 这类大版本统一补充，不为翻译升版本。
- 玩法数值展示使用整数，内部计算与存档保留精度。概率统一格式化，非零的小概率显示「<1%」；消耗倍率改用整数百分比，避免显示长小数或把减免倍率直接取整。
- `gpt-image-2.5-sunburst` 生图／编辑默认 `quality: "medium"`，用户指定优先；正式请求与 dry_run 参数一致，历史质量记录不改。流程见 `docs/美术规范与作图流程.md`。

## 本地测试

- 日常自动检查只有 `npm.cmd test`：TypeScript、存档兼容／往返／恢复、异常处理和入口模块加载。代码改动按需要运行一次；纯文档、文案和样式调整不例行跑全套测试或构建。
- 玩法节奏、数值、界面和视觉效果优先由用户人工检查。默认不新增玩法专项自动化脚本；确需保留的存档或报错检查合并进 `scripts/check.mjs`，不恢复逐功能测试矩阵。
- 打包所需的版本、架构、资源和产物校验也共用 `scripts/check.mjs`，仅在打包／发布流程调用对应模式；不因本地功能修改自动打包。
- 测试服务只使用 `http://127.0.0.1:5173`，统一运行 `npm.cmd run serve:local`（`npm.cmd run dev` 为同一入口）。已有本项目服务时直接复用；占用时先核对进程，禁止自动递增或另开 5174–5179，也不要用 `localhost` 另建存档来源。
- 启动或结束测试时检查 5170–5179；关闭多余服务前核实为本项目进程，不终止其他项目服务。端口被占用必须报错，不能静默换端口。
- 标准版浏览器开发页每次打开或刷新时新建独立内存存档，载入 Git 跟踪的 `docs/test-saves/full-facilities.pocpet.json`。关页或停止开发服务只清理当页内存。仅更新基准时运行 `npm.cmd run save:test:facilities`。说明见 `docs/本地测试与复用存档.md`。
- 开发页和构建预览可能共用来源，禁止测试启动、重置或退出时清除持久存档或恢复副本。仅在用户明确要求时单独清理已确认的开发残档。保护正式站点、原生正式版、外部备份及云存档。

## 旧版 WebView 兼容

- 修改界面前查相关 Git 修复记录，并遵循 `docs/CODEWIKI.md` 的低版本 WebView 规范；不得回退已有的弹窗滚动、确定高度和焦点恢复修复。
- 关键尺寸先用普通宽高、`vh`、实体背景和四边定位；视口高度复用 `--viewport-height`（默认 `100vh`，仅在 `@supports` 中启用 `100dvh`）。禁止把未经能力检测的新单位写入自定义属性，避免计算值失效导致整块界面塌陷。
- `:has()`、`:is()`、container query、`aspect-ratio`、`min/max/clamp()`、flex gap、安全区和模糊效果只能渐进增强；核心布局、按钮和滚动需有旧语法回退。优先用明确的组件 class 表达状态。
- 弹窗明确唯一的主要内容滚动区，flex/grid 子项设置 `min-height: 0`／`min-width: 0`，保留触摸滚动；标题、关闭与提交入口在窄屏、横屏、软键盘和字号放大时可到达。复用 `DialogShell`，探险面板复用单容器及窗口内返回，Android 返回沿用 WebView history；不编辑生成的 WryActivity。
- 新浏览器 API 先检测并提供回退；TypeScript 转译不等于 API polyfill。当前没有已验证的最低 WebView 版本，不因桌面 Chrome 或缩小窗口正常就宣称旧 Android 已兼容。真机画面默认由用户人工验收，截图／Computer Use 仍按当前任务授权执行。

## 文档维护

- README 保留简介、使用入口与许可；`docs/` 只保留 Wiki、架构／格式说明、当前数值表、操作参考和素材规范／来源清单。
- 不新增或保留已完成的实施记录、测试流水账、美术批次日志、未来规划与路线图；长期有效的约束合并到现有参考文档，历史实现从 Git 查阅。
- 不新增或保留含本机绝对路径、个人用户目录等隐私信息的素材清单或开发记录；公开文档仅使用项目相对路径或通用占位符。

## 发布规则

- 明确要求推送、发布或更新时，按授权范围直接完成，不重复确认，不按版本大小、尾号或白名单设限；仅改代码／本地测试不自动推送或发布。
- 正式标签为与 `package.json` 一致的 `v<version>`；GitHub Release 仅上传本地校验通过的 Windows x64 EXE 和 Android arm64 正式签名 APK。签名密钥及密码只留在本机，不上传 GitHub Secrets、源码、日志或附件。
- 推送分支／标签只触发 CI 检查，不在 CI 构建原生包或自动创建 Release。先上传两份本地产物到草稿，再公开 Release；客户端按现有文件名识别更新，不再上传更新清单或其他平台包。
- GitHub 推送成功即反馈；仅在用户明确要求跟进构建或获取产物时等待／轮询 CI。
- 单独部署 GitHub Pages：`pages.yml` 使用 `source=main`，指定推送后的版本与提交，独立执行。正式 Release 公开后自动以 `source=release` 从相同标签构建并部署网页，不依赖原生 CI 产物。Toy 单独构建并更新已有作品，不作为 Release 附件。

## 打包规则

- 版本以 `package.json` 为准，打包前核对并同步 Tauri、Cargo 版本。
- 本地默认仅 Windows x64、Android arm64 测试包；“全量／完整包”同此范围，不随版本变化。32 位仅按明确要求生成；本地不构建 Web、macOS、Linux，也不自动启动 CI。
- 本地顺序：核对版本 → `npm.cmd run check:release` → 备份同名产物 → `npm.cmd run package:win:portable` → `npm.cmd run package:android:arm64` → 核验版本、架构、内嵌资源、APK 签名，记录大小及 SHA-256。
- CI 遵循 `.github/workflows/release.yml`，仅执行存档、版本及两种前端检查；手动触发同样不构建原生包、不公开 Release。额外架构或平台仅按明确要求在对应环境构建，不加入默认 Release。
- Android 包默认使用正式密钥签名，包括本地测试包；统一打包入口显式传入 `--android-signing release`，直接调用平台脚本时显式传入 `-Signing release`。仅在用户明确要求时使用 debug 测试签名；正式签名配置缺失时直接报错，不得自动回退。
- 产物不提交 Git，统一命名为 `release/pocket<version><后缀>`；本地及 CI 使用下表：

| 平台／架构 | 后缀 |
|---|---|
| Windows x64／x86（32 位） | `.exe`／`-win32.exe` |
| Android arm64／ARMv7（`armeabi-v7a`） | `.apk`／`-32bit.apk` |
| Web | `-web.zip` |
| macOS 图形桌面包 | `-mac.dmg` |
| Ubuntu／Linux 图形桌面包 | 优先 `-ubuntu.AppImage`，CI/runner 支持时也保留 `-ubuntu.deb` |

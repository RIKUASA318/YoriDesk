# Windows 构建

在 GitHub Actions 中选择 [Check Windows build](https://github.com/RIKUASA318/YoriDesk/actions/workflows/windows-ui.yml)，点击 **Run workflow** 后选择分支和模式。这两个模式都保留凭据扫描、认证与帧调度测试，不生成安装包，也不触发发布。

| 模式 | 适用场景 | 运行内容 |
| --- | --- | --- |
| `ui`（默认） | 调整弹窗、按钮、布局 | 集成当前源码，检查 Flutter 锁文件，运行 Windows 上的 7 个 Flutter 测试文件 |
| `warm-cache` | 依赖更新后或缓存过期后 | 在界面测试的同时编译原生代码，为后续构建准备依赖缓存 |

需要验证安装、真实桌面交互或发布时，使用完整的 **Build YoriDesk** 工作流。在测试分支手动运行会验证安装和桌面界面。主分支构建通过安装验证后，工作流会生成 Windows 预发布包。只修改本目录或这两个 Windows 工作流不会自动触发发布。

## Windows 与 Mac 同版发布

每个桌面正式版同时更新 Windows 和 Mac，共用 `VERSION` 中的版本号和一条名为 `YoriDesk X.Y.Z` 的 GitHub Release。两个平台分别构建、测试，全部就绪后再将这一条发布设为正式版和 Latest。

1. 核对 Windows 的 `yori-version.txt`、[Mac 构建](../macos/README.md)的应用版本和 `VERSION` 一致。保留 Windows 更新程序使用的 `preview-构建号` 标签、EXE、更新清单、签名、版本信息、许可证及校验文件。
2. 校验 Mac 构建产物，使用正式文件名 `YoriDesk-X.Y.Z-macos-arm64.dmg`，按该文件名生成对应的 `.dmg.sha256` 文件。两端使用同一提交构建时，在 main 上手动运行「Build YoriDesk for Mac」，填写 Windows 预发布标签和 Mac 构建的运行 ID。工作流会比对源码提交、版本和校验值，仅向该预发布记录添加 DMG 及校验文件。两个参数都留空时执行常规 Mac 构建。
3. 在[官网开源说明](../docs/source.html)的源码表格首行添加本次版本，行 ID 使用 `vX.Y.Z`。Windows 和 Mac 分别链接到构建使用的完整提交 SHA。核对两端源码和上游版本，保留历史记录。确认页面上线后再发布。
4. 使用[统一发布模板](release.md.tmpl)填写版本号 `version`、发布标签 `tag` 和两端的说明 `windows_notes`、`mac_notes`。核实系统要求、签名、公证状态和已知限制。下载表仅展示平台、系统与架构、下载。「开源说明」直接定位到当前版本，校验文件保留在 Assets。
5. 更新日志只保留 Windows 和 Mac 两个折叠栏。官网按平台分别展示，同一版本只计一次。用 `python3 -B -m unittest discover -s docs/scripts` 检查同步逻辑。
6. 发布后检查 Latest、列表排序、两端安装包与校验链接、Windows 在线升级及官网两个平台的更新日志。测试构建不进入官网正式版列表。

## 缓存维护

- 建议在 `main` 上预热。其他分支可读取默认分支的缓存，默认分支无法读取测试分支新建的缓存。GitHub 可能回收长期未使用的缓存。
- Flutter SDK 和自定义引擎每次解包前都校验 SHA-256。接口文件与上游提交和工具版本绑定。修改生成方式时递增 `bridge-v1` 的版本号。
- Cargo 使用精确匹配的锁文件、依赖清单、上游提交和工具链配置。写入缓存前清除主程序和虚拟显示模块，确保下次根据当前源码构建。修改原生构建参数或需要废弃旧缓存时递增 `cargo-v1` 的版本号。
- 在仓库根目录执行 `python -B -m unittest ci.test_windows_build` 可验证构建脚本的分支和失败处理，无需安装 Windows 工具链。

## 代码结构

| 改动目标 | 入口 | 如何检查 |
| --- | --- | --- |
| 设备、设置、验证码 | `devices/`、`settings/` | 对应的 Flutter 测试和桌面小窗口测试 |
| 会话及权限 | `session/approval.dart` 负责来访界面，`session/access.rs` 决定是否允许连接 | 分别运行 Flutter 和 Rust 测试，改文案时无需调整授权逻辑 |
| 托盘和更新弹窗 | `branding/tray/windows_menu.rs`、`updater/UpdateDialog.cs` | 测试版安装后运行桌面检查。下载、验签、安装分别在 ReachUpdate、SigstoreVerifier 和 installer 目录 |
| Mac 图像渲染 | `macos/renderer.patch`、`macos/prepare.py` | 打包后在 Apple Silicon 上检查窗口、视频和输入 |
| 官网、教程与更新日志 | `docs/`、`docs/scripts/film/`、`docs/scripts/sync_releases.py` | `python3 -B -m unittest discover -s docs/scripts`。发布页和版本标签由脚本生成 |
| 网页控制、移动布局 | `web/control.js`、`web/pwa/` | `bash web/build.sh --public-demo` 会运行网页、协议和加密视频回环测试 |

桌面构建按 `updater/integrate.py` 中的顺序向干净的上游检出应用补丁，再复制独立模块。Mac 构建在公共层之后应用平台补丁。修改上游入口前先用 `git grep -n '^diff --git ' -- patches macos` 找出涉及该文件的所有补丁。多个补丁可能依次改动同一个文件。新增控件、授权判断和平台行为优先写成独立模块，在入口只保留调用。

### 安装包交互测试

- `ci/desktop/windows_dialogs.py` 仅在一次性的 Windows 测试机上运行。测试用回环地址发送未授权的示例请求，检查允许和拒绝按钮，再点击拒绝。测试结束时关闭直连，截图只保留三天。
- `ci/desktop/mac_feedback.py` 在隔离的 macOS 测试机上连接本地测试画面，从发送鼠标点击到观察到颜色改变计时。每组预热 4 次后取 30 个样本。额外等待 0、50 和 150 毫秒仅模拟响应时间，无法反映真实网络拥堵、远端采集或显示器物理响应。
- 多平台共用的测试消息读写在 `ci/desktop/media.py`，不打包进客户端。

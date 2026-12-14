# YoriDesk · Yori 远程

用手机、平板或电脑的浏览器，远程操作一台已授权的 Windows 电脑。被控电脑需运行 Yori 远程，控制端也可使用 Windows 客户端。项目基于 [RustDesk](https://github.com/rustdesk/rustdesk) 开发，采用 AGPL v3 许可。

**[下载 Windows x64 安装包](https://github.com/RIKUASA318/YoriDesk/releases/latest/download/YoriDesk-Setup.exe)** · **[打开网页控制端](https://rikuasa318.github.io/YoriDesk/web-demo/)** · [23 秒平板演示](https://rikuasa318.github.io/YoriDesk/tablet.html) · [官网](https://rikuasa318.github.io/YoriDesk/) · [更新日志](https://rikuasa318.github.io/YoriDesk/releases.html)

> 从 1.6.10 或更早版本升级时，请手动下载并运行一次 `YoriDesk-Setup.exe` 完成迁移。1.7.0 起支持客户端内更新。

[![YoriDesk 手机和平板网页控制界面](docs/share.png)](https://rikuasa318.github.io/YoriDesk/tablet.html)

## 网页控制与客户端

- [手机和平板](https://rikuasa318.github.io/YoriDesk/web-demo/mobile/#install)可添加到主屏幕。在 iPhone 上用 Safari 打开，点「分享」→「添加到主屏幕」。Android 可用 Chrome 安装。
- 电脑上可直接使用[网页控制](https://rikuasa318.github.io/YoriDesk/web-demo/desktop/)，也可以[下载 Windows 客户端](https://github.com/RIKUASA318/YoriDesk/releases/latest/download/YoriDesk-Setup.exe)。被控 Windows 电脑需要运行 Windows 客户端。
- [Mac 公开测试版](https://rikuasa318.github.io/YoriDesk/mac.html)面向 Apple Silicon（M 系列），目标系统为 macOS 12.3 及以上。仅做本机签名，未获 Apple 公证，Gatekeeper 可能阻止打开。请先查看[安装说明与测试范围](macos/README.md)。

## 第一次连接

1. **被控端**在「开始协助」查看本机设备码，打开「允许远程协助」。
2. **控制端**输入设备码，选择「请求对方允许」或输入验证码。网页端留空验证码即可发送手动请求。
3. **被控端**收到请求时核对来源，点击「允许本次连接」。使用正确的验证码可直接连接。被控端要求两步验证时，请使用 Windows 客户端连接并完成第二步。

使用 RustDesk 公共线路时，在**发起连接的一端**登录。Windows 用户可点击右上角的「登录服务器」，网页用户可选择 GitHub、Google 或 Microsoft，在新窗口授权后返回连接页。普通浏览器登录仅在当前页面有效。从主屏幕打开已安装的手机版可保持登录。共用设备请取消勾选「在此设备上保持登录」。连接自建服务器时，请确保两端使用同一线路。无论使用哪条线路，都需要被控端批准或通过设备验证。

1.8.2 起，新设备自动生成 9 位设备码。升级后原号码保持有效。要把旧码换成 9 位，请在本机联网、没有远程会话时打开「开始协助」，点击「换用 9 位设备码」并确认。换号后请重新分享设备码，更新已有的连接记录。

默认使用临时验证码，每次远控结束后刷新。在「开始协助 → 本设备 → 验证方式」可选择「仅使用自定义验证码」或「临时或自定义验证码」。自定义验证码至少 8 个字符，需包含大写字母、小写字母和数字。它长期有效，请勿分享。

要**修改或删除自定义验证码**，打开「开始协助 → 本设备」，点击「修改自定义验证码」。混合模式下，入口在「复制并分享」下方。也可以展开「验证方式」选择同名操作。确认删除后，设备会切换为仅使用临时验证码。

「复制并分享」只包含设备码和临时码。可以在「设置 → 安全」单独关闭手动请求。设置 PIN 仅用于保护本机设置。

升级前请确保能在被控电脑上操作。旧版「始终允许」授权不再生效，依赖该授权的远程快捷启动也已停用。请先在本机设置自定义验证码，再测试无人值守访问。

[连接指南](https://rikuasa318.github.io/YoriDesk/guide.html) · [常见问题](https://rikuasa318.github.io/YoriDesk/faq.html)

## 常用功能

- **设备管理**：从最近连接或收藏中选择设备，发起远程桌面、仅查看或文件传输。
- **远控会话**：会话栏显示直连或中继、延迟和帧率。点击查看最近 30 秒的往返延迟 P95、延迟波动和视频排队情况。
- **网页控制**：支持多屏切换、远程音频和双向剪贴板。被控电脑仍需运行客户端。网页端结束连接时会清空剪贴板面板中的文字，包括尚未发送的草稿。
- **隐私模式**：在支持此功能的 Windows 被控端，打开「设置 → 安全」。当「远程权限」为「自定义」时，点击其下方带箭头的说明行，可选择是否允许显示器黑屏。开启时本机显示器可能显示「无信号」。在被控电脑上按 Ctrl + P 可恢复显示，远程连接会继续。
- **问题排查**：在「设置 → 关于 → 支持与诊断」导出日志。分享前请检查并遮盖敏感信息。

## 连接卡顿时

在相近时间，用相同画质和分辨率连接同一台电脑，连续滚动同一页内容约 30 秒后比较。网页端通过中继连接，客户端可能直连。桌面静止时帧率低很正常。

- **往返延迟高或波动大**时，先检查双方网络。Windows 直连持续偏慢时，下次重新连接会尝试一次中继。只有近期多次测得中继明显更快，才会在随后一次重连时继续使用它。正在使用的会话不会因此中断，手动指定的线路仍然优先。
- **延迟平稳但排队帧数持续增加**时，先降低帧率或分辨率。网页端将鼠标停在统计信息上，可查看解码队列和解码耗时。

网络往返时间（RTT）只衡量线路延迟，操作响应还受画面采集、编解码和显示影响。P95 表示约 95% 的往返延迟样本不超过这个数值。延迟波动取相邻两次读数相差的毫秒数，再求平均。至少收到 5 个有效样本才显示统计值，连续 6 秒没有有效样本会清空显示。仅凭这些读数无法推算丢包率。

## 源码与构建

YoriDesk 基于 [RustDesk](https://github.com/rustdesk/rustdesk) 开发，默认使用上游公共中继服务，也可配置自定义服务器。

- [Windows 构建流程](.github/workflows/windows.yml) 拉取指定版本的上游源码，通过 [集成脚本](updater/integrate.py) 应用[补丁](patches/)并整合[设备](devices/)、[会话](session/)和[设置](settings/)模块。
- [安装程序](installer/)与[在线更新器](updater/)使用 WPF。更新器通过 Sigstore 离线验证更新清单。
- [网页控制端构建说明](web/README.md) · [官网源码](docs/) · [Pages 部署流程](.github/workflows/pages.yml)。官网图标在部署时从 [branding/](branding/) 复制到站点的 `assets/` 目录。
- [提交和发布前的凭据检查](security/README.md)

本项目采用 [GNU AGPL v3](LICENCE) 许可。

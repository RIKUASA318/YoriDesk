# YoriDesk for Mac 测试版

适用于 Apple Silicon（M 系列）Mac，构建目标为 macOS 12.3 及以上。[1.8.8 Beta 4 公开测试版](https://rikuasa318.github.io/YoriDesk/mac.html)仅做本机签名，未使用 Apple Developer ID 签名，也未经 Apple 公证。macOS 26.7.3 的 Gatekeeper 评估拒绝了这个包，下载后可能无法打开。请保持系统安全设置开启。只需控制其他电脑时，可直接使用[网页控制](https://rikuasa318.github.io/YoriDesk/web-demo/)。

## 安装与使用

1. 从 [GitHub Releases](https://github.com/RIKUASA318/YoriDesk/releases/tag/macos-v1.8.8-beta.4) 下载 DMG 和对应的 .sha256 文件，在下载目录执行 `shasum -a 256 -c YoriDesk-1.8.8-beta.4-macos-arm64.dmg.sha256` 核对完整性。校验失败请勿安装。
2. 打开 DMG，将 YoriDesk 拖到「应用程序」，从该目录启动。首次使用时检查版本、服务器线路和本机设备码。
3. **控制其他设备时**，在右上角登录公共线路，或配置双方使用的自建服务器。输入对方设备码，选择验证码或请求对方确认。仅发起连接时，无需授予本机屏幕录制和辅助功能权限。
4. **允许他人控制此 Mac 时**，在「设置 → 常规」按需开启屏幕录制和辅助功能。输入监控用于传递本机快捷键，可选。系统提示重启时先结束会话，再重新打开应用。临时验证码默认在远控结束后刷新。
5. 测试版使用独立的配置和设备码。测试被控时保持 Mac 登录、唤醒并运行 YoriDesk。更新时手动替换应用，重新检查权限。

## 构建与验收

从 Actions 的 **Build YoriDesk for Mac** 运行测试构建。工作流只提供 DMG 和 SHA-256 校验文件，不向 Windows 更新通道或 GitHub Releases 发布安装包。

源码基于锁定的 RustDesk 提交和仓库中的公共补丁。`prepare.py` 在干净的上游目录执行一次，随后应用 Mac 差异和 Flutter 3.44 对应的锁文件。依赖缓存按平台与工具链隔离。原生库、服务程序和应用包每次重新构建。

[Beta 4 构建](https://github.com/RIKUASA318/YoriDesk/actions/runs/49216358779)通过了 49 项 Flutter 测试和 7 项授权测试。[安装检查](https://github.com/RIKUASA318/YoriDesk/actions/runs/49220708758)在云端 Apple Silicon Mac 上从 DMG 复制应用、启动主窗口，在本机模拟会话中检查连接请求、传输测试视频数据时的心跳及断开后的进程状态。模拟测试未确认画面渲染和真实网络延迟。

以下场景仍需在两台已授权的设备上实测。

- Mac 与 Windows 双向连接、取消、断网重连、变更线路、主动断开。
- 本机批准、错误码拒绝、临时码轮换、自定义验证码和启用两步验证的被控端。
- 屏幕录制与辅助功能分别拒绝、允许、撤销，重新启动后复查。
- Retina 分辨率、多显示器、触控板滚动、Command 快捷键，以及不同网络下的实际帧率与延迟。

# YoriDesk for Mac

适用于 Apple Silicon（M 系列）Mac，构建目标为 macOS 12.3 及以上。[1.8.9 正式版](https://rikuasa318.github.io/YoriDesk/mac.html)仅做本机签名，未使用 Apple Developer ID 签名，也未经 Apple 公证。macOS 26.7.3 的 Gatekeeper 评估拒绝了这个包，下载后可能无法打开。请保持系统安全设置开启。只需控制其他电脑时，可直接使用[网页控制](https://rikuasa318.github.io/YoriDesk/web-demo/)。

## 安装与使用

1. 从 [GitHub Releases](https://github.com/RIKUASA318/YoriDesk/releases/tag/preview-105) 下载 DMG 和对应的 .sha256 文件，在下载目录执行 `shasum -a 256 -c YoriDesk-1.8.9-macos-arm64.dmg.sha256` 核对完整性。校验失败请勿安装。
2. 打开 DMG，将 YoriDesk 拖到「应用程序」，从该目录启动。首次使用时检查版本、服务器线路和本机设备码。
3. **控制其他设备时**，在右上角登录公共线路，或配置双方使用的自建服务器。输入对方设备码，选择验证码或请求对方确认。仅发起连接时，无需授予本机屏幕录制和辅助功能权限。
4. **允许他人控制此 Mac 时**，在「设置 → 常规」按需开启屏幕录制和辅助功能。输入监控用于传递本机快捷键，可选。系统提示重启时先结束会话，再重新打开应用。临时验证码默认在远控结束后刷新。
5. Mac 版使用独立的配置和设备码。作为被控端时保持 Mac 登录、唤醒并运行 YoriDesk。更新时手动替换应用，重新检查权限。

## 构建与验收

从 Actions 的 **Build YoriDesk for Mac** 运行测试构建。工作流只提供 DMG 和 SHA-256 校验文件，不向 Windows 更新通道或 GitHub Releases 发布安装包。

源码基于锁定的 RustDesk 提交和仓库中的公共补丁。`prepare.py` 在干净的上游目录执行一次，随后应用 Mac 差异和 Flutter 3.44 对应的锁文件。依赖缓存按平台与工具链隔离。原生库、服务程序和应用包每次重新构建。

[1.8.9 构建 5](https://github.com/RIKUASA318/YoriDesk/actions/runs/49226752635)包含 Flutter 界面、授权逻辑、窗口启动和安装包视频反馈测试。客户端在渲染组件可用时默认使用纹理渲染。出现画面异常时，可以在「设置 → 画面」切换渲染选项并重新连接。

### Windows 和 Mac 合并发布

同一版本使用一条名为 `YoriDesk X.Y.Z` 的 GitHub Release。保留 Windows 在线更新依赖的 `preview-构建号` 标签、安装程序与签名清单。核对 Mac 构建的版本和哈希后，附加 `YoriDesk-X.Y.Z-macos-arm64.dmg` 和同名的 `.dmg.sha256` 校验文件。下载表链接到该版本的附件。若两端使用不同的源码提交，分别附上源码链接。

官网从发布说明中提取下面两个折叠区的正文，按平台展示。同一条发布只计数一次。发布前运行 `python3 -B -m unittest discover -s docs/scripts`，并用 `python3 -B docs/scripts/sync_releases.py --input releases.json` 检查 GitHub Releases API 格式的本地数据。

```html
<details>
<summary>Windows</summary>

Windows 更新说明

</details>

<details>
<summary>Mac</summary>

Mac 更新说明、签名情况与已知限制

</details>
```

### 延迟测试范围

在[同一台云端 Apple Silicon Mac](https://github.com/RIKUASA318/YoriDesk/actions/runs/49229400265) 上依次运行两个安装包。测试程序回放同一组 Windows 本机响应时间，用 VP9 测试帧显示颜色改变。每组预热 4 次后取 30 个样本。表中是从模拟点击到检测到变色的中位数和第 95 百分位数，单位为毫秒。

| 额外等待 | 1.8.8 构建 4 中位数 / P95 | 1.8.9 构建 5 中位数 / P95 |
| --- | --- | --- |
| 0 | 82.7 / 118.2 | 76.5 / 92.6 |
| 50 | 125.4 / 152.4 | 125.2 / 143.6 |
| 150 | 227.7 / 251.5 | 221.8 / 260.9 |
| 270 | 349.5 / 362.8 | 351.5 / 383.5 |

低等待组的中位数和 P95 有改善，高等待组的 P95 有回退。新版在额外等待 150 毫秒时有一次达到 513 毫秒。测试使用本地回放，包含虚拟机调度与画面采样开销。没有测量真实跨网连接、物理显示器延迟或 Mac 被控端采集性能。

以下场景仍需在两台已授权的设备上实测。

- Mac 与 Windows 双向连接、取消、断网重连、变更线路、主动断开。
- 本机批准、错误码拒绝、临时码轮换、自定义验证码和启用两步验证的被控端。
- 屏幕录制与辅助功能分别拒绝、允许、撤销，重新启动后复查。
- Retina 分辨率、多显示器、触控板滚动、Command 快捷键，以及不同网络下的实际帧率与延迟。

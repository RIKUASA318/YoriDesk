# YoriDesk · Yori 远程

用手机、平板或电脑连接已获授权的远程桌面。可以让对方在电脑前确认一次，也可以为自己的电脑设置长期使用的自定义验证码。

**[Windows 下载](https://github.com/RIKUASA318/YoriDesk/releases/latest/download/YoriDesk-Setup.exe)**　 **[Mac 下载](https://rikuasa318.github.io/YoriDesk/mac.html)**　 **[打开网页控制](https://rikuasa318.github.io/YoriDesk/web-demo/)**

[![从手机和平板使用 Yori 远程，点击查看实际操作演示](docs/share.png)](https://rikuasa318.github.io/YoriDesk/#videos)

| 使用设备 | 从哪里开始 |
| --- | --- |
| Windows 10 / 11 x64 | 安装客户端。在「设置 → 关于」检查更新。 |
| Apple Silicon Mac | [查看系统要求和校验值](https://rikuasa318.github.io/YoriDesk/mac.html)。Mac 版仅做本机签名，未经 Apple 公证，系统可能阻止打开。 |
| Windows 控制附近的安卓手机 | 在「开始协助 → 手机反控」选择「安卓 USB」。用数据线连接，在手机上确认 USB 调试授权。无需蓝牙。[查看步骤](https://rikuasa318.github.io/YoriDesk/iphone.html#android) |
| Windows 控制附近的 iPhone | 选择「iPhone 无线」或「iPhone USB」。无线投屏需同一局域网，键鼠需支持外设模式的蓝牙。iPhone 无需开启开发者模式。[查看配对步骤](https://rikuasa318.github.io/YoriDesk/iphone.html#pair) |
| 手机、平板或电脑浏览器 | [打开网页控制](https://rikuasa318.github.io/YoriDesk/web-demo/)。手机和平板可[添加到主屏幕](https://rikuasa318.github.io/YoriDesk/web-demo/mobile/#install)，支持触摸、触控板和双指缩放。 |

## 第一次连接

1. 在被控电脑打开客户端，开启「允许远程协助」，把设备码私下发给协助者。
2. 协助者用客户端或网页输入设备码。使用 RustDesk 公共线路时，发起连接的一端需要登录。使用自建服务器时，两端选同一条线路。
3. 网页上留空验证码，或在客户端选择「请求对方允许」。被控端核对身份和权限后点击「允许本次连接」。如果收到陌生请求，请拒绝。

也可以用临时验证码连接。被控端开启两步验证时，请用 Windows 客户端完成验证。要更改或删除自定义验证码，在「开始协助 → 本设备 → 验证方式」选择「修改自定义验证码」。自定义验证码请勿分享。

[首次协助视频](https://rikuasa318.github.io/YoriDesk/guide.html#video-connect) · [触屏手势视频](https://rikuasa318.github.io/YoriDesk/guide.html#video-gestures) · [文件传输视频](https://rikuasa318.github.io/YoriDesk/guide.html#video-files) · [常见问题](https://rikuasa318.github.io/YoriDesk/faq.html)

## 开发与发布

YoriDesk 基于 [RustDesk](https://github.com/rustdesk/rustdesk) 开发，按 [GNU AGPL v3](LICENCE) 发布。仓库保留定制模块和补丁，由构建流程拉取指定的上游版本。

[代码结构与 Windows 构建](ci/README.md) · [Mac 构建与验证](macos/README.md) · [Windows 手机反控](phone/README.md) · [网页控制端](web/README.md) · [安全检查](security/README.md) · [Windows 更新日志](https://rikuasa318.github.io/YoriDesk/releases.html#windows) · [Mac 更新日志](https://rikuasa318.github.io/YoriDesk/releases.html#macos)

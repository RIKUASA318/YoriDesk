# YoriDesk · Windows 操作附近的 iPhone

这是 Windows x64 体验版 0.2，iPhone 无需开启开发者模式。电脑通过本地 Wi-Fi 接收 iPhone 的屏幕镜像，通过蓝牙充当一只鼠标。iPhone 使用系统自带的「辅助触控」，不用安装 App，也不用打开手机网页。电脑上的 YoriDesk 1.8.9 可以保持原样。

## 第一次使用

1. 解压体验包，在 Windows 10 版本 2004 或更新版本、Windows 11 上打开 YoriPhone.exe。体验程序未经代码签名。请核对来源，使用普通用户账户运行。可先点右上角「鼠标设置」检查电脑蓝牙，无需下载组件。检测通过表示驱动声明支持外设模式，实际控制还需要手机完成配对。
2. 让两台设备连到同一个可信 Wi-Fi，打开电脑和手机的蓝牙。点「下载组件并开始投屏」。已下载过组件的用户直接点「开始投屏」。如果 Windows 询问 uxplay.exe 的联网权限，仅对可信的专用网络放行即可。
3. 在 iPhone 控制中心点「屏幕镜像」，选中与小窗一致的名称（例如 YoriDesk-ABC），再输入电脑显示的四位数字投屏码。每次会话都会生成新的名称和投屏码。等待超过 3 分钟需要重新开始。
4. 画面出现后，点电脑上的「连接鼠标」。在 iPhone 打开「设置 → 辅助功能 → 触控 → 辅助触控」，开启辅助触控。在同一页的「设备 → 蓝牙设备」中选择窗口里显示的电脑名称，按系统提示配对。
5. 对照窗口提示，确认蓝牙连接的是正在投屏的那部 iPhone，再点「控制鼠标」。建议先在手机主屏幕上试一下移动指针、打开「设置」、滚动列表。画面与蓝牙分别连接，请勿同时配对其他手机。

## 再次连接

想少点一步，可以在小窗的「鼠标设置」勾选「投屏后自动准备蓝牙鼠标」，点「完成」保存。此项默认关闭。开启后，下次仍由你在手机上选择屏幕镜像，收到画面后电脑会自动开始广播鼠标服务，等待已配对手机回连。手机是否自动回连取决于 iOS 和蓝牙驱动。

如果蓝牙服务中断，程序最多尝试恢复广播三次。只要蓝牙连接发生变化，程序就会重新检查设备。确认手机名称后，点「控制鼠标」开始。需要手动重试时，在「鼠标设置」中点「重新连接蓝牙鼠标」，无需结束投屏。

## 怎么用

- 跟着 iPhone 的圆形指针移动。左键点按，按住左键拖动，滚轮滚动。移动采用相对位移，速度可以在小窗的「鼠标设置」中调整，范围为 0.4 到 1.8 倍。默认 1.0 倍。
- 按 Esc 或点鼠标右键，把鼠标交还 Windows。窗口离开前台、调整大小、画面旋转导致尺寸变化或 8 秒没有新画面时也会释放。恢复后需再次点「控制鼠标」。
- 点「停止」或关闭小窗，结束本次接收和鼠标广播。也可在 iPhone 的「屏幕镜像」中停止镜像。蓝牙配对由系统保留，可在手机的蓝牙设置中忽略这台电脑。
- 需要时勾选「置顶」。此版只接收画面，不转发键盘或音频，不支持异地控制、后台解锁和多指手势。部分受保护内容可能黑屏。

## 连接问题

- **组件无法下载**　首次需要从 GitHub 获取第三方 Mirract UxPlay v1.8.5，约 71 MiB。也可将下方链接的原始 ZIP 保持原名放在 YoriPhone.exe 同一目录，不要解压。使用 SHA-256 校验通过后才会启动组件。
- **找不到投屏名称**　检查两台设备能否在同一局域网互访。访客网络、设备隔离、VPN、其他同时运行的投屏接收器或 Windows 防火墙都可能影响发现。不要关闭防火墙。连续 45 秒收不到新画面会结束接收。
- **有画面却无法控制**　需要 Windows 蓝牙适配器及驱动支持低功耗外设模式（BLE Peripheral）和 HID 服务。仅支持连接蓝牙耳机、鼠标不代表电脑可以模拟鼠标。请检查辅助触控是否开启、只配对目标手机，以及小窗中的提示。此时仍可单独使用投屏。
- **本机数据**　程序将校验过的组件包缓存在 %LocalAppData%\YoriDesk\Phone。同一目录的 preferences.json 只保存速度与自动准备鼠标的选择。退出后可删除这个目录清理缓存和偏好。镜像画面在本机处理，本程序不录屏，不通过 YoriDesk 中继转发画面或鼠标操作。

[投屏组件 ZIP](https://github.com/RayrenSX/iPhoneMirror/releases/download/v1.8.5/Mirract-UxPlay-v1.8.5-win-x64.zip) · [上游项目](https://github.com/RayrenSX/iPhoneMirror) · [UxPlay](https://github.com/FDH2/UxPlay) · [Apple 指针设备说明](https://support.apple.com/zh-cn/111775)

组件 SHA-256 为 `046be28e504fc431f38b45bfd4906e3962beafb24e5da53e0cc0f7b9fc90dd2f`。组件作为独立进程使用，许可与修改说明见组件包内 LICENSE 和 SOURCE.md。

## 开发与验证

在 YoriDesk 源码根目录使用 .NET 8 SDK。可移植测试覆盖模拟视频、画面旋转、异常输入、蓝牙报告队列以及接收参数。测试时可在命令末尾追加 `-- --check-receiver "组件 ZIP 的完整路径"`，检查组件校验、独占启动、解压取消和清理。测试不会执行投屏组件。

```sh
dotnet run --project phone/Tests -c Release
dotnet publish phone/Windows -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true -p:DebugType=None -p:DebugSymbols=false -o phone/out
```

可独立启动 phone/out/YoriPhone.exe。使用本分支构建 Windows 桌面端时，可将程序置于 YoriDesk.exe 旁的 phone 子目录，重启后「连接伙伴设备」右侧会出现「iPhone 反控」。已发行的 1.8.9 没有该入口。此体验版不修改正式安装包、更新服务和手机 PWA。

实机验收仍需在 Windows 与 iPhone 上完成。依次验证投屏码错误时无法投屏、仅观看阶段不发送输入、辅助触控配对、左右拖动与滚轮、横竖屏切换、拖动时按 Esc 或切出窗口、停止镜像和断开蓝牙后不再发送操作。

# 官网视频

在仓库根目录运行 `node docs/scripts/film/render.cjs` 重新生成教程和横竖两版宣传片。也可以指定一个或多个片名，如 `node docs/scripts/film/render.cjs gestures pocket`。

- 需要 Node.js、Playwright、Chromium、FFmpeg 和 Noto Sans CJK SC。默认使用 /usr/bin/chromium，其他位置请设置 CHROMIUM。
- `scenes.cjs` 集中管理文字、演示画面、指示位置、缩放和手势。`score.cjs` 在本地合成配乐。画面来自官网预览及 demo 里的测试会话，不能换成含真实用户设备码或验证码的截图。
- 视频带有画面内中文说明，无语音。网页在视频旁提供三语文字步骤。导出文件位于 `docs/media/video/`，用 H.264、AAC 和 faststart。Pages 构建会排除整个 scripts 目录。

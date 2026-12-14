# Windows 构建

在 GitHub Actions 中选择 [Check Windows build](https://github.com/RIKUASA318/YoriDesk/actions/workflows/windows-ui.yml)，点击 **Run workflow** 后选择分支和模式。这两个模式都保留凭据扫描、认证与帧调度测试，不生成安装包，也不触发发布。

| 模式 | 适用场景 | 运行内容 |
| --- | --- | --- |
| `ui`（默认） | 调整弹窗、按钮、布局 | 集成当前源码，检查 Flutter 锁文件，运行 Windows 上的 7 个 Flutter 测试文件 |
| `warm-cache` | 依赖更新后或缓存过期后 | 在界面测试的同时编译原生代码，为后续构建准备依赖缓存 |

需要验证安装、真实桌面交互或发布时，使用完整的 **Build YoriDesk** 工作流。在测试分支手动运行会验证安装和桌面界面。在主分支运行会进入正式安装包验证和发布流程。只修改本目录或这两个 Windows 工作流不会自动触发发布。

## 缓存维护

- 建议在 `main` 上预热。其他分支可读取默认分支的缓存，默认分支无法读取测试分支新建的缓存。GitHub 可能回收长期未使用的缓存。
- Flutter SDK 和自定义引擎每次解包前都校验 SHA-256。接口文件与上游提交和工具版本绑定。修改生成方式时递增 `bridge-v1` 的版本号。
- Cargo 使用精确匹配的锁文件、依赖清单、上游提交和工具链配置。写入缓存前清除主程序和虚拟显示模块，确保下次根据当前源码构建。修改原生构建参数或需要废弃旧缓存时递增 `cargo-v1` 的版本号。
- 在仓库根目录执行 `python -B -m unittest ci.test_windows_build` 可验证构建脚本的分支和失败处理，无需安装 Windows 工具链。

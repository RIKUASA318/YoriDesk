/* Trilingual (zh-cn / ja / en) switcher for the YoriDesk website.
   Mirrors the desktop client branding rule:
   - Simplified Chinese (zh-cn): "Yori 远程"
   - Japanese (ja) & English (en): "YoriDesk"
*/
(function () {
  var STORAGE_KEY = 'yoridesk_lang';
  var SUPPORTED = ['zh-cn', 'ja', 'en'];

  var TEXT = {
    'zh-cn': {
      'films.title': '用手机接手电脑上的工作',
      'films.sub': '从发起连接到保存文件，两段 15 秒的场景演示。',
      'films.guide': '看分步视频教程 →',
      'films.overview': '平板改海报 · 横屏',
      'films.pocket': '手机连电脑 · 竖屏',
      'films.touch': '触摸模式轻点是左键，长按是右键。适应画面时双指滑动滚屏，放大后双指移动画面，右侧滚轮负责滚屏。触控板模式用单指移动鼠标。',
      'films.gestures': '在手机和平板上点击、滚屏与缩放',
      'films.files': '从本机上传文件到远端',
      'films.connect': '让对方手动确认连接',
      'title.index': 'YoriDesk 远程桌面｜Windows、Mac 与网页控制',
      'title.tablet': '用平板远程控制 Windows 电脑，23 秒看懂怎么连 · YoriDesk',
      'tablet.link': '看 23 秒平板演示',
      'tablet.label': '平板远程桌面 · 23 秒演示',
      'tablet.head': '出门只带了平板，',
      'tablet.accent': '怎么用宿舍电脑？',
      'tablet.intro': '音乐会推迟了半小时，海报还在电脑上。用平板浏览器连接那台 Windows 电脑，把开场时间从 19:00 改到 19:30，保存到原处。',
      'tablet.copy': '复制教程链接',
      'tablet.copied': '链接已复制',
      'tablet.caption': '本地演示 · 使用模拟设备和示例海报',
      'tablet.video': '打开 MP4',
      'tablet.prepare': '先在自己的电脑上设置',
      'tablet.setup': '安装 Yori 远程，开启「允许远程协助」，记下设备码。出门前设好专用的自定义验证码，确认电脑开机、联网且不会休眠。',
      'tablet.install': '下载 Windows 10 / 11 x64 客户端',
      'tablet.connect': '在平板或手机上打开网页控制',
      'tablet.verify': '使用 RustDesk 公共线路时，先在发起端登录。输入电脑的设备码和自定义验证码。建议在电脑旁边试连一次，切勿分享自定义验证码。',
      'tablet.use': '轻点操作，长按右键',
      'tablet.touch': '双指张开放大画面。点四格图标可以切换到触控板模式，放大后也能双指滚屏。改好文件后保存并断开连接。',
      'tablet.notice': '只连接自己或已获授权的电脑。被控端要求两步验证时，请改用 Windows 客户端连接。',
      'title.guide': '连接指南 · YoriDesk',
      'mac.link': 'Mac 下载',
      'mac.guide': 'Mac 下载与安装',
      'mac.stable': '正式版',
      'title.mac': 'Mac 正式版下载 · YoriDesk',
      'mac.target': '适用于 M 系列芯片，系统要求为 macOS 12.3 或更高版本。不支持 Intel Mac。',
      'mac.warning': 'macOS 可能会阻止打开',
      'mac.notice': '此包只有本机签名，未使用 Apple Developer ID 签名，也未经 Apple 公证。此版本在 macOS 26.7.3 上未通过 Gatekeeper 评估，请保持系统安全保护开启。',
      'mac.apple': '查看 Apple 安全说明',
      'mac.download': '下载 Mac 正式版',
      'mac.web': '免安装，使用网页控制',
      'mac.check': '校验下载文件',
      'mac.hash': '在下载目录运行以下命令。如果结果与下方 SHA-256 不一致，请勿安装。',
      'mac.checkfile': '下载校验文件',
      'mac.start': '首次使用',
      'mac.install': '核对文件后打开 DMG，把 YoriDesk 拖到「应用程序」。后续版本需手动更新。',
      'mac.out': '控制其他电脑',
      'mac.guest': '输入对方设备码，使用验证码或请求对方确认。使用公共线路时请先登录。仅发起连接无需授予本机屏幕录制或辅助功能权限。',
      'mac.in': '允许他人控制这台 Mac',
      'mac.host': '在「设置 → 常规」中按需授权屏幕录制和辅助功能。保持 Mac 登录、唤醒并运行 YoriDesk。只接受可信来源的请求。',
      'mac.scope': '已在云端 Apple Silicon Mac 验证安装、启动和本机模拟会话中的视频与鼠标反馈。两台实体设备之间的控制、跨网延迟和长期稳定性尚待实测。',
      'mac.tests': '测试记录',
      'mac.release': '发布说明',
      'mac.feedback': '反馈问题',
      'title.faq': '常见问题 · YoriDesk',
      'title.releases': '更新日志 · YoriDesk',
      'brand.name': 'Yori 远程',
      'brand.full': 'Yori 远程',
      'nav.guide': '连接指南',
      'nav.faq': '常见问题',
      'nav.releases': '更新日志',
      'common.home': '返回首页',
      'common.backTop': '回到顶部',
      'common.githubRepo': 'GitHub 仓库',
      'common.allReleases': '在 GitHub 查看全部发布',

      // Index Hero
      'hero.pillLink': '更新日志 →',
      'hero.h1': '远方的电脑，<span class="accent-text">就在眼前。</span>',
      'hero.sub1': '开源免费',
      'hero.sub2': '临时协助或远程办公',
      'hero.sub3': '支持手机和平板网页控制',
      'hero.download': 'Windows 下载',
      'hero.mobile': '安装手机版',
      'hero.mobileNote': '支持 iPhone 和 Android · 添加到主屏幕即可使用',
      'hero.tablet': '添加到主屏幕',
      'hero.tabletNote': '支持 iPad 和 Android 平板 · 适配横竖屏和分屏',
      'hero.webDemo': '网页控制',
      'hero.note': 'Windows 10 / 11 x64 · Apple Silicon Mac · 浏览器免安装',

      'hero.maxFps': '最高 120 FPS',
      'preview.desktop': 'Yori 远程 Windows 客户端的开始协助页，显示本机设备码、临时验证码和最近与收藏设备',
      'preview.mobile': 'Yori 远程手机端的远程控制页，已填入电脑的示例设备码',
      'preview.session': '远程桌面上打开的控制中心，可查看画质、声音与实时连接信息',
      'preview.transfer': 'Windows 文件传输窗口，正在从本地电脑向远程电脑发送 Concert.zip',
      'preview.access': '新的协助请求，显示对方设备、请求权限和本次授权选项',
      'scene.label': '切换产品功能',

      // Index Features & Scroll Theater
      'feat.eyebrow': '产品功能',
      'feat.title': '从日常办公，到远程协助',
      'feat.more': '查看版本说明 →',
      'scene.dot0': '01 画面与声音',
      'scene.dot1': '02 跨设备传文件',
      'scene.dot2': '03 安全授权',
      'scene0.tag': '同步画面与声音',
      'scene0.h3': '流畅操控，像坐在远端电脑前',
      'scene0.li1': '右上角控制中心随时调整画质、真彩模式与多显示器切换',
      'scene0.li2': '弱网连续拥塞时更早调整码率，减少画面积压与延迟',
      'scene0.li3': '支持远端声音同步传输，也可切换为仅观看模式',
      'scene0.li4': '内置显示质量监测，实时查看往返延迟、帧率与编码格式',
      'scene0.link': '查看显示与声音设置 →',
      'scene1.tag': '跨设备传文件',
      'scene1.h3': '文档与素材，双端直观收发',
      'scene1.li1': 'Windows 客户端并排显示本机和远端文件夹',
      'scene1.li2': '先经对方明确授权再访问文件，保护个人隐私',
      'scene1.li3': '无需借助第三方网盘或聊天工具，大文件直达目标文件夹',
      'scene1.li4': '可从设备列表或连接菜单一键发起，与桌面会话互不干扰',
      'scene1.link': '查看文件传输步骤 →',
      'scene2.tag': '决定谁能连接',
      'scene2.h3': '临时协助或无人值守，都由你掌控',
      'scene2.li1': '仅提供设备码时，可由你在本机确认每次连接。',
      'scene2.li2': '临时验证码默认在每次远控结束后刷新。',
      'scene2.li3': '被控端显示连接时长，随时可以断开。',
      'scene2.li4': '在首页设置自定义验证码，供自己长期使用。',
      'scene2.link': '查看验证方式 →',

      // Dark Capability Showcase
      'cap.eyebrow': '核心特性',
      'cap.h2': '按你的使用场景选择连接方式',
      'cap.sub': '查看弱网恢复、验证码、网页控制与客户端更新。',
      'cap.t1': '网络波动时自动调整画质',
      'cap.d1': '开启自动码率后，网络拥堵时会降低码率。直连中断时，可以尝试中继连接。',
      'cap.t2': '按需选择验证方式',
      'cap.d2': '可单独使用临时验证码或自定义验证码，也可同时启用两种。',
      'cap.t3': '浏览器远程控制',
      'cap.d3': '手机、平板和电脑浏览器都能发起连接。触屏设备可切换触摸和触控板模式。',
      'cap.t4': '顺手的 Windows 桌面细节',
      'cap.d4': '当前用户免提权登录自启、防止空闲休眠、简中/英/日三语安装引导，以及安全的自定义安装目录迁移。',
      'cap.t5': 'Windows 安全更新',
      'cap.d5': '下载后核对更新签名和文件内容。有远程会话时，请先断开再安装。',
      'cap.n.k1': '当前线路状态', 'cap.n.v1': '● 自动码率 · 拥塞保护已就绪',
      'cap.n.k2': '连续延迟积压', 'cap.n.v2': '1 秒探针提前回落码率，快速排空队列',
      'cap.n.k3': '长距离高 RTT 启动', 'cap.n.v3': '反馈超过 1 秒时自动转为保守升帧',
      'cap.n.k4': '直连 10054 中断处理', 'cap.n.v4': '弹窗主按钮切换为「中继连接」',
      'cap.n.p1': '中继连接', 'cap.n.p2': '重试直连', 'cap.n.p3': '质量监测面板',
      'cap.a.k1': '临时验证码', 'cap.a.v1': '默认在远控结束后刷新',
      'cap.a.k2': '定时刷新', 'cap.a.v2': '1、12 或 24 小时',
      'cap.a.k3': '自定义验证码', 'cap.a.v3': '长期有效，请勿分享',
      'cap.a.k4': '手动请求', 'cap.a.v4': '可在「设置 → 安全」关闭',
      'cap.a.p4': '+ 添加应用',
      'cap.w.k1': '运行环境', 'cap.w.v1': 'Safari、Chrome 或 Edge',
      'cap.w.k2': '授权方式', 'cap.w.v2': '输入验证码，或请求对方在电脑上允许连接',
      'cap.w.k3': '登录状态', 'cap.w.v3': '安装手机版后可保持登录，普通网页仅本次有效',
      'cap.w.k4': '触屏操作', 'cap.w.v4': '双指缩放与滚屏，长按右键',
      'cap.w.p1': '打开网页控制 →', 'cap.w.p2': '查看使用步骤',
      'cap.win.k1': '登录时启动', 'cap.win.v1': '按当前 Windows 账号独立保存，无需管理员权限',
      'cap.win.k2': '安装语言', 'cap.win.v2': '简体中文 / English / 日本語，卸载沿用安装语言',
      'cap.win.k3': '自定义安装目录', 'cap.win.v3': '支持选择本机 NTFS 目录并校验 ACL 防普通用户篡改',
      'cap.win.k4': '空闲防休眠', 'cap.win.v4': '一键保持待机唤醒，随时接收无人值守连接',
      'cap.u.k1': '发布渠道校验', 'cap.u.v1': '离线验证 Sigstore Fulcio 证书链 + Rekor 日志签名',
      'cap.u.k2': '工作流身份绑定', 'cap.u.v2': '仅接受官方仓库 main 分支 verify.yml 签发的版本',
      'cap.u.k3': '手动检查', 'cap.u.v3': '设置 → 关于 → 检查更新',
      'cap.u.k4': '升级前安全检查', 'cap.u.v4': '确认无活跃远程会话后再启动升级安装程序',

      // 3-Step Quickstart
      'steps.eyebrow': '连接指南',
      'steps.title': '远程连接，<br>只需三步。',
      'steps.sub': '只需在被控电脑上安装客户端。手机、平板或另一台电脑都可以用浏览器发起连接。',
      'steps.more': '阅读完整指南 →',
      'steps.s1.h3': '在被控电脑上准备好设备码',
      'steps.s1.p': '打开被控电脑上的客户端，允许远程协助，记下本机设备码。Mac 用户请先按安装说明授权。',
      'steps.s2.h3': '从浏览器或客户端连接',
      'steps.s2.p': '打开「网页控制」或桌面客户端，输入完整设备码。使用公共线路时，在发起连接的一端登录。',
      'steps.s3.h3': '完成授权后开始操作',
      'steps.s3.p': '用验证码完成验证，或请电脑前的人核对请求后允许本次连接。网页端可留空验证码发送请求。',

      // Security & Trust
      'trust.eyebrow': '安全与透明',
      'trust.title': '连接由你确认，代码公开可查',
      'trust.sub': '在被控电脑管理权限。Windows 在线更新会校验发布签名。',
      'trust.c1.h3': '离线 Sigstore 验签',
      'trust.c1.p': '内置证书链与透明日志验证，不依赖外网校验服务即可确认安装包出自官方 CI。',
      'trust.c2.h3': '仅允许本次连接',
      'trust.c2.p': '手动允许只对当前会话有效。你可以随时断开连接。',
      'trust.c3.h3': 'Windows 安装测试',
      'trust.c3.p': '自动检查全新安装、覆盖升级、自选目录和更换安装位置。',
      'trust.c4.h3': 'GNU AGPL v3 开源',
      'trust.c4.p': '基于 RustDesk 构建，全部补丁、模块与构建工作流公开在 GitHub 仓库。',

      // Footer
      'footer.desc': '开源远程协助软件，提供 Windows 和 Mac 客户端，支持网页控制。',
      'footer.col1': '产品',
      'footer.col2': '使用与支持',
      'footer.col3': '开源与项目',
      'footer.feedback': '反馈问题',
      'footer.upstream': '上游 RustDesk',
      'footer.license': 'GNU AGPL v3 许可',
      'footer.bottomLeft': 'Yori 远程 · 基于 RustDesk 构建，默认兼容上游公共连接服务',

      // Guide page
      'guide.h1': '连接指南',
      'guide.sub': '选择 Windows、Mac 或浏览器，按步骤完成第一次远程协助。',
      'guide.tocTitle': '本页目录',
      'guide.toc1': '从 Windows 客户端连接',
      'guide.toc2': '从手机、平板或电脑浏览器连接',
      'guide.toc3': '临时协助别人的电脑',
      'guide.toc4': '管理验证码',
      'guide.toc5': '在两台电脑之间传文件',
      'guide.toc6': '切换屏幕、调整画质和声音',
      'guide.toc8': '安装位置、语言和在线更新',
      'guide.tocNote': '遇到连接或显示疑问？<br><a href="faq.html">查看常见问题 →</a>',
      'guide.s1.h2': '从 Windows 客户端连接',
      'guide.s1.li1': '在两台 Windows x64 电脑上安装同一个 Yori 远程客户端，打开「开始协助」，等待设备就绪。',
      'guide.s1.li2': '请对方在「本机设备码」点击「复制设备码」。在你的「连接伙伴设备」中粘贴，点击「连接」。公共服务提示登录时，在发起端顶部的账户入口完成登录。',
      'guide.s1.li3': '选择「请求对方允许」并等待对方确认，或输入对方提供的临时验证码。',
      'guide.s2.h2': '从手机、平板或电脑浏览器连接',
      'guide.s2.li1': '在被控 Windows 电脑上打开 Yori 远程，找到「开始协助」中的本机设备码。',
      'guide.s2.li2': '在 Safari、Chrome 或 Edge 打开 <a href="web-demo/">YoriDesk 网页控制</a>。使用公共线路时，选择 GitHub、Google 或 Microsoft，在新窗口完成授权后返回。如果没弹出窗口，点击「打开授权页」。',
      'guide.s2.li3': '输入完整设备码和验证码，点击「请求连接」。验证码留空会请求对方手动允许。结束后断开连接，共用设备请退出登录。',
      'guide.s2.install': '电脑上可直接使用网页控制。如需安装 Windows 客户端，请在官网首页选择「Windows 下载」。在官网上，手机选择「安装手机版」，平板选择「添加到主屏幕」。iPhone 和 iPad 用 Safari 选择「分享」→「添加到主屏幕」，Android 用 Chrome 菜单安装。安装后仍需联网并通过连接验证。',
      'guide.s2.p': 'RustDesk 公共线路仅供测试。从主屏幕打开手机版，登录时默认勾选「在此设备上保持登录」。授权失效或连续 30 天未成功连接时需重新登录。可在「设置 → 公共线路账号」退出。普通浏览器刷新后需重新登录。使用自建服务器时，双方需使用相同的 WSS 网关和公钥。',
      'guide.s3.h2': '临时协助别人的电脑',
      'guide.s3.li1': '让对方分享设备码，并在对方能够看到屏幕时发起请求。',
      'guide.s3.li2': '对方只需选择「允许本次连接」。协助结束后断开，下次协助可以从「全部设备 → 连接历史」再次发起。',
      'guide.s4.h2': '管理验证码与无人值守访问',
      'guide.s4.li1': '临时帮忙优先使用手动确认或临时验证码。只有需要长期访问自己的电脑时，才设置自定义验证码。',
      'guide.s4.li2': '在「开始协助 → 本设备 → 验证方式」选择自定义或混合模式。要更改或删除，回到同一菜单点「修改自定义验证码」。自定义验证码请勿分享。',
      'guide.s4.li3': '保持被控电脑开机、联网且未休眠。离开前测试连接。恢复「仅使用临时验证码」可停用自定义验证码。',
      'guide.s5.h2': '在两台电脑之间传文件',
      'guide.s5.li1': '输入对方设备码，点击「连接」旁的文件夹。也可以在设备列表中找到对方，选择「文件传输」。',
      'guide.s5.li2': '取得对方授权，在文件窗口里确认来源和目标电脑，选好文件与目标文件夹，再发起传输。先用一个小文件测试，在目标目录打开它确认传输完成。',
      'guide.s6.h2': '切换屏幕、调整画质和声音',
      'guide.s6.li1': '连接成功后打开远控窗口右上角的「控制中心」。远端接了多块显示器时，在显示选项里选择要看的屏幕。',
      'guide.s6.li2': '播放一段带声音的视频，检查被控端允许传输声音，并在会话中启用音频。',
      'guide.s6.li3': '画面赶不上操作时，先试「速度最优化」。打开「显示设置 → 显示质量监测」，对比切换前后的网络往返时间、帧率和排队情况。',
      'guide.s8.h2': '安装位置、语言和在线更新',
      'guide.s8.li1': 'Windows 安装时可选择安装位置和语言，支持简体中文、日本語和 English。',
      'guide.s8.li2': 'Windows 在「设置 → 关于」点击「检查更新」。先结束远程会话，确认后安装。',
      'guide.s8.li3': 'Mac 需要手动更新。请前往 Mac 下载页，核对系统要求和 SHA-256 后再安装。',
      'guide.ctaText': '遇到问题或想查错误码？',
      'guide.ctaLink': '查看常见问题 →',

      // FAQ page
      'faq.h1': '常见问题',
      'faq.sub': '查找设备支持、画面设置、远程授权和连接错误的解答。',
      'faq.tocTitle': '问题分类',
      'faq.g1': '设备与平台',
      'faq.g2': '画面与操作',
      'faq.g3': '连接与排错',
      'faq.g4': '授权与账号',
      'faq.tocNote': '第一次上手？<br><a href="guide.html">查看分步连接指南 →</a>',
      'faq.searchLabel': '搜索问题',
      'faq.clearSearch': '清空搜索',
      'common.backTop': '回到顶部',
      'faq.searchPlaceholder': '例如：真彩、iPad、连接超时',
      'faq.q1': 'YoriDesk 有自己的网页控制端吗？',
      'faq.a1': '有。用 Safari、Chrome 或 Edge 打开<a href="web-demo/">网页控制</a>，登录公共线路，或切换到与对方相同的自建 WSS 服务器。输入对方设备码后，使用验证码或请求对方允许。<a href="guide.html#web">查看操作步骤</a>',
      'faq.q2': '手机、iPad 或安卓设备如何远程控制电脑？',
      'faq.a2': '在手机或平板浏览器中打开官网的「网页控制」即可发起连接。要从主屏幕打开，手机点「安装手机版」，平板点「添加到主屏幕」。被控电脑仍需运行 YoriDesk。',
      'faq.q3': '能用 YoriDesk 控制 Mac 或把平板用作无线副屏吗？',
      'faq.a3': 'Mac 正式版支持搭载 M 系列芯片的机型，要求 macOS 12.3 或更高版本。被控时需授权屏幕录制和辅助功能，实际跨设备控制仍待验证。暂不支持把平板用作无线副屏。',
      'faq.q4': '哪些设备可以开启真彩模式？',
      'faq.a4': '会话是否提供真彩色（4:4:4）取决于协商出来的编解码格式。在现有实现中，对端版本需兼容，当前使用 VP9 或 AV1 时才会出现对应选项。打开显示质量监测查看实际编码，再检查显示设置。',
      'faq.q5': '怎么查看远端桌面或使用多个屏幕？',
      'faq.a5': '用设备码连接并获准后，就能看到远端桌面。远端有多块显示器时，在控制中心选择屏幕；显示设置也提供将各屏幕分别显示为窗口的选项。',
      'faq.q6': '怎么用鼠标右键？可以调触控灵敏度或虚拟按键透明度吗？',
      'faq.a6': '请先确认对方已允许键鼠控制。电脑上使用鼠标右键，手机触摸模式下长按目标，触控板模式下先移动指针再长按。仅查看模式不支持输入。',
      'faq.q7': '两台电脑不在同一个 Wi-Fi，可以连接吗？',
      'faq.a7': '可以。两端都要联网并就绪。跨城和跨国连接的体验受线路、可用带宽以及直连或中继方式影响。',
      'faq.q8': '提示 The connection is not allowed，要求登录怎么办？',
      'faq.a8': '在发起连接的一端登录 RustDesk 公共线路。Windows 客户端请点击「登录服务器」，网页版请选择登录方式。已安装的手机版可以保持登录，远控仍需对方允许或提供验证码。',
      'faq.q9': '对方离线、连接超时或迟迟看不到画面怎么办？',
      'faq.a9': '请对方确认电脑已唤醒、联网，设备码正确且客户端已就绪。留意被控端是否有待批准的弹窗。如果已经登录或获得授权仍然失败，请记录完整错误文字、两端版本和发生时间。',
      'faq.q10': '为什么跨网操作后画面慢半拍？',
      'faq.a10': '先在显示质量监测中查看连接类型、网络往返和排队峰值，再调低画质，对比操作同一窗口时的变化。静止桌面的帧率可以为零。',
      'faq.q11': '遇到其他错误码，怎么反馈？',
      'faq.a11': '记录错误码和完整提示，在两端的「设置 → 关于」查看版本，写清哪一步失败、对方是否收到请求。反馈前遮住设备码、账号和验证码，然后前往 <a href="https://github.com/RIKUASA318/YoriDesk/issues" target="_blank" rel="noopener">GitHub Issues</a> 提交。',
      'faq.q14': '为什么设备码有 9 位和 10 位？怎么换号？',
      'faq.a14': '新设备使用 9 位设备码，已有设备的号码继续有效。请完整输入。要换号，在本机联网且没有远程会话时，到「开始协助」选择「换用 9 位设备码」。',
      'faq.q12': '被控电脑旁边没人，还能连上吗？',
      'faq.a12': '可以。仅在自己的电脑上设置自定义验证码，保持开机、联网且未休眠。离开前先试连一次。',
      'faq.q13': '连接过别人的电脑，为什么没出现在「我的设备」？',
      'faq.a13': '通过设备码协助的电脑在「全部设备 → 连接历史」。只有账号设备目录确认属于你的其他电脑才出现在「我的设备」。',
      'faq.q15': '为什么同一账号的电脑没有自动出现在手机上？',
      'faq.a15': 'RustDesk 公共线路目前不提供账号设备目录。手机和电脑登录同一账号也不会同步设备。请在手机「设备」页点右上角的「＋」，输入设备码或粘贴分享文字。收藏只保存在这台手机上。',
      'faq.ctaText': '想从头看一遍完整操作步骤？',
      'faq.ctaLink': '查看分步连接指南 →',

      // Releases page
      'rel.h1': '更新日志',
      'rel.tocTitle': '近期版本',
      'rel.upgradeNote': '<strong>如何升级客户端</strong><br>Windows 在「设置 → 关于」检查更新。Mac 请从下载页手动更新。<br><a href="guide.html#update">查看升级说明 →</a>',
      'rel.latestTag': '最新正式版',
      'rel.macEmpty': '暂无 Mac 正式版更新记录'
    },

    'ja': {
      'films.title': 'スマホでパソコンの作業を続ける',
      'films.sub': '接続から保存まで。中国語字幕付きの15秒デモを2本用意しました。',
      'films.guide': '手順を動画で見る →',
      'films.overview': 'タブレットでポスターを編集',
      'films.pocket': 'スマホから接続',
      'films.touch': 'タッチモードではタップで左クリック、長押しで右クリック。全体表示では2本指でスクロールします。拡大時は2本指で表示範囲を移動し、右側のホイールでスクロールします。タッチパッドでは1本指でポインターを移動します。',
      'films.gestures': 'タップ、スクロール、拡大の操作（中国語字幕）',
      'films.files': '接続先にファイルを送る（中国語字幕）',
      'films.connect': '相手に接続を承認してもらう（中国語字幕）',
      'title.index': 'YoriDesk｜Windows・Mac・ブラウザーでリモート操作',
      'title.tablet': 'タブレットから Windows PC を遠隔操作する方法 · YoriDesk',
      'tablet.link': '23 秒のタブレット操作例',
      'tablet.label': 'タブレットで遠隔操作 · 23 秒の動画',
      'tablet.head': 'タブレットから',
      'tablet.accent': '自宅の PC を操作',
      'tablet.intro': '演奏会の開始が30分遅くなりました。タブレットのブラウザから自宅の Windows PC に接続して、ポスターの開演時刻を 19:00 から 19:30 に変更し、元の場所に保存します。',
      'tablet.copy': 'リンクをコピー',
      'tablet.copied': 'コピーしました',
      'tablet.caption': '中国語のデモ動画 · 模擬端末とサンプル画像を使用',
      'tablet.video': 'MP4 を開く',
      'tablet.prepare': '接続先の PC で準備',
      'tablet.setup': 'YoriDesk をインストールし、遠隔操作を許可して ID を控えます。外出前に専用の固定コードを設定し、PC がオンラインでスリープしないことを確認します。',
      'tablet.install': 'Windows 10 / 11 x64 版をダウンロード',
      'tablet.connect': 'タブレットやスマホで Web 操作を開く',
      'tablet.verify': 'RustDesk の公開サーバーを使う場合は操作する側でログインし、PC の ID と固定コードを入力します。外出前に接続を試し、固定コードは共有しないでください。',
      'tablet.use': 'タップでクリック、長押しで右クリック',
      'tablet.touch': 'ピンチアウトで拡大します。四つのマスのアイコンでタッチパッドに切り替えれば、拡大中も2本指でスクロールできます。保存後に切断します。',
      'tablet.notice': '所有する PC または許可を得た PC にのみ接続してください。2段階認証が必要な場合は Windows 版から接続してください。',
      'title.guide': '接続ガイド · YoriDesk',
      'mac.link': 'Mac 版',
      'mac.guide': 'Mac 版を入手',
      'mac.stable': '安定版',
      'title.mac': 'Mac 安定版のダウンロード · YoriDesk',
      'mac.target': 'Apple シリコン（M シリーズ）搭載の macOS 12.3 以降が対象です。Intel Mac には対応していません。',
      'mac.warning': 'macOS で起動がブロックされる場合があります',
      'mac.notice': 'このアプリはアドホック署名のみで、Apple Developer ID 署名と公証はありません。macOS 26.7.3 で Gatekeeper の評価に通りませんでした。システム保護は有効のままにしてください。',
      'mac.apple': 'Apple の安全ガイド',
      'mac.download': 'Mac 安定版をダウンロード',
      'mac.web': 'インストール不要のブラウザ版',
      'mac.check': 'ダウンロードを検証',
      'mac.hash': 'ダウンロード先で次のコマンドを実行します。下の SHA-256 と異なる場合はインストールしないでください。',
      'mac.checkfile': 'チェックサムを取得',
      'mac.start': '使い始めるには',
      'mac.install': 'ファイルを検証して DMG を開き、YoriDesk を「アプリケーション」にドラッグします。更新は手動で行います。',
      'mac.out': 'ほかのパソコンを操作する',
      'mac.guest': '接続先のデバイス ID を入力し、確認コードを使うか承認を依頼します。公共回線では先にログインしてください。接続する側の Mac には画面収録やアクセシビリティの許可は不要です。',
      'mac.in': 'この Mac の操作を許可する',
      'mac.host': '「設定 → 一般」で画面収録とアクセシビリティを必要に応じて許可します。Mac にログインし、スリープせずに YoriDesk を起動しておきます。信頼できる相手の接続のみ許可してください。',
      'mac.scope': 'クラウドの Apple Silicon Mac でインストール、起動、ローカルの模擬セッションで映像とマウス応答を確認しました。実機間の操作、異なる回線での遅延、長時間の安定性は未検証です。',
      'mac.tests': 'テスト結果',
      'mac.release': 'リリースノート',
      'mac.feedback': '問題を報告',
      'title.faq': 'よくある質問 · YoriDesk',
      'title.releases': '更新履歴 · YoriDesk',
      'brand.name': 'YoriDesk',
      'brand.full': 'YoriDesk',
      'nav.guide': '接続ガイド',
      'nav.faq': 'よくある質問',
      'nav.releases': '更新履歴',
      'common.home': 'ホーム',
      'common.backTop': '先頭へ戻る',
      'common.githubRepo': 'GitHub リポジトリ',
      'common.allReleases': 'GitHub で全リリースを見る',

      'hero.pillLink': '更新履歴 →',
      'hero.h1': '遠くのパソコンを、<span class="accent-text">目の前に。</span>',
      'hero.sub1': 'オープンソース・無料',
      'hero.sub2': '一時サポートも在宅勤務も',
      'hero.sub3': 'スマホ・タブレットのブラウザに対応',
      'hero.download': 'Windows 版',
      'hero.mobile': 'スマホ版を追加',
      'hero.mobileNote': 'iPhone・Android 対応 · ホーム画面に追加',
      'hero.tablet': 'ホーム画面に追加',
      'hero.tabletNote': 'iPad・Android タブレット対応 · 縦向き・横向き・分割表示に対応',
      'hero.webDemo': 'Web 操作',
      'hero.note': 'Windows 10 / 11 x64 ・ Apple Silicon Mac ・ ブラウザーはインストール不要',

      'hero.maxFps': '最大 120 FPS',
      'preview.desktop': 'YoriDesk Windows 版のサポート開始画面。デバイス ID、一時コード、最近のデバイスとお気に入りを表示',
      'preview.mobile': 'YoriDesk モバイル版で、パソコンのサンプル ID を入力したリモート操作画面',
      'preview.session': '遠隔操作中のコントロールセンターと画質、音声、接続情報',
      'preview.transfer': 'Windows 版のファイル転送画面で Concert.zip を手元のパソコンから接続先に送信中',
      'preview.access': '接続要求元の端末、権限、今回の接続を許可または拒否するボタン',
      'scene.label': '製品機能の切り替え',

      'feat.eyebrow': '主な機能',
      'feat.title': '普段使いから、リモートサポートまで',
      'feat.more': '更新履歴を見る →',
      'scene.dot0': '01 画面と音声',
      'scene.dot1': '02 ファイル転送',
      'scene.dot2': '03 安全な承認',
      'scene0.tag': '画面・音声を同期',
      'scene0.h3': '目の前にあるような滑らかな操作感',
      'scene0.li1': '右上のコントロールセンターから画質・トゥルーカラー・マルチディスプレイを切替',
      'scene0.li2': '回線混雑時に素早くビットレートを調整し、フレーム滞留と遅延を軽減',
      'scene0.li3': 'リモート音声の同期再生や、操作を無効にする閲覧モードに対応',
      'scene0.li4': '品質モニター内蔵で RTT・FPS・コーデックをリアルタイム確認',
      'scene0.link': '画面と音声の設定を見る →',
      'scene1.tag': 'ファイル転送',
      'scene1.h3': 'ドキュメントも大容量素材もそのまま送受信',
      'scene1.li1': 'Windows 版では手元と接続先のフォルダーを左右に並べて確認できます',
      'scene1.li2': '相手の明示的な許可後にのみファイルへアクセスしプライバシーを保護',
      'scene1.li3': 'クラウド経由不要で大容量ファイルを目的フォルダーへ直接転送',
      'scene1.li4': 'デバイス一覧や接続メニューからワンクリック起動、画面操作と独立動作',
      'scene1.link': 'ファイル転送の手順を見る →',
      'scene2.tag': 'アクセスを完全管理',
      'scene2.h3': '一時サポートも無人接続も、すべて自分で制御',
      'scene2.li1': 'IDのみの接続は、接続先で毎回承認できます。',
      'scene2.li2': '一時コードは標準で操作終了時に更新されます。',
      'scene2.li3': '接続先で経過時間を確認し、いつでも切断できます。',
      'scene2.li4': 'ホームで自分用の固定コードを設定できます。',
      'scene2.link': '認証方法を見る →',

      'cap.eyebrow': 'コア機能',
      'cap.h2': '使い方に合う接続方法を選ぶ',
      'cap.sub': 'ネットワーク復旧、認証、ブラウザ操作、更新を紹介します。',
      'cap.t1': '回線状況に合わせて画質を調整',
      'cap.d1': '自動ビットレートは混雑時に通信量を抑えます。直接接続が切れた場合はリレー接続を試せます。',
      'cap.t2': '認証方法を選択',
      'cap.d2': '一時コード、固定コード、または両方を選べます。',
      'cap.t3': 'ブラウザからの Web 操作',
      'cap.d3': 'スマホやタブレット、PC のブラウザーで接続できます。タッチ操作とタッチパッドを切り替えられます。',
      'cap.t4': 'Windows デスクトップに馴染む設計',
      'cap.d4': '管理者権限不要のユーザー別サインイン自動起動、スリープ防止、日・中・英 3 言語インストーラー、安全なインストール先選択。',
      'cap.t5': 'Windows 版の安全な更新',
      'cap.d5': '更新の署名とファイルを検証します。インストール前に接続を終了してください。',
      'cap.n.k1': '現在の回線状態', 'cap.n.v1': '● 自動ビットレート · 輻輳保護有効',
      'cap.n.k2': '連続遅延・滞留', 'cap.n.v2': '1 秒プローブで早期にビットレートを下げ滞留解消',
      'cap.n.k3': '高 RTT 環境の開始', 'cap.n.v3': '応答 1 秒超では保守的なフレーム昇格に切替',
      'cap.n.k4': '直接接続 10054 切断', 'cap.n.v4': 'ダイアログ主ボタンを「リレー接続」に切替',
      'cap.n.p1': 'リレー接続', 'cap.n.p2': '直接接続を再試行', 'cap.n.p3': '品質モニター',
      'cap.a.k1': '一時コード', 'cap.a.v1': '操作終了時に更新',
      'cap.a.k2': '更新間隔', 'cap.a.v2': '1、12、24 時間',
      'cap.a.k3': '固定コード', 'cap.a.v3': '自分専用、共有不可',
      'cap.a.k4': '手動承認', 'cap.a.v4': '設定のセキュリティで無効化可能',
      'cap.a.p4': '+ アプリを追加',
      'cap.w.k1': '対応環境', 'cap.w.v1': 'Safari、Chrome、Edge',
      'cap.w.k2': '承認方式', 'cap.w.v2': '確認コードを入力するか、接続先に承認を依頼',
      'cap.w.k3': 'ログイン状態', 'cap.w.v3': 'スマホ版はログイン状態を保持可能。ブラウザはタブ内のみ',
      'cap.w.k4': 'タッチ操作', 'cap.w.v4': '2本指で拡大・スクロール、長押しで右クリック',
      'cap.w.p1': 'Web 操作を開く →', 'cap.w.p2': '使い方を見る',
      'cap.win.k1': 'サインイン時起動', 'cap.win.v1': '現在の Windows アカウント単位で保存、管理者権限不要',
      'cap.win.k2': 'セットアップ言語', 'cap.win.v2': '日本語 / English / 简体中文 に対応、アンインストール時も維持',
      'cap.win.k3': 'インストール先選択', 'cap.win.v3': 'ローカル NTFS フォルダー対応・ACL 検証で改ざん防止',
      'cap.win.k4': '自動スリープ防止', 'cap.win.v4': 'ワンクリックで待機中もスリープ防止、無人接続に対応',
      'cap.u.k1': 'リリース署名検証', 'cap.u.v1': 'Sigstore Fulcio 証明書チェーンと Rekor ログ署名をオフライン検証',
      'cap.u.k2': 'ワークフロー拘束', 'cap.u.v2': '公式リポジトリ main ブランチの verify.yml 発行ビルドのみ許可',
      'cap.u.k3': '手動で確認', 'cap.u.v3': '設定 → バージョン情報 → 更新を確認',
      'cap.u.k4': '更新前チェック', 'cap.u.v4': 'アクティブな遠隔セッションが無いことを確認してから更新',

      'steps.eyebrow': '接続ガイド',
      'steps.title': 'リモート接続の<br>3 ステップ',
      'steps.sub': '接続先の Windows PC に YoriDesk をインストールします。スマホ、タブレット、別の PC からはブラウザで操作できます。',
      'steps.more': '詳しいガイドを読む →',
      'steps.s1.h3': '接続先でデバイス ID を確認',
      'steps.s1.p': '接続先でリモート支援を有効にし、端末 ID を確認します。Mac では事前に権限を設定してください。',
      'steps.s2.h3': 'ブラウザやアプリから接続',
      'steps.s2.p': 'ブラウザーまたはアプリに端末 ID を入力します。公共サーバーでは操作する側でログインしてください。',
      'steps.s3.h3': '承認を受けて操作を開始',
      'steps.s3.p': '認証コードを使うか、接続先の人に確認を依頼します。Web ではコードを空欄にすると承認をリクエストできます。',

      'trust.eyebrow': 'セキュリティと透明性',
      'trust.title': '接続を自分で管理できるオープンソース',
      'trust.sub': '接続先で権限を管理できます。Windows 版は更新の署名を検証します。',
      'trust.c1.h3': 'オフライン Sigstore 検証',
      'trust.c1.p': '証明書チェーンと透明性ログを内蔵検証し、外部検証サービスなしで公式 CI ビルドを確認。',
      'trust.c2.h3': '今回のみ許可',
      'trust.c2.p': '承認は今回の接続に限られます。いつでも切断できます。',
      'trust.c3.h3': 'Windows のインストール検証',
      'trust.c3.p': '新規インストール、上書き更新、保存先指定、移動を自動検証します。',
      'trust.c4.h3': 'GNU AGPL v3 オープンソース',
      'trust.c4.p': 'RustDesk を基盤とし、すべてのパッチ・モジュール・CI ワークフローを GitHub で公開。',

      'footer.desc': 'Windows 版、Mac 版、ブラウザ版を提供するオープンソースのリモートデスクトップ。',
      'footer.col1': '製品',
      'footer.col2': 'ガイド・サポート',
      'footer.col3': 'オープンソース',
      'footer.feedback': '問題を報告',
      'footer.upstream': 'アップストリーム RustDesk',
      'footer.license': 'GNU AGPL v3 ライセンス',
      'footer.bottomLeft': 'YoriDesk · RustDesk 基盤、パブリック接続サーバー互換',

      'guide.h1': '接続ガイド',
      'guide.sub': 'Windows、Mac、ブラウザーから初めて接続する手順です。',
      'guide.tocTitle': '目次',
      'guide.toc1': 'Windows アプリから接続',
      'guide.toc2': 'スマホ・タブレット・PC のブラウザから接続',
      'guide.toc3': '相手の PC を一時サポート',
      'guide.toc4': 'コードの管理',
      'guide.toc5': 'ファイルを転送する',
      'guide.toc6': '画面切替・画質・音声',
      'guide.toc8': 'インストール先・言語・オンライン更新',
      'guide.tocNote': '接続や画面でお困りですか？<br><a href="faq.html">よくある質問を見る →</a>',
      'guide.s1.h2': 'Windows アプリから接続',
      'guide.s1.li1': '2 台の Windows x64 PC に同じ YoriDesk クライアントをインストールし、「サポートを開始」で準備完了を確認します。',
      'guide.s1.li2': '相手に「このデバイスの ID」の「デバイス ID をコピー」を押してもらい、自分の「相手のデバイスに接続」に貼り付けて「接続」を押します。パブリックサーバーがログインを求める場合は上部アカウントアイコンからログインしてください。',
      'guide.s1.li3': '相手に承認を依頼するか、一時コードを入力します。',
      'guide.s2.h2': 'スマホ・タブレット・PC のブラウザから接続',
      'guide.s2.li1': '接続先の Windows PC で YoriDesk を開き、「サポートを開始」のデバイス ID を確認します。',
      'guide.s2.li2': 'Safari、Chrome または Edge で <a href="web-demo/">YoriDesk Web 操作</a> を開きます。公開サーバーでは GitHub、Google または Microsoft を選んで認証し、このページに戻ります。別のウィンドウが表示されなければ「認証ページを開く」をクリックします。',
      'guide.s2.li3': 'デバイス ID と確認コードを入力して接続します。コードが空欄の場合は相手の承認を求めます。終了時に切断し、共用端末ではログアウトしてください。',
      'guide.s2.install': 'パソコンではブラウザからそのまま接続できます。Windows アプリを使う場合は公式サイトのトップページで「Windows 版をダウンロード」を選びます。公式サイトでスマホは「スマホ版を追加」、タブレットは「ホーム画面に追加」を選びます。iPhone・iPad は Safari の「共有」→「ホーム画面に追加」、Android は Chrome のメニューから追加します。利用には通信と認証が必要です。',
      'guide.s2.p': 'RustDesk の公開サーバーはテスト用です。ホーム画面からスマホ版を開くと、ログイン状態の保持が初期設定で有効です。認証の失効後または接続成功から 30 日後には再ログインが必要です。「設定 → 公開アカウント」からログアウトできます。通常のブラウザでは再読み込みでログアウトします。独自サーバーでは両端末で同じ WSS ゲートウェイと公開鍵を設定してください。',
      'guide.s3.h2': '相手の PC を一時サポート',
      'guide.s3.li1': '相手からデバイス ID を共有してもらい、相手が画面を見られる状態で接続を要求します。',
      'guide.s3.li2': '相手は「今回のみ許可」を選ぶだけです。終了後に切断しても、次回は「すべてのデバイス → 接続履歴」から再度接続できます。',
      'guide.s4.h2': 'コードの管理と無人アクセス',
      'guide.s4.li1': '一時的なサポートは手動承認または一時コードを使います。自分の端末に継続的に接続する場合のみ固定コードを設定します。',
      'guide.s4.li2': '「サポート開始」の認証方法から固定コード、または一時コードとの併用を選びます。変更や削除も同じメニューで行います。固定コードは共有しないでください。',
      'guide.s4.li3': '接続先を起動し、オンラインでスリープしない状態に保ち、外出前に接続をテストしてください。一時コードのみに戻すと固定コードを無効にできます。',
      'guide.s5.h2': 'ファイルを転送する',
      'guide.s5.li1': '相手のデバイス ID を入力し、接続ボタンの横のフォルダーをクリックします。デバイス一覧から「ファイル転送」を選ぶこともできます。',
      'guide.s5.li2': '相手の許可を得た後、転送ウィンドウで送信元・送信先を確認してファイルとフォルダーを選択し転送します。',
      'guide.s6.h2': '画面切替・画質・音声',
      'guide.s6.li1': '接続後、遠隔ウィンドウ右上の「コントロールセンター」を開きます。複数ディスプレイがある場合は表示設定から画面を選択できます。',
      'guide.s6.li2': '接続先で音声転送が許可されていることを確認し、セッション内で音声を有効にしてください。',
      'guide.s6.li3': '描画が遅れる場合は「速度優先」を試し、「表示設定 → 品質モニター」で RTT・FPS・滞留状況を確認してください。',
      'guide.s8.h2': 'インストール先・言語・オンライン更新',
      'guide.s8.li1': 'Windows では保存先と言語を選べます。日本語、简体中文、English に対応しています。',
      'guide.s8.li2': 'Windows は「設定 → バージョン情報」から更新を確認します。接続を終了してからインストールします。',
      'guide.s8.li3': 'Mac は手動更新です。ダウンロードページで動作環境と SHA-256 を確認してください。',
      'guide.ctaText': 'エラーコードや疑問点がありますか？',
      'guide.ctaLink': 'よくある質問を見る →',

      'faq.h1': 'よくある質問',
      'faq.sub': '対応プラットフォーム、画面設定、承認、接続エラーの解決方法を確認できます。',
      'faq.tocTitle': 'カテゴリー',
      'faq.g1': '対応環境・プラットフォーム',
      'faq.g2': '画面と操作',
      'faq.g3': '接続とトラブルシューティング',
      'faq.g4': '承認とアカウント',
      'faq.tocNote': '初めて使いますか？<br><a href="guide.html">ステップ別接続ガイドを見る →</a>',
      'faq.searchLabel': '質問を検索',
      'faq.clearSearch': '検索をクリア',
      'common.backTop': 'ページの先頭へ',
      'faq.searchPlaceholder': '例：トゥルーカラー、iPad、タイムアウト',
      'faq.q1': 'YoriDesk 独自の Web コントロールはありますか？',
      'faq.a1': 'はい。Safari、Chrome または Edge で <a href="web-demo/">Web 操作</a> を開き、公開サーバーにログインするか、相手と同じ独自 WSS サーバーを選びます。相手の ID を入力し、確認コードまたは承認で接続します。<a href="guide.html#web">手順を見る</a>',
      'faq.q2': 'スマートフォンやタブレットから PC を操作できますか？',
      'faq.a2': '可能です。スマホやタブレットのブラウザで公式サイトの「Web 操作」を開きます。ホーム画面に登録するには、スマホで「スマホ版を追加」、タブレットで「ホーム画面に追加」を選びます。接続先の Windows PC で YoriDesk を起動してください。',
      'faq.q3': 'Mac の操作やタブレットの無線サブディスプレイ化に対応していますか？',
      'faq.a3': 'Mac 版は Apple シリコン（M シリーズ）搭載の macOS 12.3 以降に対応しています。Mac を操作するには画面収録とアクセシビリティの許可が必要です。実機間の操作は未検証です。タブレットの無線サブディスプレイ化には対応していません。',
      'faq.q4': 'トゥルーカラー（4:4:4）モードはどの環境で使えますか？',
      'faq.a4': 'セッションでネゴシエートされたコーデックに依存します。互換バージョン同士で VP9 または AV1 が使用されている場合に選択肢が表示されます。品質モニターでコーデックを確認してください。',
      'faq.q5': 'リモートデスクトップの表示やマルチモニター切替はどう行いますか？',
      'faq.a5': 'デバイス ID で接続し承認されると画面が表示されます。複数モニターがある場合はコントロールセンターから切替でき、モニターごとの別ウィンドウ表示にも対応します。',
      'faq.q6': '右クリックや仮想タッチボタンの調整はできますか？',
      'faq.a6': 'マウス操作が許可されていることを確認してください。PC では右クリック、タッチでは長押し、トラックパッドではポインターを移動してから長押しします。閲覧専用では入力できません。',
      'faq.q7': '異なる Wi-Fi や遠隔地の PC 同士でも接続できますか？',
      'faq.a7': 'はい、両端がインターネットに接続されていれば接続可能です。速度や応答性は回線状況および直接／リレー経路に依存します。',
      'faq.q8': '「The connection is not allowed」と表示されログインを求められたら？',
      'faq.a8': '操作する側で RustDesk 公開サーバーにログインしてください。Windows では右上のアカウントアイコン、Web ではログイン方法を選びます。インストール済みのスマホ版ではログイン状態を保持できます。接続先の承認または確認コードも必要です。',
      'faq.q9': 'オフライン・タイムアウト・画面が映らない場合は？',
      'faq.a9': '接続先がスリープしていないか、ネットワーク接続とデバイス ID、承認ダイアログが出ていないか確認してください。解決しない場合はエラー全文と両端バージョンを控えてください。',
      'faq.q10': '遠距離ネットワークで画面が遅れるのはなぜですか？',
      'faq.a10': '品質モニターで接続経路・RTT・待機フレーム数を確認し、画質を下げて変化を比較してください。静止画面では FPS が 0 になることがあります。',
      'faq.q11': 'その他のエラーコードはどう報告すればよいですか？',
      'faq.a11': 'エラー全文と両端の「設定 → バージョン情報」のバージョンを控え、デバイス ID やアカウント情報を伏せたうえで <a href="https://github.com/RIKUASA318/YoriDesk/issues" target="_blank" rel="noopener">GitHub Issues</a> からご報告ください。',
      'faq.q14': '9 桁と 10 桁のデバイス ID があるのはなぜですか？変更できますか？',
      'faq.a14': '新しい端末は9桁です。以前の ID も全桁を入力すれば使えます。オンラインで接続中でないときにサポート開始画面から9桁に変更できます。',
      'faq.q12': '接続先の PC の前に人がいなくても接続できますか？',
      'faq.a12': '自分のパソコンに固定コードを設定します。ネット接続を維持し、スリープを解除して、外出前に接続を試してください。',
      'faq.q13': '一度接続した相手の PC が「マイデバイス」に出ないのはなぜですか？',
      'faq.a13': 'デバイス ID で接続した相手は「すべてのデバイス → 接続履歴」に保存されます。「マイデバイス」にはアカウント所有が確認された端末のみ表示されます。',
      'faq.q15': '同じアカウントでログインしてもスマホに PC が表示されないのはなぜですか？',
      'faq.a15': '現在、RustDesk の公開サーバーではアカウントのデバイス一覧を同期できません。スマホの「デバイス」画面右上の「＋」をタップし、ID を入力するか招待文を貼り付けてください。お気に入りはその端末にのみ保存されます。',
      'faq.ctaText': '最初から手順を確認しますか？',
      'faq.ctaLink': 'ステップ別接続ガイドを見る →',

      'rel.h1': '更新履歴',
      'rel.tocTitle': '最近のバージョン',
      'rel.upgradeNote': '<strong>更新方法</strong><br>Windows は設定から、Mac は手動で更新します。<br><a href="guide.html#update">更新の手順 →</a>',
      'rel.latestTag': '最新安定版',
      'rel.macEmpty': 'Mac 版の安定版はまだ公開されていません'
    },

    'en': {
      'films.title': 'Pick up where you left off',
      'films.sub': 'Two 15-second demos with Chinese captions, from connecting to saving a file.',
      'films.guide': 'Watch the tutorials →',
      'films.overview': 'Edit a poster on a tablet',
      'films.pocket': 'Connect by phone',
      'films.touch': 'In touch mode, tap to click and hold to right-click. At fit size, scroll with two fingers. When zoomed in, pan with two fingers and scroll with the wheel on the right. In trackpad mode, slide one finger to move the pointer.',
      'films.gestures': 'Tap, scroll and zoom on mobile (Chinese captions)',
      'films.files': 'Upload a file to the remote computer (Chinese captions)',
      'films.connect': 'Request approval on the host (Chinese captions)',
      'title.index': 'YoriDesk | Remote desktop for Windows, Mac and the web',
      'title.tablet': 'How to control a Windows PC from a tablet · YoriDesk',
      'tablet.link': 'Watch the 23-second tablet demo',
      'tablet.label': 'Tablet guide · 23-second demo',
      'tablet.head': 'Just your tablet?',
      'tablet.accent': 'Use your PC from afar.',
      'tablet.intro': 'The concert is starting half an hour later, but the poster is on your Windows PC. Connect from a tablet browser, change 19:00 to 19:30 and save the file on the PC.',
      'tablet.copy': 'Copy guide link',
      'tablet.copied': 'Link copied',
      'tablet.caption': 'Demo in Chinese with a simulated device and sample poster',
      'tablet.video': 'Open MP4',
      'tablet.prepare': 'Prepare your own computer',
      'tablet.setup': 'Install YoriDesk, allow remote assistance and note your device ID. Set a strong, unique custom code before leaving. Keep the PC on, online and awake.',
      'tablet.install': 'Download for Windows 10 / 11 x64',
      'tablet.connect': 'Open Web Control on your tablet or phone',
      'tablet.verify': 'Sign in on the controlling device if you use the public RustDesk server. Enter the PC’s ID and custom code. Test before leaving and keep your custom code private.',
      'tablet.use': 'Tap to click and hold to right-click',
      'tablet.touch': 'Pinch out to zoom. Tap the four squares to switch to trackpad mode and scroll with two fingers even when zoomed in. Save your changes and disconnect.',
      'tablet.notice': 'Only access a PC you own or have permission to control. If it requires two-step verification, connect using the Windows app.',
      'title.guide': 'Guide · YoriDesk',
      'mac.link': 'Get Mac app',
      'mac.guide': 'Install on Mac',
      'mac.stable': 'Stable',
      'title.mac': 'Download YoriDesk for Mac · YoriDesk',
      'mac.target': 'For Apple silicon (M series) running macOS 12.3 or later. Intel Macs are not supported.',
      'mac.warning': 'macOS may block this app',
      'mac.notice': 'This app is signed locally without an Apple Developer ID or notarization. Gatekeeper rejected this build on macOS 26.7.3. Keep system protections enabled.',
      'mac.apple': 'Read Apple’s safety guide',
      'mac.download': 'Download for Mac',
      'mac.web': 'Use Web Control without installing',
      'mac.check': 'Verify the download',
      'mac.hash': 'Run this command in the download folder. If the result differs from the SHA-256 below, do not install the app.',
      'mac.checkfile': 'Download checksum',
      'mac.start': 'Getting started',
      'mac.install': 'After verifying the file, open the DMG and drag YoriDesk to Applications. Install updates manually.',
      'mac.out': 'Control another computer',
      'mac.guest': 'Enter the other computer’s device ID and use its code or request approval. Sign in first on the public network. This Mac needs no Screen Recording or Accessibility access just to initiate a session.',
      'mac.in': 'Allow control of this Mac',
      'mac.host': 'Grant Screen Recording and Accessibility as needed in Settings → General. Stay signed in, keep the Mac awake and leave YoriDesk running. Accept only trusted requests.',
      'mac.scope': 'Installation, launch and local video and mouse feedback were tested on a cloud Mac with Apple silicon. Control between physical devices, cross-network latency and long sessions remain unverified.',
      'mac.tests': 'Test results',
      'mac.release': 'Release notes',
      'mac.feedback': 'Report an issue',
      'title.faq': 'FAQ · YoriDesk',
      'title.releases': 'Changelog · YoriDesk',
      'brand.name': 'YoriDesk',
      'brand.full': 'YoriDesk',
      'nav.guide': 'Guide',
      'nav.faq': 'FAQ',
      'nav.releases': 'Changelog',
      'common.home': 'Home',
      'common.backTop': 'Back to top',
      'common.githubRepo': 'GitHub Repo',
      'common.allReleases': 'View all releases on GitHub',

      'hero.pillLink': 'Changelog →',
      'hero.h1': 'Your remote PC, <span class="accent-text">right in front of you.</span>',
      'hero.sub1': 'Free & Open Source',
      'hero.sub2': 'Remote support and work',
      'hero.sub3': 'Use a phone or tablet browser',
      'hero.download': 'Get Windows',
      'hero.mobile': 'Install mobile app',
      'hero.mobileNote': 'For iPhone and Android · Add to your home screen',
      'hero.tablet': 'Add to Home Screen',
      'hero.tabletNote': 'For iPad and Android tablets · Portrait, landscape and split screen',
      'hero.webDemo': 'Web Control',
      'hero.note': 'Windows 10 / 11 x64 · Apple Silicon Mac · No install for web control',

      'hero.maxFps': 'Up to 120 FPS',
      'preview.desktop': 'YoriDesk for Windows showing the device ID, masked temporary code, and recent and favorite devices',
      'preview.mobile': 'YoriDesk mobile remote control with the sample Windows device ID entered',
      'preview.session': 'A remote desktop with the Control Center open, showing picture quality, audio controls and connection statistics',
      'preview.transfer': 'The Windows client sending Concert.zip from the local computer to the remote computer',
      'preview.access': 'A request showing the connecting device, its permissions and the choice to reject or allow this session',
      'scene.label': 'Choose a product feature',

      'feat.eyebrow': 'Features',
      'feat.title': 'From daily work to instant remote support',
      'feat.more': 'View release notes →',
      'scene.dot0': '01 Display & Audio',
      'scene.dot1': '02 File Transfer',
      'scene.dot2': '03 Host Approval',
      'scene0.tag': 'Display & Audio',
      'scene0.h3': 'Fluid control that feels local',
      'scene0.li1': 'Switch picture quality, 4:4:4 true color, and multiple monitors from the top-right Control Center',
      'scene0.li2': 'Reacts earlier to sustained congestion under auto-bitrate to drain frame queues faster',
      'scene0.li3': 'Stream remote audio in sync or switch to view-only mode anytime',
      'scene0.li4': 'Built-in quality monitor shows live RTT, frame rate, and active video codec',
      'scene0.link': 'Explore display & audio settings →',
      'scene1.tag': 'File Transfer',
      'scene1.h3': 'Move documents & assets side by side',
      'scene1.li1': 'Compare local and remote folders side by side in the Windows client',
      'scene1.li2': 'Requires explicit approval from the remote host before any file access',
      'scene1.li3': 'Send large files directly to the destination folder without third-party cloud drives',
      'scene1.li4': 'Launch from the device list or connect menu independently of desktop sessions',
      'scene1.link': 'See file transfer steps →',
      'scene2.tag': 'Full Host Control',
      'scene2.h3': 'One-time help or unattended access, on your terms',
      'scene2.li1': 'With just an ID, the host can approve each request.',
      'scene2.li2': 'Temporary codes refresh after remote sessions by default.',
      'scene2.li3': 'The host can see elapsed time and disconnect at any time.',
      'scene2.li4': 'Set a custom code on the home screen for your own devices.',
      'scene2.link': 'Compare access methods →',

      'cap.eyebrow': 'Core Capabilities',
      'cap.h2': 'Choose how you connect',
      'cap.sub': 'Explore connection recovery, access codes, browser control and updates.',
      'cap.t1': 'Adapt to network changes',
      'cap.d1': 'Automatic bitrate reduces traffic during congestion. If a direct connection drops, try the relay.',
      'cap.t2': 'Choose how to connect',
      'cap.d2': 'Accept temporary codes, custom codes or either one.',
      'cap.t3': 'Control from a browser',
      'cap.d3': 'Connect from your phone, tablet or computer. Switch between touch and trackpad modes on touchscreens.',
      'cap.t4': 'Polished Windows Desktop Details',
      'cap.d4': 'Per-user non-admin tray startup, idle-sleep prevention, trilingual modern setup UI, and safe custom NTFS install folder support.',
      'cap.t5': 'Verified Windows updates',
      'cap.d5': 'The updater checks the release signature and file contents. End active sessions before installing.',
      'cap.n.k1': 'Link status', 'cap.n.v1': '● Auto bitrate · Congestion guard ready',
      'cap.n.k2': 'Sustained queue', 'cap.n.v2': '1s probe lowers bitrate early to clear backlog',
      'cap.n.k3': 'High-RTT startup', 'cap.n.v3': 'Switches to conservative ramp when feedback > 1s',
      'cap.n.k4': 'Error 10054 reset', 'cap.n.v4': 'Primary dialog action switches to Relay Connect',
      'cap.n.p1': 'Relay Connect', 'cap.n.p2': 'Retry Direct', 'cap.n.p3': 'Quality HUD',
      'cap.a.k1': 'Temporary code', 'cap.a.v1': 'Refresh after each session',
      'cap.a.k2': 'Refresh interval', 'cap.a.v2': '1, 12 or 24 hours',
      'cap.a.k3': 'Custom code', 'cap.a.v3': 'Keep private until changed',
      'cap.a.k4': 'Manual requests', 'cap.a.v4': 'Disable under Settings → Security',
      'cap.a.p4': '+ Add app',
      'cap.w.k1': 'Browser support', 'cap.w.v1': 'Safari, Chrome or Edge',
      'cap.w.k2': 'Approval flow', 'cap.w.v2': 'Enter a verification code or ask the host to approve the connection',
      'cap.w.k3': 'Sign-in', 'cap.w.v3': 'Stay signed in on the installed mobile app. Browser sign-in lasts for this page only.',
      'cap.w.k4': 'Touch controls', 'cap.w.v4': 'Pinch to zoom, scroll with two fingers and hold to right-click',
      'cap.w.p1': 'Open Web Control →', 'cap.w.p2': 'Read setup steps',
      'cap.win.k1': 'Start at sign-in', 'cap.win.v1': 'Saved per Windows account without administrator prompts',
      'cap.win.k2': 'Setup languages', 'cap.win.v2': 'English / 日本語 / 简体中文, preserved for uninstall too',
      'cap.win.k3': 'Custom directory', 'cap.win.v3': 'Supports local NTFS folders with ACL verification',
      'cap.win.k4': 'Prevent idle sleep', 'cap.win.v4': 'One toggle keeps your host awake for unattended access',
      'cap.u.k1': 'Signature check', 'cap.u.v1': 'Offline Sigstore Fulcio cert chain + Rekor SET verification',
      'cap.u.k2': 'Identity pinning', 'cap.u.v2': 'Accepts only builds signed by main branch verify.yml',
      'cap.u.k3': 'Check manually', 'cap.u.v3': 'Settings → About → Check for updates',
      'cap.u.k4': 'Pre-upgrade check', 'cap.u.v4': 'Verifies no remote session is active before upgrading',

      'steps.eyebrow': 'Quick Start',
      'steps.title': 'Connect in<br>three steps',
      'steps.sub': 'Install YoriDesk on the Windows PC you want to control. Connect from a browser on your phone, tablet or computer.',
      'steps.more': 'Read full guide →',
      'steps.s1.h3': 'Find the device ID',
      'steps.s1.p': 'Enable remote assistance on the host and note its ID. On Mac, grant the required permissions first.',
      'steps.s2.h3': 'Connect from your device',
      'steps.s2.p': 'Enter the complete device ID in Web Control or the desktop app. Sign in on the controlling device for public servers.',
      'steps.s3.h3': 'Confirm access',
      'steps.s3.p': 'Verify with a code or ask the person at the PC to review and approve this session. Leave the code blank in Web Control to request approval.',

      'trust.eyebrow': 'Security & Transparency',
      'trust.title': 'Control who connects and inspect the code',
      'trust.sub': 'Manage permissions on the host. Windows verifies the release signature before updating.',
      'trust.c1.h3': 'Offline Sigstore Verification',
      'trust.c1.p': 'Built-in cert chain and transparency log checks verify official CI builds without external verifiers.',
      'trust.c2.h3': 'One-session approval',
      'trust.c2.p': 'Manual approval covers one session. Disconnect at any time.',
      'trust.c3.h3': 'Windows installer tests',
      'trust.c3.p': 'Automated checks cover fresh installs, upgrades, custom folders and relocation.',
      'trust.c4.h3': 'GNU AGPL v3 Open Source',
      'trust.c4.p': 'Built on RustDesk with all patches, modules, and build workflows published openly on GitHub.',

      'footer.desc': 'Open-source remote desktop software for Windows, Mac and the web.',
      'footer.col1': 'Product',
      'footer.col2': 'Support',
      'footer.col3': 'Open Source',
      'footer.feedback': 'Report an Issue',
      'footer.upstream': 'Upstream RustDesk',
      'footer.license': 'GNU AGPL v3 License',
      'footer.bottomLeft': 'YoriDesk · Built on RustDesk, compatible with public rendezvous servers',

      'guide.h1': 'Connection Guide',
      'guide.sub': 'Connect for the first time with Windows, Mac or your browser.',
      'guide.tocTitle': 'On this page',
      'guide.toc1': 'Connect from the Windows app',
      'guide.toc2': 'Use a phone, tablet or desktop browser',
      'guide.toc3': 'One-time assistance',
      'guide.toc4': 'Manage codes',
      'guide.toc5': 'Transfer files',
      'guide.toc6': 'Displays, quality & audio',
      'guide.toc8': 'Install folder, language & updates',
      'guide.tocNote': 'Having connection or display issues?<br><a href="faq.html">Read the FAQ →</a>',
      'guide.s1.h2': 'Connect from the Windows app',
      'guide.s1.li1': 'Install the same YoriDesk client on both Windows x64 PCs, open "Start assistance", and wait until ready.',
      'guide.s1.li2': 'Have the host click "Copy device ID". Paste it under "Connect to a device" and click Connect. If the public server requires login, sign in from the top-right account icon.',
      'guide.s1.li3': 'Request approval or enter the temporary code shared by the host.',
      'guide.s2.h2': 'Use a phone, tablet or desktop browser',
      'guide.s2.li1': 'Open YoriDesk on the remote Windows PC and note its device ID under "Start assistance".',
      'guide.s2.li2': 'Open <a href="web-demo/">YoriDesk Web Control</a> in Safari, Chrome or Edge. For the public service, choose GitHub, Google or Microsoft, finish signing in, and return to the page. If the browser blocks the popup, click “Open sign-in page”.',
      'guide.s2.li3': 'Enter the full ID and verification code, or leave the code blank to request approval. Disconnect when done and sign out on shared devices.',
      'guide.s2.install': 'On a computer, use Web Control in your browser. To install the Windows client, select Download for Windows on the homepage. On a phone, choose Install mobile app. On a tablet, choose Add to Home Screen. In Safari on iPhone or iPad, use Share → Add to Home Screen. On Android, use the Chrome menu. You still need internet access and authorization.',
      'guide.s2.p': 'The RustDesk public service is for testing. Open the mobile app from your home screen to stay signed in by default. Sign in again if authorization expires or you go 30 days without a successful connection. Sign out under Settings → Public server account. Regular browser tabs sign out on reload. For self-hosting, use the same WSS gateway and public key on both devices.',
      'guide.s3.h2': 'One-time assistance',
      'guide.s3.li1': 'Ask your partner for their device ID and connect while they are watching their screen.',
      'guide.s3.li2': 'They only need to click "Allow this connection". After disconnecting, you can reconnect later from All devices → Connection history.',
      'guide.s4.h2': 'Manage codes and unattended access',
      'guide.s4.li1': 'For one-time help, use approval or a temporary code. Use a custom code only for ongoing access to your own computer.',
      'guide.s4.li2': 'Under Start assistance → This device → Verification method, choose a custom code or both types. Use Change custom code in the same menu to edit or delete it. Never share it.',
      'guide.s4.li3': 'Keep the host awake and online. Test access before leaving. Select temporary codes only to disable custom access.',
      'guide.s5.h2': 'Transfer files',
      'guide.s5.li1': 'Enter the remote ID and click the folder next to Connect. You can also choose "File transfer" from the device list.',
      'guide.s5.li2': 'After approval, verify source and destination panes, pick your files and target folder, and start the transfer.',
      'guide.s6.h2': 'Displays, quality & audio',
      'guide.s6.li1': 'Open the top-right Control Center during a session to pick among multiple remote monitors.',
      'guide.s6.li2': 'Make sure audio transmission is allowed on the host and enabled inside the session.',
      'guide.s6.li3': 'If the picture lags behind input, try "Optimize reaction time" and inspect RTT, FPS, and frame queues in the Quality Monitor.',
      'guide.s8.h2': 'Install folder, language & updates',
      'guide.s8.li1': 'Choose a Windows install folder and a language. The installer supports English, 日本語 and 简体中文.',
      'guide.s8.li2': 'On Windows, open Settings → About → Check for updates. End remote sessions before confirming installation.',
      'guide.s8.li3': 'Update Mac manually. Check compatibility and SHA-256 on the Mac download page before installing.',
      'guide.ctaText': 'Need troubleshooting or error code help?',
      'guide.ctaLink': 'Read the FAQ →',

      'faq.h1': 'Frequently Asked Questions',
      'faq.sub': 'Answers covering platform support, display quality, host approval, and connection errors.',
      'faq.tocTitle': 'Categories',
      'faq.g1': 'Devices & Platforms',
      'faq.g2': 'Display & Controls',
      'faq.g3': 'Connection & Troubleshooting',
      'faq.g4': 'Authorization & Accounts',
      'faq.tocNote': 'New to YoriDesk?<br><a href="guide.html">Read the step-by-step guide →</a>',
      'faq.searchLabel': 'Search questions',
      'faq.clearSearch': 'Clear search',
      'common.backTop': 'Back to top',
      'faq.searchPlaceholder': 'e.g. true color, iPad, timeout',
      'faq.q1': 'Does YoriDesk have a browser web controller?',
      'faq.a1': 'Yes. Open <a href="web-demo/">Web Control</a> in Safari, Chrome or Edge. Sign in to the public service or use the same self-hosted WSS server as the host. Enter the host ID and a verification code or request approval. <a href="guide.html#web">See the steps</a>',
      'faq.q2': 'Can I control a PC from iPhone, iPad, or Android?',
      'faq.a2': 'Yes. Open Web Control in your browser. For a home screen shortcut, choose Install mobile app on a phone or Add to Home Screen on a tablet. The Windows PC you control must be running YoriDesk.',
      'faq.q3': 'Can YoriDesk control a Mac or turn a tablet into a wireless display?',
      'faq.a3': 'YoriDesk for Mac supports Apple silicon on macOS 12.3 or later. Hosting requires Screen Recording and Accessibility permissions. Control between real devices is still unverified. Wireless tablet displays are not supported.',
      'faq.q4': 'When is 4:4:4 true color mode available?',
      'faq.a4': 'True color depends on the negotiated video codec. Both peers must support it and use VP9 or AV1. Check the active codec in the Quality Monitor.',
      'faq.q5': 'How do I view the remote desktop or switch monitors?',
      'faq.a5': 'Once connected and approved, open Control Center to switch remote displays, or open separate windows per display from Display settings.',
      'faq.q6': 'How does right-click work? Are there touch sensitivity controls?',
      'faq.a6': 'Make sure the host allows input. Right-click with a mouse, press and hold the target in Touch mode, or move the pointer and hold in Trackpad mode. View-only sessions do not accept input.',
      'faq.q7': 'Can two PCs on different Wi-Fi networks connect?',
      'faq.a7': 'Yes, as long as both PCs are online and ready. Cross-region performance depends on network quality and direct vs. relay routing.',
      'faq.q8': 'What if I see "The connection is not allowed" asking to sign in?',
      'faq.a8': 'Sign in to the RustDesk public service on the controlling device. Use the account icon on Windows or choose a provider in Web Control. The installed mobile app can keep you signed in. Connections still require approval or a code.',
      'faq.q9': 'What if the peer is offline, times out, or shows no picture?',
      'faq.a9': 'Verify the host PC is awake, online, has the right ID, and has no pending approval prompt. Record the exact error message and both client versions if the issue persists.',
      'faq.q10': 'Why does the screen lag on cross-network connections?',
      'faq.a10': 'Check route type, RTT, and peak queued frames in the Quality Monitor, then lower picture quality to compare. Idle screens can legitimately drop to 0 FPS.',
      'faq.q11': 'How do I report other error codes?',
      'faq.a11': 'Note the exact error text, both versions from Settings → About, and where it failed. Mask device IDs and accounts, then open an issue on <a href="https://github.com/RIKUASA318/YoriDesk/issues" target="_blank" rel="noopener">GitHub Issues</a>.',
      'faq.q14': 'Why are some device IDs 10 digits long? Can I change mine?',
      'faq.a14': 'New IDs have nine digits. Existing IDs still work at their full length. To switch, go online with no active sessions and choose the nine-digit ID option under Start assistance.',
      'faq.q12': 'Can I connect when nobody is at the remote PC?',
      'faq.a12': 'Yes. Set a custom code on your own computer. Keep it awake and online and test the connection before leaving.',
      'faq.q13': 'Why isn\'t a PC I assisted listed under "My devices"?',
      'faq.a13': 'PCs assisted by device ID appear under All devices → Connection history. "My devices" lists only machines owned by your account directory.',
      'faq.q15': 'Why can’t I see my PC on my phone after signing in to the same account?',
      'faq.a15': 'The RustDesk public server currently disables the account device directory. On your phone, tap + in Devices and enter the PC’s ID or paste the invitation. Favorites stay on that phone.',
      'faq.ctaText': 'Want the full step-by-step walkthrough?',
      'faq.ctaLink': 'Read the connection guide →',

      'rel.h1': 'Changelog',
      'rel.tocTitle': 'Recent Releases',
      'rel.upgradeNote': '<strong>Updates</strong><br>On Windows, check Settings → About. Update Mac manually.<br><a href="guide.html#update">Update guide →</a>',
      'rel.latestTag': 'Latest',
      'rel.macEmpty': 'No stable releases for Mac yet'
    }
  };

  function detectLang() {
    try {
      var params = new URLSearchParams(window.location.search);
      var q = (params.get('lang') || '').toLowerCase();
      if (SUPPORTED.indexOf(q) >= 0) return q;
      var saved = (window.localStorage.getItem(STORAGE_KEY) || '').toLowerCase();
      if (SUPPORTED.indexOf(saved) >= 0) return saved;
    } catch (_) {}
    var nav = (navigator.language || 'zh-cn').toLowerCase();
    if (nav.indexOf('ja') === 0) return 'ja';
    if (nav.indexOf('zh') === 0) return 'zh-cn';
    return 'en';
  }

  var currentLang = detectLang();

  // Pick one language and one layout before downloading each preview.
  var narrow = window.matchMedia('(max-width: 600px)');
  function updatePreviews() {
    document.querySelectorAll('[data-preview]').forEach(function (link) {
      var name = link.dataset.preview;
      var responsive = link.hasAttribute('data-narrow');
      var variant = responsive && narrow.matches ? '-narrow' : '';
      var image = link.querySelector('img') || link.appendChild(new Image());
      if (responsive) image.loading = 'lazy';
      image.alt = TEXT[currentLang]['preview.' + name];
      link.href = 'media/' + name + variant + '-' + currentLang + '.webp' + link.search;
      if (image.src !== link.href) image.src = link.href;
    });
  }
  narrow.addEventListener('change', updatePreviews);

  function formatLatestVersion(raw, lang) {
    var m = (raw || '').match(/v?([0-9]+\.[0-9]+\.[0-9]+)/);
    var ver = m ? 'v' + m[1] : raw;
    if (lang === 'ja') return ver + ' 安定版';
    if (lang === 'en') return ver + ' Stable';
    return ver + ' 正式版';
  }

  function formatReleasesSummary(count, lang) {
    if (lang === 'ja') return '安定版 ' + count + ' 件を GitHub Releases から自動同期しています。';
    if (lang === 'en') return count + ' stable release' + (count === '1' ? '' : 's') + ' synced automatically from GitHub Releases.';
    return '共收录 ' + count + ' 个正式版，自动同步自 GitHub Releases。';
  }

  function applyLang(lang, persist) {
    if (SUPPORTED.indexOf(lang) < 0) lang = 'zh-cn';
    currentLang = lang;
    var dict = TEXT[lang] || TEXT['zh-cn'];
    document.documentElement.lang = lang === 'zh-cn' ? 'zh-CN' : lang;

    var page = document.body.getAttribute('data-page') || 'index';
    if (dict['title.' + page]) {
      document.title = dict['title.' + page];
    }

    var els = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < els.length; i++) {
      var key = els[i].getAttribute('data-i18n');
      if (dict[key] !== undefined) els[i].textContent = dict[key];
    }

    var htmlEls = document.querySelectorAll('[data-i18n-html]');
    for (var j = 0; j < htmlEls.length; j++) {
      var hkey = htmlEls[j].getAttribute('data-i18n-html');
      if (dict[hkey] !== undefined) htmlEls[j].innerHTML = dict[hkey];
    }

    var phEls = document.querySelectorAll('[data-i18n-placeholder]');
    for (var k = 0; k < phEls.length; k++) {
      var pkey = phEls[k].getAttribute('data-i18n-placeholder');
      if (dict[pkey] !== undefined) phEls[k].setAttribute('placeholder', dict[pkey]);
    }

    updatePreviews();
    var scenes = document.querySelector('.theater-dots');
    if (scenes) scenes.setAttribute('aria-label', dict['scene.label']);

    var backTop = document.getElementById('backTop');
    if (backTop) backTop.setAttribute('aria-label', dict['common.backTop']);

    // Dynamic latest release badge on index.html
    var pillVer = document.querySelector('.release-pill span:nth-child(2)');
    if (pillVer) {
      if (!pillVer.dataset.rawVersion) pillVer.dataset.rawVersion = pillVer.textContent.trim();
      pillVer.textContent = formatLatestVersion(pillVer.dataset.rawVersion, lang);
    }

    // Dynamic release count subtitle on releases.html
    var relSub = document.querySelector('[data-release-count]');
    if (relSub) {
      relSub.textContent = formatReleasesSummary(relSub.getAttribute('data-release-count'), lang);
    }

    // Update brand icon alt attributes
    var brandImgs = document.querySelectorAll('.brand img, .footer-brand img');
    for (var b = 0; b < brandImgs.length; b++) {
      brandImgs[b].setAttribute('alt', dict['brand.name']);
    }

    // Highlight active switcher buttons
    var btns = document.querySelectorAll('[data-set-lang]');
    for (var m = 0; m < btns.length; m++) {
      var active = btns[m].getAttribute('data-set-lang') === lang;
      btns[m].classList.toggle('active', active);
      btns[m].setAttribute('aria-pressed', active ? 'true' : 'false');
    }

    if (persist) {
      try { window.localStorage.setItem(STORAGE_KEY, lang); } catch (_) {}
    }

    try {
      window.dispatchEvent(new CustomEvent('yori:langchange', { detail: { lang: lang } }));
    } catch (_) {}
  }

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-set-lang]') : null;
    if (!btn) return;
    applyLang(btn.getAttribute('data-set-lang'), true);
  });

  window.YoriI18n = {
    getLang: function () { return currentLang; },
    setLang: function (lang) { applyLang(lang, true); },
    formatFaqCount: function (shown, total, query) {
      if (currentLang === 'ja') {
        return query ? (shown + ' 件の関連する質問が見つかりました') : ('全 ' + total + ' 件のよくある質問');
      }
      if (currentLang === 'en') {
        return query ? ('Found ' + shown + ' matching question' + (shown === 1 ? '' : 's')) : (total + ' frequently asked questions');
      }
      return query ? ('找到 ' + shown + ' 条相关问题') : ('共 ' + total + ' 条常见问题');
    }
  };

  applyLang(currentLang, false);
})();

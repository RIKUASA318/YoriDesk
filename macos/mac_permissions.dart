part of 'desktop_home_page.dart';

bool get macChinese {
  final locale = bind.mainGetLocalOption(key: 'lang');
  return (locale.isEmpty || locale == defaultOptionLang ? Platform.localeName : locale)
      .toLowerCase().startsWith('zh');
}

/// Guest connections don't need screen recording or accessibility on this Mac.
/// Don't trigger a TCC request until the user chooses a specific permission.
class MacPermissions extends StatefulWidget {
  const MacPermissions({super.key, this.showAll = false});
  final bool showAll;

  @override
  State<MacPermissions> createState() => _MacPermissionsState();
}

class _MacPermissionsState extends State<MacPermissions> with WidgetsBindingObserver {
  late bool screen, control, keyboard;
  bool opening = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    readPermissions();
  }

  void readPermissions() {
    screen = bind.mainIsCanScreenRecording(prompt: false);
    control = bind.mainIsProcessTrusted(prompt: false);
    keyboard = widget.showAll && bind.mainIsCanInputMonitoring(prompt: false);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && mounted) setState(readPermissions);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  Future<void> configure(String pane, bool Function() request) async {
    if (opening) return;
    setState(() => opening = true);
    try {
      if (!request()) {
        final opened = await launchUrl(Uri.parse(
          'x-apple.systempreferences:com.apple.preference.security?Privacy_$pane',
        ));
        if (!opened) throw StateError('System Settings unavailable');
      }
    } catch (_) {
      if (mounted) showToast(macChinese
          ? '请打开「系统设置 → 隐私与安全性」并允许 YoriDesk。'
          : 'Open System Settings → Privacy & Security and allow YoriDesk.');
    } finally {
      if (mounted) {
        setState(() {
          opening = false;
          readPermissions();
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final zh = macChinese;
    if (!widget.showAll && (bind.isOutgoingOnly() || (screen && control))) {
      return const SizedBox.shrink();
    }
    Widget row(IconData icon, String name, String detail, bool granted, String pane,
        bool Function() request) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Row(children: [
          Icon(icon, size: 20, color: Theme.of(context).colorScheme.primary),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(name, style: const TextStyle(fontWeight: FontWeight.w600)),
            const SizedBox(height: 3),
            Text(detail, style: Theme.of(context).textTheme.bodySmall),
          ])),
          const SizedBox(width: 10),
          if (granted)
            Icon(Icons.check_circle_outline, color: const Color(0xff009e83),
              semanticLabel: zh ? '已允许' : 'Allowed')
          else
            OutlinedButton(onPressed: opening ? null : () => configure(pane, request),
              child: Text(zh ? '去设置' : 'Configure')),
        ]),
      );
    }

    final rows = Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (widget.showAll || !screen)
        row(Icons.screen_share_outlined, zh ? '屏幕录制' : 'Screen recording',
          zh ? '让获准连接的设备看到这台 Mac 的画面。' : 'Let an approved device see this Mac’s screen.',
          screen, 'ScreenCapture', () => bind.mainIsCanScreenRecording(prompt: true)),
      if (widget.showAll || (screen && !control))
        row(Icons.mouse_outlined, zh ? '辅助功能' : 'Accessibility',
          zh ? '允许已获授权的对方使用键盘和鼠标。' : 'Let an approved device use the keyboard and mouse.',
          control, 'Accessibility', () => bind.mainIsProcessTrusted(prompt: true)),
      if (widget.showAll) ...[
        row(Icons.keyboard_outlined, zh ? '输入监控（可选）' : 'Input monitoring (optional)',
          zh ? '将本机快捷键传给远程设备。' : 'Pass local shortcuts to the remote device.',
          keyboard, 'ListenEvent', () => bind.mainIsCanInputMonitoring(prompt: true)),
        Text(zh ? '若系统提示重新打开，请先结束会话，再退出并重新打开 YoriDesk。'
          : 'If macOS asks you to reopen, end your session before quitting and reopening YoriDesk.',
          style: Theme.of(context).textTheme.bodySmall),
      ],
    ]);
    if (!widget.showAll) {
      return Column(children: [const Divider(height: 24), rows]);
    }
    return Card(elevation: 0, margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14),
        side: BorderSide(color: Theme.of(context).dividerColor)),
      child: Padding(padding: const EdgeInsets.fromLTRB(18, 6, 18, 16), child: rows));
  }
}

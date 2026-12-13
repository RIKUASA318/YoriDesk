import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';

// Recheck the live state on click. A stale exit action must never turn privacy
// back on, and a switch to view-only must still allow restoring the host display.
bool canRequestPrivacyChange({
  required bool active,
  required bool turnOn,
  required bool viewOnly,
  required bool permitted,
}) =>
    active != turnOn && (!turnOn || (permitted && !viewOnly));

const _purple = Color(0xff5b3fd1);
const _purpleLight = Color(0xff8b74ff);
const _teal = Color(0xff087d74);
const _mint = Color(0xff08b49c);
const _mintBright = Color(0xff2ad4b8);

Color _accent(BuildContext context) =>
    Theme.of(context).brightness == Brightness.dark ? _mintBright : _teal;

Color _brandPurple(BuildContext context) =>
    Theme.of(context).brightness == Brightness.dark ? _purpleLight : _purple;

class ReachConnectionProgress extends StatelessWidget {
  const ReachConnectionProgress({
    super.key,
    required this.brand,
    required this.title,
    required this.peer,
    this.detail,
  });

  final String brand;
  final String title;
  final String peer;
  final String? detail;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final dark = theme.brightness == Brightness.dark;
    final accent = dark ? _mintBright : _mint;
    final brandColor = _brandPurple(context);
    return SizedBox(
      width: 348,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            Container(
              width: 30,
              height: 30,
              decoration: BoxDecoration(
                color: dark ? const Color(0xFF2B2A40) : const Color(0xFFF3F2FC),
                borderRadius: BorderRadius.circular(8),
              ),
              padding: const EdgeInsets.all(4),
              child: Image.asset('assets/icon.png', height: 22, width: 22),
            ),
            const SizedBox(width: 10),
            Text(brand,
                style: theme.textTheme.titleSmall?.copyWith(
                  color: brandColor,
                  fontWeight: FontWeight.w700,
                )),
          ]),
          const SizedBox(height: 18),
          Semantics(
            liveRegion: true,
            header: true,
            child: Text(title,
                style: theme.textTheme.titleLarge?.copyWith(
                  fontWeight: FontWeight.w700,
                )),
          ),
          if (peer.isNotEmpty) ...[
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
              decoration: BoxDecoration(
                color: dark ? const Color(0xFF2B2A40) : const Color(0xFFF5F6FB),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: theme.dividerColor),
              ),
              child: Row(children: [
                Icon(Icons.desktop_windows_outlined, size: 16, color: accent),
                const SizedBox(width: 8),
                Expanded(
                  child: SelectableText(
                    peer,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                ),
              ]),
            ),
          ],
          if (detail != null && detail!.isNotEmpty) ...[
            const SizedBox(height: 10),
            SelectableText(detail!, style: theme.textTheme.bodySmall),
          ],
          const SizedBox(height: 18),
          if (!MediaQuery.of(context).disableAnimations)
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: LinearProgressIndicator(
                minHeight: 4,
                color: accent,
                backgroundColor:
                    dark ? const Color(0xFF323148) : const Color(0xFFE8E7F2),
              ),
            )
          else
            Container(
              height: 4,
              decoration: BoxDecoration(
                color: accent,
                borderRadius: BorderRadius.circular(4),
              ),
            ),
        ],
      ),
    );
  }
}

/// Every live client must be a desktop session with a rendered disconnect control.
/// Null denotes an unapproved or non-desktop connection.
bool canHandOffRequests(Iterable<int?> ids, bool Function(int) displayed) {
  var any = false;
  for (final id in ids) {
    if (id == null || !displayed(id)) return false;
    any = true;
  }
  return any;
}

class ReachRequestFrame extends StatelessWidget {
  const ReachRequestFrame({super.key, required this.identity, this.permissions, required this.actions});
  final Widget identity, actions;
  final Widget? permissions;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return DecoratedBox(
      decoration: BoxDecoration(gradient: LinearGradient(
        begin: Alignment.topLeft, end: Alignment.bottomRight,
        colors: dark ? const [Color(0xff302847), Color(0xff211f33)]
            : const [Color(0xffe7e3fc), Color(0xfff5f3ff)],
      )),
      child: Container(
        margin: const EdgeInsets.all(8),
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
        decoration: BoxDecoration(
          color: dark ? const Color(0xff1e1d2d) : Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: dark ? const Color(0xff39364d) : const Color(0xffe6e4f4)),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Expanded(child: SingleChildScrollView(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              identity, if (permissions != null) permissions!,
            ]),
          )),
          actions,
        ]),
      ),
    );
  }
}

class ReachSessionIdentity extends StatelessWidget {
  const ReachSessionIdentity({
    super.key,
    required this.state,
    required this.name,
    required this.peer,
    required this.mode,
    this.badge,
    this.fingerprint,
    this.elapsed,
    this.action,
  });

  final String state;
  final String name;
  final String peer;
  final String mode;
  final String? badge;
  final String? fingerprint;
  final Widget? elapsed;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final dark = theme.brightness == Brightness.dark;
    final accent = _accent(context);
    final pillBg = dark ? const Color(0xFF193834) : const Color(0xFFE7FBF4);
    final muted = dark ? const Color(0xFFA1A0B5) : const Color(0xFF6C6880);
    final metaParts = <String>[
      if (peer.isNotEmpty) peer,
      if (fingerprint != null && fingerprint!.isNotEmpty) fingerprint!,
      if (mode.isNotEmpty) mode,
    ];
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
        decoration: BoxDecoration(
          color: dark ? const Color(0xff29263c) : const Color(0xfff6f5fc),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Row(children: [
          Image.asset('assets/icon.png', width: 18, height: 18),
          const SizedBox(width: 8),
          Expanded(
            child: Semantics(
              liveRegion: true,
              child: Text(
                state,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleSmall?.copyWith(
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
          if (elapsed != null)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: pillBg,
                borderRadius: BorderRadius.circular(999),
              ),
              child: DefaultTextStyle.merge(
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: accent,
                  fontFeatures: const [FontFeature.tabularFigures()],
                ),
                child: elapsed!,
              ),
            )
          else if (badge != null && badge!.isNotEmpty)
            Flexible(child: Align(alignment: Alignment.centerRight, child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: pillBg,
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                badge!,
                maxLines: 2, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w600,
                  color: accent,
                ),
              ),
            ))),
          if (action != null) ...[
            const SizedBox(width: 4),
            action!,
          ],
        ]),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(4, 12, 4, 10),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (name.isNotEmpty)
            Tooltip(
              message: name,
              child: Text(
                name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleLarge?.copyWith(
                  fontSize: 20,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          if (metaParts.isNotEmpty) ...[
            const SizedBox(height: 4),
            Wrap(
              spacing: 8,
              runSpacing: 2,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                if (peer.isNotEmpty)
                  SelectableText(
                    peer,
                    style: theme.textTheme.bodySmall?.copyWith(
                      fontSize: 12.5,
                      color: muted,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                if (fingerprint != null && fingerprint!.isNotEmpty)
                  Text(
                    '· $fingerprint',
                    style: theme.textTheme.bodySmall?.copyWith(
                      fontSize: 12.5,
                      color: muted,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                if (mode.isNotEmpty)
                  Text(
                    '· $mode',
                    style: theme.textTheme.bodySmall?.copyWith(
                      fontSize: 12.5,
                      color: muted,
                    ),
                  ),
              ],
            ),
          ],
        ]),
      ),
    ]);
  }
}

class ReachPermissionTile extends StatelessWidget {
  const ReachPermissionTile({
    super.key,
    required this.icon,
    required this.label,
    required this.hint,
    required this.enabled,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final String hint;
  final bool enabled;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final dark = theme.brightness == Brightness.dark;
    final fg = enabled
        ? _accent(context)
        : (dark ? const Color(0xFF9390A8) : const Color(0xFF7B7791));
    final bg = enabled
        ? (dark ? const Color(0xFF173632) : const Color(0xFFE9FBF5))
        : (dark ? const Color(0xFF262538) : const Color(0xFFF6F7FB));
    final borderColor = enabled
        ? (dark ? const Color(0xFF255B53) : const Color(0xFFB5EFE0))
        : (dark ? const Color(0xFF35344A) : const Color(0xFFE7E6F2));
    final radius = BorderRadius.circular(10);
    return Semantics(
      label: label,
      toggled: enabled,
      enabled: onTap != null,
      button: true,
      child: Tooltip(
        message: hint,
        excludeFromSemantics: true,
        child: Material(
          color: bg,
          shape: RoundedRectangleBorder(
            borderRadius: radius,
            side: BorderSide(color: borderColor, width: 1),
          ),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            borderRadius: radius,
            onTap: onTap,
            child: ExcludeSemantics(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(
                      enabled ? Icons.check_rounded : Icons.remove_rounded,
                      size: 14,
                      color: fg,
                    ),
                    const SizedBox(width: 4),
                    Flexible(
                      child: Text(
                        label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.labelSmall?.copyWith(
                          color: fg,
                          fontSize: 12,
                          fontWeight:
                              enabled ? FontWeight.w600 : FontWeight.w500,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The host decides which actions are available for this particular request.
class ReachApprovalActions extends StatelessWidget {
  const ReachApprovalActions({
    super.key,
    required this.rejectLabel,
    required this.allowLabel,
    required this.rememberLabel,
    required this.remember,
    required this.onReject,
    this.onAllow,
    this.onRemember,
    this.safetyNote,
    this.confirming = false,
  });

  final String rejectLabel, allowLabel, rememberLabel;
  final String? safetyNote;
  final bool remember, confirming;
  final VoidCallback onReject;
  final VoidCallback? onAllow;
  final ValueChanged<bool>? onRemember;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final dark = theme.brightness == Brightness.dark;
    final allowBg = dark ? const Color(0xFF0A9D88) : const Color(0xFF007D72);
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 6, 4, 8),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        if (onRemember == null && safetyNote != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: Row(children: [
              Icon(Icons.shield_outlined, size: 17, color: _brandPurple(context)),
              const SizedBox(width: 8),
              Expanded(child: Text(safetyNote!, style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant, fontSize: 13))),
            ]),
          ),
        if (onRemember != null)
          Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
            decoration: BoxDecoration(
              color: dark ? const Color(0xFF262538) : const Color(0xFFF6F7FB),
              borderRadius: BorderRadius.circular(11),
              border: Border.all(color: dark ? const Color(0xff47425e) : const Color(0xffe4e2ef)),
            ),
            child: CheckboxListTile(
              value: remember,
              activeColor: _brandPurple(context),
              checkColor: Colors.white,
              onChanged:
                  confirming ? null : (value) => onRemember!(value == true),
              title: Text(
                rememberLabel,
                style: theme.textTheme.bodyMedium?.copyWith(
                  fontSize: 13,
                  fontWeight: FontWeight.w500,
                ),
              ),
              contentPadding: const EdgeInsets.symmetric(horizontal: 4),
              controlAffinity: ListTileControlAffinity.leading,
              dense: true,
              visualDensity: VisualDensity.compact,
            ),
          ),
        Row(children: [
          Expanded(
            flex: 2,
            child: SizedBox(
              height: 44,
              child: OutlinedButton(
                style: OutlinedButton.styleFrom(
                  backgroundColor:
                      dark ? const Color(0xFF2B2A40) : const Color(0xFFF3F4FA),
                  foregroundColor:
                      dark ? const Color(0xFFF3F4F8) : const Color(0xFF2D2B42),
                  side: BorderSide(color: dark ? const Color(0xff47425e) : const Color(0xffe4e2ef)),
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(11)),
                ),
                onPressed: onReject,
                child: Text(
                  rejectLabel,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
              ),
            ),
          ),
          if (onAllow != null) ...[
            const SizedBox(width: 10),
            Expanded(
              flex: 3,
              child: SizedBox(
                height: 44,
                child: FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: allowBg,
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(11)),
                  ),
                  onPressed: confirming ? null : onAllow,
                  child: Text(
                    allowLabel,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    softWrap: false,
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                ),
              ),
            ),
          ],
        ]),
      ]),
    );
  }
}

/// Gives every menu label the same starting edge, including rows with custom icons.
class ReachMenuIcon extends StatelessWidget {
  const ReachMenuIcon(this.icon, {super.key});

  final Widget icon;

  @override
  Widget build(BuildContext context) =>
      SizedBox.square(dimension: 20, child: Center(child: icon));
}

/// Compact live telemetry pill shown in the active remote session title bar.
class ReachLiveStatusPill extends StatelessWidget {
  const ReachLiveStatusPill({
    super.key,
    required this.pathLabel,
    required this.isDirect,
    required this.elapsedText,
    this.delay,
    this.fps,
    this.codec,
    this.tooltip,
    this.onTap,
  });

  final String pathLabel;
  final bool isDirect;
  final String elapsedText;
  final String? delay;
  final String? fps;
  final String? codec;
  final String? tooltip;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final dark = theme.brightness == Brightness.dark;
    final ms = int.tryParse(RegExp(r'^[0-9]+').firstMatch(delay?.trim() ?? '')?.group(0) ?? '');
    final dotColor = switch (ms) {
      null => theme.disabledColor,
      <= 80 => dark ? _mintBright : _mint,
      <= 150 => const Color(0xffc68b00),
      _ => theme.colorScheme.error,
    };
    final bg = dark ? const Color(0xFF28273B) : const Color(0xFFF2F3FA);
    final fg = theme.colorScheme.onSurface;
    final muted = theme.colorScheme.onSurfaceVariant;
    final cleanDelay = (delay ?? '').trim();
    final cleanFps = (fps ?? '').trim();
    final cleanCodec = (codec ?? '').trim();
    final parts = <String>[
      if (cleanDelay.isNotEmpty)
        cleanDelay.toLowerCase().contains('ms') ? cleanDelay : '${cleanDelay}ms',
      if (cleanFps.isNotEmpty)
        cleanFps.toLowerCase().contains('fps') ? cleanFps : '$cleanFps FPS',

    ];
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 6),
      child: Tooltip(
        message: [
          if (tooltip != null) tooltip!,
          [if (cleanCodec.isNotEmpty) cleanCodec, elapsedText].join(' · '),
        ].join('\n'),
        child: Material(
          color: bg,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(999),
            side: BorderSide(color: theme.dividerColor),
          ),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                Container(
                  width: 7,
                  height: 7,
                  decoration: BoxDecoration(color: dotColor, shape: BoxShape.circle),
                ),
                const SizedBox(width: 6),
                Text(
                  pathLabel,
                  style: theme.textTheme.labelSmall?.copyWith(
                    color: fg,
                    fontWeight: FontWeight.w700,
                    fontSize: 11.5,
                  ),
                ),
                for (final part in parts) ...[
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 5),
                    child: Text('·', style: TextStyle(color: muted, fontSize: 11.5)),
                  ),
                  Text(
                    part,
                    style: theme.textTheme.labelSmall?.copyWith(
                      color: muted,
                      fontWeight: FontWeight.w600,
                      fontSize: 11.5,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                ],
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

/// Fixed title-bar actions for the active controller session.
class ReachSessionBar extends StatelessWidget {
  const ReachSessionBar({super.key, required this.label, required this.disconnectLabel,
    required this.onDisconnect, required this.onOpen, required this.controls});

  final String label, disconnectLabel;
  final VoidCallback onDisconnect, onOpen;
  final List<Widget> controls;

  @override
  Widget build(BuildContext context) {
    final compact = MediaQuery.sizeOf(context).width < 740;
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final itemStyle = ButtonStyle(
      alignment: AlignmentDirectional.centerStart,
      minimumSize: const WidgetStatePropertyAll(Size(196, 30)),
      visualDensity: VisualDensity.standard,
      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
      padding: const WidgetStatePropertyAll(EdgeInsets.symmetric(horizontal: 12)),
      iconSize: const WidgetStatePropertyAll(17),
      textStyle: WidgetStatePropertyAll(theme.textTheme.bodyMedium),
      shape: WidgetStatePropertyAll(RoundedRectangleBorder(borderRadius: BorderRadius.circular(5))),
    );
    final menuStyle = MenuStyle(
      padding: const WidgetStatePropertyAll(EdgeInsets.symmetric(horizontal: 4, vertical: 3)),
      backgroundColor: WidgetStatePropertyAll(colors.surface),
      surfaceTintColor: const WidgetStatePropertyAll(Colors.transparent),
      elevation: const WidgetStatePropertyAll(4),
      shape: WidgetStatePropertyAll(RoundedRectangleBorder(borderRadius: BorderRadius.circular(9))),
    );
    return Theme(
      data: theme.copyWith(menuButtonTheme: MenuButtonThemeData(style: itemStyle),
          menuTheme: MenuThemeData(style: menuStyle)),
      child: MenuAnchor(
        consumeOutsideTap: true,
        onOpen: onOpen,
        style: menuStyle,
        menuChildren: [
          ...controls,
          MenuItemButton(
            style: itemStyle.copyWith(foregroundColor: WidgetStatePropertyAll(colors.error)),
            leadingIcon: const ReachMenuIcon(Icon(Icons.logout_rounded)),
            onPressed: onDisconnect,
            child: Text(disconnectLabel),
          ),
        ],
        builder: (context, controller, _) {
          void toggle() => controller.isOpen ? controller.close() : controller.open();
          const icon = Icon(Icons.tune_rounded, size: 16);
          final style = TextButton.styleFrom(
            foregroundColor: colors.onSurface,
            backgroundColor: controller.isOpen ? colors.onSurface.withOpacity(.09) : null,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(7)),
          );
          return compact
              ? IconButton(tooltip: label, onPressed: toggle, icon: icon)
              : TextButton.icon(style: style, onPressed: toggle, icon: icon, label: Text(label));
        },
      ),
    );
  }
}

class ReachHostStatus extends StatefulWidget {
  const ReachHostStatus({super.key, required this.translateLabel, required this.readDevices,
      this.onDisplayed, required this.onSessionStart, required this.onDisconnect, required this.home});

  final String Function(String) translateLabel;
  final Future<String> Function() readDevices;
  final ValueChanged<Set<int>>? onDisplayed;
  final Future<void> Function() onSessionStart;
  final Future<void> Function(List<int>) onDisconnect;
  final Widget home;

  @override
  State<ReachHostStatus> createState() => _ReachHostStatusState();
}

class _ReachHostStatusState extends State<ReachHostStatus> {
  Timer? _timer;
  List<_HostPeer> _devices = [];
  bool _expanded = false;
  int _missedReads = 0;
  bool _presented = false;
  void _publish() {
    widget.onDisplayed?.call(_devices.expand((d) => d.connections).toSet());
  }

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  Future<void> _refresh() async {
    try {
      final raw = await widget.readDevices();
      if (!mounted) return;
      if (raw.isEmpty) throw const FormatException('Missing session snapshot');
      final devices = (jsonDecode(raw) as List)
          .map((row) => _HostPeer(row['id'], row['name'], row['seconds'],
              List<int>.from(row['connections'] ?? const []), row['rtt_ms'] as int?)).toList();
      _missedReads = 0;
      if (_devices.isEmpty && devices.isEmpty) return;
      final started = _devices.isEmpty && devices.isNotEmpty;
      setState(() {
        _devices = devices;
        if (started || devices.isEmpty) _expanded = started;
      });
      if (devices.isEmpty) {
        _presented = false;
        _publish();
      } else {
        if (!_presented) await widget.onSessionStart();
        if (!mounted) return;
        await WidgetsBinding.instance.endOfFrame;
        if (!mounted) return;
        _presented = true;
        _publish();
      }
    } on Exception {
      // Allow a transient IPC failure, but remove stale device data on service shutdown.
      if (mounted && ++_missedReads >= 2 && _devices.isNotEmpty) {
        setState(() {
          _presented = false;
          widget.onDisplayed?.call(<int>{});
          _devices = [];
          _expanded = false;
        });
      }
    } finally {
      if (mounted) _timer = Timer(Duration(seconds: _devices.isEmpty ? 2 : 1), _refresh);
    }
  }

  @override
  void dispose() {
    widget.onDisplayed?.call(<int>{});
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final tr = widget.translateLabel;
    final theme = Theme.of(context);
    final dark = theme.brightness == Brightness.dark;
    final secondary = dark ? Colors.white70 : const Color(0xff646b76);
    final signal = dark ? _mint : const Color(0xff00a98e);
    final danger = dark ? theme.colorScheme.error : const Color(0xffcf2626);
    final open = _devices.isNotEmpty && _expanded;
    return IndexedStack(index: open ? 1 : 0, sizing: StackFit.expand, children: [
        _SidebarSession(
          count: open ? 0 : _devices.length,
          expand: _expand,
          translateLabel: tr,
          child: widget.home,
        ),
        if (open) ColoredBox(
          color: dark ? const Color(0xFF151521) : const Color(0xFFF8F9FD),
          child: SafeArea(child: Padding(
            padding: const EdgeInsets.fromLTRB(24, 16, 24, 8),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Expanded(child: Align(
                alignment: const Alignment(0, -.36),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 634),
                  child: SingleChildScrollView(child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Icon(Icons.circle, size: 16, color: signal),
                      const SizedBox(width: 12),
                      Flexible(child: Text(tr('Remote assistance in progress'),
                          style: theme.textTheme.titleMedium?.copyWith(
                            fontSize: 22, height: 1.25, fontWeight: FontWeight.w600))),
                    ]),
                    const SizedBox(height: 24),
                    Text(_devices.length == 1
                        ? tr('{} is controlling this computer').replaceFirst('{}', _devices.first.label)
                        : tr('Connected devices: {}').replaceFirst('{}', '${_devices.length}'),
                        style: theme.textTheme.headlineSmall?.copyWith(
                            fontSize: 36, height: 1.2, fontWeight: FontWeight.w700)),
                    for (final device in _devices) ...[
                      const SizedBox(height: 22),
                      if (_devices.length > 1)
                        Padding(padding: const EdgeInsets.only(bottom: 6), child: Text(device.label)),
                      Container(
                        width: double.infinity,
                        decoration: BoxDecoration(
                          color: dark ? const Color(0xFF232234) : Colors.white,
                          border: Border.all(color: theme.dividerColor),
                          borderRadius: BorderRadius.circular(14),
                        ),
                        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 20),
                        child: Wrap(alignment: WrapAlignment.spaceBetween, spacing: 14, runSpacing: 10, crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            _LatencyLink(rtt: device.rtt, translateLabel: tr,
                                normal: signal, divider: secondary.withOpacity(.45)),
                            Wrap(spacing: 14, crossAxisAlignment: WrapCrossAlignment.center, children: [
                              Text(tr('Connection duration'), style: theme.textTheme.bodyLarge?.copyWith(
                                fontSize: 18, color: secondary, fontWeight: FontWeight.w600)),
                              Text(_elapsed(device.seconds), style: theme.textTheme.titleLarge?.copyWith(
                                fontSize: 30, height: 1.2, fontWeight: FontWeight.w700,
                                fontFeatures: const [FontFeature.tabularFigures()])),
                            ]),
                            OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(
                                backgroundColor: dark ? const Color(0xFF3A1D28) : const Color(0xFFFEF2F2),
                                foregroundColor: danger,
                                side: BorderSide(color: danger.withOpacity(.4)),
                                minimumSize: const Size(0, 40),
                                padding: const EdgeInsets.symmetric(horizontal: 17, vertical: 6),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                                visualDensity: VisualDensity.standard,
                                textStyle: theme.textTheme.labelLarge?.copyWith(fontSize: 16, fontWeight: FontWeight.w600)),
                              icon: const Icon(Icons.link_off, size: 19),
                              label: Text(tr('Disconnect')),
                              onPressed: device.connections.isEmpty ? null :
                                  () => widget.onDisconnect(device.connections),
                            ),
                          ])),
                    ],
                  ])),
                ),
              )),
              Align(alignment: AlignmentDirectional.centerEnd, child: TextButton.icon(
                style: TextButton.styleFrom(foregroundColor: secondary,
                    textStyle: theme.textTheme.labelLarge?.copyWith(fontSize: 16, fontWeight: FontWeight.w600)),
                onPressed: () => setState(() => _expanded = false),
                icon: const Icon(Icons.expand_more), label: Text(tr('Collapse session view')))),
            ]),
          )),
        ),
    ]);
  }

  void _expand() => setState(() => _expanded = true);
}

class _SidebarSession extends InheritedWidget {
  const _SidebarSession({required this.count, required this.expand,
      required this.translateLabel, required super.child});
  final int count;
  final VoidCallback expand;
  final String Function(String) translateLabel;

  @override
  bool updateShouldNotify(_SidebarSession old) =>
      count != old.count || translateLabel != old.translateLabel || expand != old.expand;
}

class ReachHostSidebarCard extends StatelessWidget {
  const ReachHostSidebarCard({super.key});

  @override
  Widget build(BuildContext context) {
    final session = context.dependOnInheritedWidgetOfExactType<_SidebarSession>();
    if (session == null || session.count == 0) return const SizedBox.shrink();
    final title = session.translateLabel('This computer is being controlled');
    final detail = session.translateLabel('Connected devices: {}')
        .replaceFirst('{}', '${session.count}');
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(8, 8, 8, 4),
      child: LayoutBuilder(builder: (context, constraints) {
        final compact = constraints.maxWidth < 100;
        final label = '$title. $detail';
        return Semantics(button: true, label: label, child: Tooltip(
          message: compact ? label : '',
          excludeFromSemantics: true,
          child: Material(
            color: theme.brightness == Brightness.dark
                ? const Color(0xff4c36b5) : const Color(0xff5b3fd1),
            borderRadius: BorderRadius.circular(12),
            clipBehavior: Clip.antiAlias,
            child: InkWell(onTap: session.expand, child: ExcludeSemantics(
              child: compact
                  ? const SizedBox(height: 46, child: Icon(Icons.connected_tv, color: Colors.white))
                  : Padding(padding: const EdgeInsets.fromLTRB(14, 12, 10, 14),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(children: [
                          Expanded(child: Text(title, style: theme.textTheme.titleMedium?.copyWith(
                              color: Colors.white, fontWeight: FontWeight.w600))),
                          const Icon(Icons.open_in_full_rounded, size: 16, color: Colors.white),
                        ]),
                        const SizedBox(height: 7),
                        Text(detail, style: theme.textTheme.bodySmall?.copyWith(color: Colors.white70)),
                      ])),
            )),
          ),
        ));
      }),
    );
  }
}

class _LatencyLink extends StatelessWidget {
  const _LatencyLink({required this.rtt, required this.translateLabel,
      required this.normal, required this.divider});

  final int? rtt;
  final String Function(String) translateLabel;
  final Color normal, divider;

  @override
  Widget build(BuildContext context) {
    final (key, color) = switch (rtt) {
      null => ('Measuring round-trip latency', Theme.of(context).disabledColor),
      <= 80 => ('Round-trip latency {} ms · Low', normal),
      <= 150 => ('Round-trip latency {} ms · Medium', const Color(0xffc68b00)),
      _ => ('Round-trip latency {} ms · High', Theme.of(context).colorScheme.error),
    };
    return Tooltip(
      message: translateLabel(key).replaceFirst('{}', '$rtt'),
      child: ExcludeSemantics(child: Row(mainAxisSize: MainAxisSize.min, children: [
        const Icon(Icons.desktop_windows_outlined, size: 36),
        Padding(padding: const EdgeInsets.symmetric(horizontal: 4),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            for (var i = 0; i < 7; i++)
              Padding(padding: const EdgeInsets.symmetric(horizontal: 1.5),
                child: DecoratedBox(decoration: BoxDecoration(shape: BoxShape.circle, color: color),
                  child: const SizedBox.square(dimension: 4))),
          ])),
        const Icon(Icons.desktop_windows_outlined, size: 36),
        const SizedBox(width: 22),
        SizedBox(height: 37, child: VerticalDivider(width: 1, color: divider)),
      ])),
    );
  }
}

class _HostPeer {
  const _HostPeer(this.id, this.name, this.seconds, this.connections, this.rtt);
  final String id, name;
  final int seconds;
  final List<int> connections;
  final int? rtt;
  String get label => name.isEmpty ? id : name;
}

String _elapsed(int seconds) {
  String digits(int n) => n.toString().padLeft(2, '0');
  return '${digits(seconds ~/ 3600)}:${digits(seconds ~/ 60 % 60)}:${digits(seconds % 60)}';
}

part of 'reach_session.dart';

class ReachRequestFrame extends StatelessWidget {
  const ReachRequestFrame(
      {super.key,
      required this.identity,
      this.permissions,
      required this.actions});
  final Widget identity, actions;
  final Widget? permissions;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return DecoratedBox(
      decoration: BoxDecoration(
          gradient: LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: dark
            ? const [Color(0xff302847), Color(0xff211f33)]
            : const [Color(0xffefedfc), Color(0xfff7f8ff)],
      )),
      child: Container(
        margin: const EdgeInsets.all(8),
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
        decoration: BoxDecoration(
          color: dark ? const Color(0xff1e1d2d) : Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
              color: dark ? const Color(0xff39364d) : const Color(0xffe6e4f4)),
        ),
        child:
            Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Expanded(
              child: SingleChildScrollView(
            child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  identity,
                  if (permissions != null) permissions!,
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
    final accent = badge != null ? _brandPurple(context) : _accent(context);
    final pillBg = badge != null
        ? (dark ? const Color(0xff3c335c) : const Color(0xffede9ff))
        : dark
            ? const Color(0xFF193834)
            : const Color(0xFFE7FBF4);
    final muted = dark ? const Color(0xFFA1A0B5) : const Color(0xFF6C6880);
    final metaParts = <String>[
      if (peer.isNotEmpty) peer,
      if (fingerprint != null && fingerprint!.isNotEmpty) fingerprint!,
      if (mode.isNotEmpty) mode,
    ];
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Container(
        padding: badge == null
            ? const EdgeInsets.symmetric(horizontal: 10, vertical: 7)
            : const EdgeInsets.fromLTRB(4, 6, 4, 10),
        decoration: BoxDecoration(
          color: badge == null
              ? (dark ? const Color(0xff29263c) : const Color(0xfff6f5fc))
              : Colors.transparent,
          borderRadius: BorderRadius.circular(10),
        ),
        child: Row(children: [
          if (badge == null)
            Image.asset('assets/icon.png', width: 22, height: 22)
          else
            Icon(Icons.devices_rounded, size: 21, color: accent),
          const SizedBox(width: 8),
          Expanded(
            child: Semantics(
              liveRegion: true,
              child: Text(
                state,
                maxLines: badge == null ? 1 : 2,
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
            Flexible(
                child: Align(
                    alignment: Alignment.centerRight,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: pillBg,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        badge!,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        textAlign: TextAlign.center,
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
        padding: const EdgeInsets.fromLTRB(4, 4, 4, 12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (name.isNotEmpty)
            Row(children: [
              Expanded(
                  child: Tooltip(
                message: name,
                child: Text(
                  name,
                  maxLines: badge == null ? 1 : 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontSize: 20,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              )),
            ]),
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

/// Share each row equally, including the final row. The parent scrolls the
/// identity and permissions together and keeps the decisions in view.
class ReachPermissionGrid extends StatelessWidget {
  const ReachPermissionGrid({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    const gap = 8.0;
    final minWidth = MediaQuery.textScalerOf(context).scale(60) + 32;
    return LayoutBuilder(builder: (_, bounds) {
      final count = ((bounds.maxWidth + gap) / (minWidth + gap))
          .floor()
          .clamp(1, 4)
          .toInt();
      return Column(children: [
        for (var i = 0; i < children.length; i += count) ...[
          if (i > 0) const SizedBox(height: gap),
          IntrinsicHeight(
            child:
                Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              for (var j = i; j < i + count && j < children.length; j++) ...[
                if (j > i) const SizedBox(width: gap),
                Expanded(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(minHeight: 38),
                    child: children[j],
                  ),
                ),
              ],
            ]),
          ),
        ],
      ]);
    });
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
                        maxLines: 2,
                        textAlign: TextAlign.center,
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
    required this.onReject,
    this.onAllow,
    this.safetyNote,
    this.confirming = false,
  });

  final String rejectLabel, allowLabel;
  final String? safetyNote;
  final bool confirming;
  final VoidCallback onReject;
  final VoidCallback? onAllow;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final dark = theme.brightness == Brightness.dark;
    final allowBg = dark ? const Color(0xff6b50dc) : _purple;
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 6, 4, 8),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        if (safetyNote != null)
          Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
            decoration: BoxDecoration(
              color: dark ? const Color(0xff2e2946) : const Color(0xfff5f3ff),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Row(children: [
              Icon(Icons.shield_outlined,
                  size: 18, color: _brandPurple(context)),
              const SizedBox(width: 8),
              Expanded(
                  child: Text(safetyNote!,
                      style: theme.textTheme.bodyMedium?.copyWith(
                          color: theme.colorScheme.onSurface, fontSize: 13))),
            ]),
          ),
        IntrinsicHeight(
            child:
                Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Expanded(
            flex: 2,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 44),
              child: OutlinedButton(
                style: OutlinedButton.styleFrom(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
                  backgroundColor:
                      dark ? const Color(0xFF2B2A40) : const Color(0xFFF3F4FA),
                  foregroundColor:
                      dark ? const Color(0xFFF3F4F8) : const Color(0xFF2D2B42),
                  side: BorderSide(
                      color: dark
                          ? const Color(0xff47425e)
                          : const Color(0xffe4e2ef)),
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(11)),
                ),
                onPressed: onReject,
                child: Text(
                  rejectLabel,
                  textAlign: TextAlign.center,
                  maxLines: 2,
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
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 44),
                child: FilledButton(
                  style: FilledButton.styleFrom(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
                    backgroundColor: allowBg,
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(11)),
                  ),
                  onPressed: confirming ? null : onAllow,
                  child: Text(
                    allowLabel,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                ),
              ),
            ),
          ],
        ])),
      ]),
    );
  }
}

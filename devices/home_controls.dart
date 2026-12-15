import 'dart:io' show File, Platform, Process, ProcessStartMode;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

/// Keep the device number, code and primary action on one center line, even
/// when a translated heading wraps or the code has a refresh explanation.
class YoriDeviceDetails extends StatelessWidget {
  const YoriDeviceDetails({
    super.key,
    required this.idLabel,
    required this.idValue,
    this.idAction,
    required this.codeLabel,
    required this.codeValue,
    required this.codeHint,
    required this.action,
    this.longAction = false,
  });

  final Widget idLabel, idValue, codeLabel, codeValue, codeHint, action;
  final Widget? idAction;
  final bool longAction;

  @override
  Widget build(BuildContext context) {
    final scale = MediaQuery.textScalerOf(context).scale(14) / 14;
    return LayoutBuilder(builder: (context, box) {
      final width = box.maxWidth;
      if (width < 440 || scale > 1.45) {
        return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          idLabel,
          idValue,
          if (idAction != null) idAction!,
          const SizedBox(height: 14),
          codeLabel,
          codeValue,
          codeHint,
          const SizedBox(height: 12),
          action,
        ]);
      }

      // Reserve room for the widest action before dividing the space.
      final inline = scale <= 1.2 &&
          width >= (longAction ? 598 : 538) * scale.clamp(1.0, 1.2);
      const empty = SizedBox.shrink();
      final divider = TableCell(
        verticalAlignment: TableCellVerticalAlignment.fill,
        child: VerticalDivider(color: Theme.of(context).dividerColor),
      );
      Widget heading(Widget child) =>
          Padding(padding: const EdgeInsets.only(bottom: 4), child: child);
      return Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
        Table(
          defaultVerticalAlignment: TableCellVerticalAlignment.middle,
          columnWidths: {
            0: const FlexColumnWidth(46),
            1: FixedColumnWidth(width < 680 ? 22 : 36),
            2: const FlexColumnWidth(54),
            if (inline) 3: const IntrinsicColumnWidth(),
          },
          children: [
            TableRow(children: [
              heading(idLabel),
              divider,
              heading(codeLabel),
              if (inline) empty,
            ]),
            TableRow(children: [
              idValue,
              divider,
              codeValue,
              if (inline)
                Padding(
                    padding: const EdgeInsetsDirectional.only(start: 8),
                    child: action),
            ]),
            TableRow(children: [
              idAction ?? empty,
              empty,
              codeHint,
              if (inline) empty,
            ]),
          ],
        ),
        if (!inline) ...[const SizedBox(height: 8), action],
      ]);
    });
  }
}

/// File transfer can start from a new ID without creating a control session.
class YoriFileTransferButton extends StatelessWidget {
  const YoriFileTransferButton({
    super.key,
    required this.size,
    required this.label,
    required this.onPressed,
  });

  final double size;
  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Tooltip(
      message: label,
      child: SizedBox.square(
        dimension: size,
        child: OutlinedButton(
          onPressed: onPressed,
          style: OutlinedButton.styleFrom(
            padding: EdgeInsets.zero,
            foregroundColor: theme.colorScheme.primary,
            backgroundColor: theme.brightness == Brightness.dark
                ? const Color(0xFF2B2A40)
                : const Color(0xFFF5F6FB),
            side: BorderSide(color: theme.dividerColor),
            shape:
                RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
          ),
          child: const Icon(Icons.folder_open_rounded, size: 21),
        ),
      ),
    );
  }
}

/// Show the optional companion only when it is installed next to YoriDesk.
/// Never resolve a program from a peer, the working directory or PATH.
class YoriPhoneButton extends StatelessWidget {
  const YoriPhoneButton({super.key});

  static final File? _companion = _findCompanion();

  static File? _findCompanion() {
    if (kIsWeb || !Platform.isWindows) return null;
    final root = File(Platform.resolvedExecutable).parent.uri;
    final file = File.fromUri(root.resolve('phone/YoriPhone.exe'));
    return file.existsSync() ? file : null;
  }

  @override
  Widget build(BuildContext context) {
    final file = _companion;
    if (file == null) return const SizedBox.shrink();
    final lang = Localizations.localeOf(context).languageCode;
    final label = lang == 'zh'
        ? 'iPhone 反控'
        : lang == 'ja'
            ? 'iPhone 操作'
            : 'Control iPhone';
    return TextButton.icon(
      icon: const Icon(Icons.phone_iphone_rounded, size: 17),
      label: Text(label),
      onPressed: () async {
        try {
          await Process.start(file.path, const [],
              workingDirectory: file.parent.path,
              mode: ProcessStartMode.detached,
              runInShell: false);
        } on Exception {
          if (!context.mounted) return;
          final message = lang == 'zh'
              ? '无法启动 iPhone 反控，请检查组件是否完整。'
              : lang == 'ja'
                  ? 'iPhone 操作を起動できません。'
                  : 'Could not start iPhone control.';
          ScaffoldMessenger.maybeOf(context)
              ?.showSnackBar(SnackBar(content: Text(message)));
        }
      },
    );
  }
}

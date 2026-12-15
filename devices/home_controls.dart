import 'dart:io' show Platform;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

import 'phone_host.dart';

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

class YoriPhoneButton extends StatefulWidget {
  const YoriPhoneButton({super.key});

  @override
  State<YoriPhoneButton> createState() => _YoriPhoneButtonState();
}

class _YoriPhoneButtonState extends State<YoriPhoneButton> {
  static final _host = PhoneHost.installed();
  bool opening = false;

  @override
  Widget build(BuildContext context) {
    if (kIsWeb || !Platform.isWindows) return const SizedBox.shrink();
    final lang = Localizations.localeOf(context).languageCode;
    final label = lang == 'zh'
        ? 'iPhone 反控'
        : lang == 'ja'
            ? 'iPhone 操作'
            : 'Control iPhone';
    return TextButton.icon(
      icon: opening
          ? const SizedBox.square(
              dimension: 17, child: CircularProgressIndicator(strokeWidth: 2))
          : const Icon(Icons.phone_iphone_rounded, size: 17),
      label: Text(label),
      onPressed: opening
          ? null
          : () async {
              setState(() => opening = true);
              try {
                await _host.open();
              } catch (_) {
                if (!mounted) return;
                final message = lang == 'zh'
                    ? '无法打开 iPhone 反控，请使用最新版 YoriDesk 安装包修复客户端。'
                    : lang == 'ja'
                        ? 'iPhone 操作を開けません。最新版のインストーラーで修復してください。'
                        : 'Cannot open iPhone control. Repair YoriDesk with the latest installer.';
                ScaffoldMessenger.maybeOf(context)
                    ?.showSnackBar(SnackBar(content: Text(message)));
              } finally {
                if (mounted) setState(() => opening = false);
              }
            },
    );
  }
}

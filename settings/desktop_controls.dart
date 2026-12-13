import 'package:flutter/material.dart';

/// A full-row navigation target with a single, consistently aligned chevron.
class YoriSettingsLink extends StatelessWidget {
  const YoriSettingsLink({
    super.key,
    required this.actionLabel,
    required this.onTap,
    required this.child,
    this.subrow = false,
  });

  final String actionLabel;
  final VoidCallback onTap;
  final Widget child;
  final bool subrow;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final accent = theme.colorScheme.primary;
    final vertical = subrow ? 8.0 : 12.0;
    return Semantics(
      container: true,
      button: true,
      label: actionLabel,
      child: InkWell(
        onTap: onTap,
        borderRadius: subrow
            ? const BorderRadius.vertical(bottom: Radius.circular(12))
            : BorderRadius.circular(12),
        hoverColor: theme.hoverColor,
        focusColor: accent.withOpacity(.10),
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: subrow ? 44 : 68),
          child: Padding(
            // Match the label inset and the center of the dropdown arrow.
            padding: EdgeInsetsDirectional.fromSTEB(
                subrow ? 56 : 18, vertical, 29, vertical),
            child: Row(children: [
              Expanded(child: child),
              const SizedBox(width: 10),
              Icon(Icons.chevron_right_rounded, size: 20, color: accent),
            ]),
          ),
        ),
      ),
    );
  }
}

/// One painted shape for hover, keyboard focus, press and selection.
/// Spacing between tabs belongs to the parent, outside the hit target.
class YoriSettingsTab extends StatelessWidget {
  const YoriSettingsTab({
    super.key,
    required this.label,
    required this.selected,
    required this.onPressed,
  });

  final String label;
  final bool selected;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    return Semantics(
      selected: selected,
      child: TextButton(
        onPressed: onPressed,
        style: TextButton.styleFrom(
          foregroundColor: selected ? colors.primary : colors.onSurfaceVariant,
          textStyle:
              theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600),
          visualDensity: VisualDensity.standard,
          minimumSize: Size.zero,
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(9)),
          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          splashFactory: NoSplash.splashFactory,
        ).copyWith(
          overlayColor: const WidgetStatePropertyAll(Colors.transparent),
          backgroundColor: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.pressed)) {
              return colors.primary.withOpacity(.16);
            }
            if (selected) return colors.primary.withOpacity(.11);
            if (states.contains(WidgetState.hovered)) return theme.hoverColor;
            return Colors.transparent;
          }),
          side: WidgetStateProperty.resolveWith((states) =>
              states.contains(WidgetState.focused)
                  ? BorderSide(color: colors.primary)
                  : BorderSide.none),
        ),
        child: Text(label),
      ),
    );
  }
}

/// Both verification menus use the same density and a trailing selection mark.
/// The anchor keeps its position visible while the menu is open.
class YoriCodeMenu extends StatelessWidget {
  const YoriCodeMenu({
    super.key,
    required this.options,
    required this.current,
    required this.onSelected,
    this.methodLabel,
    this.settingsTooltip,
    this.editLabel,
    this.onEdit,
  });

  final Map<String, String> options;
  final String current;
  final ValueChanged<String>? onSelected;
  final String? methodLabel;
  final String? settingsTooltip;
  final String? editLabel;
  final VoidCallback? onEdit;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final isSettings = settingsTooltip != null;
    final enabled = onSelected != null;
    final accent = enabled ? colors.primary : theme.disabledColor;
    final popup = theme.popupMenuTheme;
    Widget item(String label, VoidCallback action, {bool selected = false}) {
      return Semantics(
        selected: selected,
        child: MenuItemButton(
          autofocus: selected,
          onPressed: enabled ? action : null,
          style: MenuItemButton.styleFrom(
            backgroundColor:
                selected ? colors.primary.withOpacity(.09) : Colors.transparent,
            foregroundColor: selected ? colors.primary : colors.onSurface,
            textStyle: theme.textTheme.bodyMedium?.copyWith(
              fontSize: 14,
              height: 1.35,
              fontWeight: selected ? FontWeight.w600 : FontWeight.w400,
            ),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            minimumSize: const Size(0, 36),
            visualDensity: VisualDensity.standard,
            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
            shape:
                RoundedRectangleBorder(borderRadius: BorderRadius.circular(7)),
            splashFactory: NoSplash.splashFactory,
          ),
          trailingIcon: SizedBox.square(
            dimension: 17,
            child: selected
                ? Icon(Icons.check_rounded, size: 17, color: colors.primary)
                : null,
          ),
          child: Text(label),
        ),
      );
    }

    // Rebuild the trigger on open too. The pinned Flutter version only
    // rebuilds the menu overlay until the next focus or pointer change.
    return StatefulBuilder(
        builder: (context, rebuild) => MenuAnchor(
              onOpen: () => rebuild(() {}),
              consumeOutsideTap: true,
              crossAxisUnconstrained: false,
              alignmentOffset: Offset(0, isSettings ? 9 : 6),
              style: MenuStyle(
                alignment: AlignmentDirectional.bottomStart,
                visualDensity: VisualDensity.standard,
                padding: const WidgetStatePropertyAll(EdgeInsets.all(6)),
                // Cover the full code row (104 + 3 compact 40px buttons)
                // when choosing a method, without covering the device ID.
                minimumSize:
                    WidgetStatePropertyAll(Size(isSettings ? 184 : 224, 0)),
                maximumSize:
                    const WidgetStatePropertyAll(Size(340, double.infinity)),
                elevation: const WidgetStatePropertyAll(5),
                shadowColor: WidgetStatePropertyAll(popup.shadowColor),
                backgroundColor: WidgetStatePropertyAll(colors.surface),
                surfaceTintColor:
                    const WidgetStatePropertyAll(Colors.transparent),
                shape: WidgetStatePropertyAll(RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                  side: BorderSide(color: theme.dividerColor),
                )),
              ),
              menuChildren: [
                for (final entry in options.entries)
                  item(entry.value, () {
                    if (current != entry.key) onSelected?.call(entry.key);
                  }, selected: current == entry.key),
                if (editLabel != null && onEdit != null) ...[
                  const Divider(height: 9, indent: 10, endIndent: 10),
                  item(editLabel!, onEdit!),
                ],
              ],
              builder: (context, controller, _) {
                void toggle() =>
                    controller.isOpen ? controller.close() : controller.open();
                if (isSettings) {
                  return IconButton(
                    tooltip: settingsTooltip,
                    visualDensity: VisualDensity.compact,
                    onPressed: enabled ? toggle : null,
                    icon: Icon(Icons.settings_outlined,
                        size: 18, color: controller.isOpen ? accent : null),
                  );
                }
                return InkWell(
                  borderRadius: BorderRadius.circular(6),
                  onTap: enabled ? toggle : null,
                  child: Wrap(
                    spacing: 6,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      if (methodLabel != null)
                        Text(methodLabel!,
                            style: theme.textTheme.bodyMedium
                                ?.copyWith(color: colors.onSurfaceVariant)),
                      Row(mainAxisSize: MainAxisSize.min, children: [
                        Flexible(
                            child: Text(
                                options[current] ?? options.values.first,
                                style: TextStyle(
                                    color: accent,
                                    fontWeight: FontWeight.w600))),
                        Icon(
                            controller.isOpen
                                ? Icons.expand_less
                                : Icons.expand_more,
                            size: 18,
                            color: accent),
                      ]),
                    ],
                  ),
                );
              },
            ));
  }
}

/// A fixed slot keeps the action buttons still when the code is revealed.
/// Draw mask dots geometrically to avoid font-dependent bullet baselines.
class YoriCodeValue extends StatelessWidget {
  const YoriCodeValue.masked(this.length, {super.key}) : text = null;
  const YoriCodeValue.visible(String value, {super.key})
      : length = 0,
        text = value;

  final int length;
  final String? text;

  @override
  Widget build(BuildContext context) {
    final color = Theme.of(context).colorScheme.onSurface;
    final dot = DecoratedBox(
      decoration: BoxDecoration(color: color, shape: BoxShape.circle),
    );
    return SizedBox(
      width: 104,
      height: 48,
      child: FittedBox(
        fit: BoxFit.scaleDown,
        alignment: AlignmentDirectional.centerStart,
        child: text != null
            ? Text(text!,
                style: TextStyle(
                    fontSize: 20,
                    letterSpacing: 1,
                    fontWeight: FontWeight.bold,
                    color: color))
            : Semantics(
                label: '•' * length,
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  for (var i = 0; i < length; i++)
                    SizedBox(
                        width: 12,
                        height: 20,
                        child: Center(
                            child: SizedBox.square(dimension: 5, child: dot))),
                ]),
              ),
      ),
    );
  }
}

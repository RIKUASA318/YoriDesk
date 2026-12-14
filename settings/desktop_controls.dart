import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_hbb/consts.dart'
    show
        kMinTrackpadSpeed,
        kMaxTrackpadSpeed,
        kMinQuality,
        kMaxQuality,
        kMaxMoreQuality,
        kDefaultQuality,
        kMinFps,
        kMaxFps,
        kDefaultFps;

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

/// Verification and settings choices share keyboard, hover and selection styles.
/// The anchor keeps its position visible while the menu is open.
class YoriChoiceMenu extends StatelessWidget {
  const YoriChoiceMenu({
    super.key,
    required this.options,
    required this.current,
    required this.onSelected,
    this.fieldLabel,
    this.methodLabel,
    this.settingsTooltip,
    this.editLabel,
    this.onEdit,
  });

  final Map<String, String> options;
  final String current;
  final ValueChanged<String>? onSelected;
  final String? fieldLabel;
  final String? methodLabel;
  final String? settingsTooltip;
  final String? editLabel;
  final VoidCallback? onEdit;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final isSettings = settingsTooltip != null;
    final field = fieldLabel;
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
              onClose: () {
                if (context.mounted) rebuild(() {});
              },
              clipBehavior: Clip.antiAlias,
              consumeOutsideTap: true,
              crossAxisUnconstrained: false,
              alignmentOffset: Offset(0, isSettings ? 9 : 6),
              style: MenuStyle(
                alignment: AlignmentDirectional.bottomStart,
                visualDensity: VisualDensity.standard,
                padding: const WidgetStatePropertyAll(EdgeInsets.all(6)),
                // Cover the full code row (104 + 3 compact 40px buttons)
                // when choosing a method, without covering the device ID.
                minimumSize: WidgetStatePropertyAll(Size(
                    field != null
                        ? 244
                        : isSettings
                            ? 184
                            : 224,
                    0)),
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
                if (field != null) {
                  const radius = BorderRadius.all(Radius.circular(8));
                  final open = controller.isOpen;
                  return Semantics(
                    container: true,
                    button: true,
                    label: field,
                    enabled: enabled,
                    child: Material(
                      clipBehavior: Clip.antiAlias,
                      color: theme.brightness == Brightness.dark
                          ? const Color(0xFF2B2A40)
                          : const Color(0xFFF6F7FC),
                      shape: RoundedRectangleBorder(
                        borderRadius: radius,
                        side: BorderSide(
                            color: open ? accent : theme.dividerColor),
                      ),
                      child: InkWell(
                        borderRadius: radius,
                        hoverColor: colors.primary.withOpacity(.06),
                        focusColor: colors.primary.withOpacity(.10),
                        splashFactory: NoSplash.splashFactory,
                        onTap: enabled ? toggle : null,
                        child: Container(
                          width: 244,
                          constraints: const BoxConstraints(minHeight: 36),
                          padding: const EdgeInsets.symmetric(
                              horizontal: 12, vertical: 7),
                          child: Row(children: [
                            Expanded(
                                child: Text(options[current] ?? current,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: enabled
                                        ? theme.textTheme.bodyMedium
                                        : theme.textTheme.bodyMedium?.copyWith(
                                            color: theme.disabledColor))),
                            const SizedBox(width: 8),
                            Icon(open ? Icons.expand_less : Icons.expand_more,
                                size: 16,
                                color: open || !enabled
                                    ? accent
                                    : colors.onSurface),
                          ]),
                        ),
                      ),
                    ),
                  );
                }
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

class YoriSettingsCard extends StatelessWidget {
  final List<Widget> children;
  const YoriSettingsCard(this.children, {super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final dark = theme.brightness == Brightness.dark;
    return Card(
      semanticContainer: false,
      clipBehavior: Clip.antiAlias,
      color: dark ? theme.cardColor : Colors.white,
      elevation: 0,
      margin: const EdgeInsets.only(bottom: 10),
      shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(
              color: dark ? const Color(0xff403e51) : const Color(0xffe3e4ec))),
      child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
    );
  }
}

/// The extended range affects bitrate only. Keep live drags local and write
/// a preference once, when the user finishes dragging or presses an arrow.
class YoriQualityControls extends StatefulWidget {
  const YoriQualityControls({
    super.key,
    required this.bitrateLabel,
    required this.fpsLabel,
    required this.quality,
    required this.fps,
    required this.setQuality,
    required this.setFps,
  });

  final String bitrateLabel, fpsLabel;
  final double quality, fps;
  final ValueChanged<double>? setQuality, setFps;

  @override
  State<YoriQualityControls> createState() => _YoriQualityControlsState();
}

class _YoriQualityControlsState extends State<YoriQualityControls> {
  double get initialQuality =>
      widget.quality >= kMinQuality && widget.quality <= kMaxMoreQuality
          ? widget.quality
          : kDefaultQuality;
  double get initialFps =>
      widget.fps >= kMinFps && widget.fps <= kMaxFps ? widget.fps : kDefaultFps;
  late double quality = initialQuality;
  late double fps = initialFps;
  late bool extended = quality > kMaxQuality;

  @override
  void didUpdateWidget(YoriQualityControls oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.quality != oldWidget.quality) {
      quality = initialQuality;
      extended =
          quality > kMaxQuality || (extended && widget.setQuality != null);
    }
    if (widget.fps != oldWidget.fps) fps = initialFps;
  }

  void toggleExtended(bool? enabled) {
    if (enabled == null || widget.setQuality == null) return;
    final reduce = !enabled && quality > kMaxQuality;
    setState(() {
      extended = enabled;
      if (reduce) quality = kMaxQuality;
    });
    if (reduce) widget.setQuality!(quality);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final maxQuality = extended ? kMaxMoreQuality : kMaxQuality;
    return Padding(
      padding: const EdgeInsetsDirectional.fromSTEB(18, 6, 18, 8),
      child: LayoutBuilder(builder: (context, box) {
        final narrow = box.maxWidth < 380 ||
            MediaQuery.textScalerOf(context).scale(14) > 20;

        Widget line(
            String label,
            double value,
            double min,
            double max,
            int step,
            String suffix,
            ValueChanged<double> preview,
            ValueChanged<double>? save) {
          String format(double v) => '${v.round()}$suffix';
          final text = Text(label, style: theme.textTheme.bodyMedium);
          final display = Text(format(value),
              textAlign: TextAlign.end,
              style: theme.textTheme.bodyMedium?.copyWith(
                  color: save == null
                      ? theme.disabledColor
                      : theme.colorScheme.primary,
                  fontWeight: FontWeight.w600,
                  fontFeatures: const [FontFeature.tabularFigures()]));
          final slider = Semantics(
              label: label,
              child: Slider(
                value: value,
                min: min,
                max: max,
                divisions: ((max - min) / step).round(),
                semanticFormatterCallback: format,
                onChanged: save == null ? null : preview,
                onChangeEnd: save,
              ));
          if (narrow) {
            return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(children: [
                    Expanded(child: text),
                    const SizedBox(width: 8),
                    display
                  ]),
                  slider,
                ]);
          }
          return Row(children: [
            SizedBox(width: 100, child: text),
            Expanded(child: slider),
            SizedBox(width: 76, child: display),
          ]);
        }

        return Column(children: [
          line(
              widget.bitrateLabel,
              quality,
              kMinQuality,
              maxQuality,
              extended ? 10 : 5,
              '%',
              (v) => setState(() => quality = v),
              widget.setQuality),
          line(widget.fpsLabel, fps, kMinFps, kMaxFps, 5, ' fps',
              (v) => setState(() => fps = v), widget.setFps),
          CheckboxListTile(
            dense: true,
            controlAffinity: ListTileControlAffinity.leading,
            contentPadding: EdgeInsets.zero,
            visualDensity: VisualDensity.compact,
            title: Text('${widget.bitrateLabel} > ${kMaxQuality.round()}%',
                style: theme.textTheme.bodyMedium),
            value: extended,
            onChanged: widget.setQuality == null ? null : toggleExtended,
          ),
        ]);
      }),
    );
  }
}

enum YoriSupportDestination { help, feedback }

class YoriSupportDialog extends StatelessWidget {
  const YoriSupportDialog({
    super.key,
    required this.title,
    required this.help,
    required this.feedback,
  });
  final String title, help, feedback;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final accent = theme.colorScheme.primary;
    Widget link(YoriSupportDestination result, IconData icon, String label) {
      return ListTile(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        contentPadding: const EdgeInsets.symmetric(horizontal: 12),
        horizontalTitleGap: 12,
        minLeadingWidth: 20,
        leading: Icon(icon, color: accent, size: 20),
        title: Text(label, style: theme.textTheme.bodyLarge),
        trailing: Icon(Icons.open_in_new_rounded,
            color: theme.colorScheme.onSurfaceVariant, size: 16),
        onTap: () => Navigator.pop(context, result),
      );
    }

    return Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      insetPadding: const EdgeInsets.all(20),
      child: SizedBox(
        width: 324,
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Row(children: [
              const SizedBox(width: 12),
              Expanded(
                  child: Semantics(
                      namesRoute: true,
                      header: true,
                      child: Text(title,
                          style: theme.textTheme.titleMedium
                              ?.copyWith(fontWeight: FontWeight.w600)))),
              const CloseButton(),
            ]),
            const Divider(height: 12, indent: 12, endIndent: 12),
            link(YoriSupportDestination.help, Icons.help_outline, help),
            link(YoriSupportDestination.feedback, Icons.feedback_outlined,
                feedback),
          ]),
        ),
      ),
    );
  }
}

/// Persist edits on Enter or focus loss. A draft may temporarily be empty.
/// Slider drags only need one write when the user releases the thumb.
class YoriTrackpadSpeed extends StatefulWidget {
  const YoriTrackpadSpeed(
      {super.key, required this.initial, required this.save});
  final int initial;
  final ValueChanged<int>? save;
  @override
  State<YoriTrackpadSpeed> createState() => _YoriTrackpadSpeedState();
}

class _YoriTrackpadSpeedState extends State<YoriTrackpadSpeed> {
  late int value = widget.initial.clamp(kMinTrackpadSpeed, kMaxTrackpadSpeed);
  late final controller = TextEditingController(text: value.toString());
  final focus = FocusNode();

  @override
  void initState() {
    super.initState();
    focus.addListener(commit);
  }

  @override
  void dispose() {
    focus.removeListener(commit);
    focus.dispose();
    controller.dispose();
    super.dispose();
  }

  void commit() {
    if (focus.hasFocus || !mounted) return;
    final next = (int.tryParse(controller.text) ?? value)
        .clamp(kMinTrackpadSpeed, kMaxTrackpadSpeed);
    controller.text = next.toString();
    if (value == next) return;
    setState(() => value = next);
    widget.save?.call(next);
  }

  @override
  Widget build(BuildContext context) {
    final enabled = widget.save != null;
    return Row(children: [
      Expanded(
          child: Slider(
        value: value.toDouble(),
        min: kMinTrackpadSpeed.toDouble(),
        max: kMaxTrackpadSpeed.toDouble(),
        divisions: (kMaxTrackpadSpeed - kMinTrackpadSpeed) ~/ 10,
        semanticFormatterCallback: (v) => '${v.round()}%',
        onChanged: !enabled
            ? null
            : (v) {
                setState(() => value = v.round());
                controller.text = value.toString();
              },
        onChangeEnd: !enabled ? null : (v) => widget.save!(v.round()),
      )),
      const SizedBox(width: 8),
      SizedBox(
          width: 24 + MediaQuery.textScalerOf(context).scale(14) * 3,
          child: TextField(
            enabled: enabled,
            controller: controller,
            focusNode: focus,
            textAlign: TextAlign.center,
            keyboardType: TextInputType.number,
            inputFormatters: [
              FilteringTextInputFormatter.digitsOnly,
              LengthLimitingTextInputFormatter(4)
            ],
            onEditingComplete: focus.unfocus,
            style: const TextStyle(fontSize: 14),
            decoration:
                const InputDecoration(contentPadding: EdgeInsets.all(8)),
          )),
      const SizedBox(width: 6),
      const Text('%'),
    ]);
  }
}

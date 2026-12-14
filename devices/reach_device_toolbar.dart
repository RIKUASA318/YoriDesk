import 'package:flutter/material.dart';

enum ReachDeviceSection { history, favorites, directory }

class ReachDeviceToolbar extends StatelessWidget {
  const ReachDeviceToolbar({
    super.key,
    required this.section,
    required this.hasDirectory,
    required this.onSectionChanged,
    required this.isGrid,
    required this.onLayoutChanged,
    this.onClearHistory,
    required this.translateLabel,
  });

  final ReachDeviceSection section;
  final bool hasDirectory;
  final ValueChanged<ReachDeviceSection> onSectionChanged;
  // Older clients also saved a small-tile layout, with neither button selected.
  final bool? isGrid;
  final ValueChanged<bool>? onLayoutChanged;
  final VoidCallback? onClearHistory;
  final String Function(String) translateLabel;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    Widget tab(ReachDeviceSection value, String label) {
      final selected = value == section;
      return Semantics(selected: selected, button: true, child: InkWell(
        onTap: () => onSectionChanged(value),
        borderRadius: BorderRadius.circular(5),
        child: Padding(padding: const EdgeInsets.symmetric(horizontal: 9),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Padding(padding: const EdgeInsets.symmetric(vertical: 8),
              child: Text(translateLabel(label), style: TextStyle(
                fontWeight: selected ? FontWeight.w600 : FontWeight.w400,
                color: selected ? colors.primary : colors.onSurface.withOpacity(.74)))),
            Container(width: 20, height: 3, decoration: BoxDecoration(
              color: selected ? colors.primary : Colors.transparent,
              borderRadius: BorderRadius.circular(2))),
          ])),
      ));
    }

    Widget layoutButton(bool grid) {
      final active = grid == isGrid;
      final label = translateLabel(grid ? 'Grid View' : 'List View');
      return Semantics(selected: active, child: Material(
        color: active ? colors.primary.withOpacity(.12) : Colors.transparent,
        borderRadius: BorderRadius.circular(4),
        child: IconButton(
          tooltip: label,
          onPressed: onLayoutChanged == null ? null : () => onLayoutChanged!(grid),
          padding: EdgeInsets.zero,
          constraints: const BoxConstraints.tightFor(width: 34, height: 32),
          color: active ? colors.primary : colors.onSurfaceVariant,
          icon: Icon(grid ? Icons.grid_view_rounded : Icons.view_list_rounded, size: 17),
        ),
      ));
    }

    return Padding(padding: const EdgeInsets.fromLTRB(20, 14, 20, 12),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(child: Wrap(children: [
          tab(ReachDeviceSection.history, 'Connection history'),
          tab(ReachDeviceSection.favorites, 'Favorites'),
          if (hasDirectory) tab(ReachDeviceSection.directory, 'Directory'),
        ])),
        if (section == ReachDeviceSection.history && onClearHistory != null)
          IconButton(
            tooltip: translateLabel("Clear history"),
            constraints: const BoxConstraints.tightFor(width: 36, height: 36),
            padding: EdgeInsets.zero,
            icon: const Icon(Icons.history_toggle_off_rounded, size: 19),
            onPressed: onClearHistory,
          ),
        if (section != ReachDeviceSection.directory) ...[
          const SizedBox(width: 12),
          Container(padding: const EdgeInsets.all(2), decoration: BoxDecoration(
            color: colors.surface, borderRadius: BorderRadius.circular(7),
            border: Border.all(color: colors.outline.withOpacity(.35))),
            child: Row(mainAxisSize: MainAxisSize.min, children: [layoutButton(true), layoutButton(false)])),
        ],
      ]));
  }
}

/// An empty local collection is a normal first-run state.
class ReachEmptyDevices extends StatelessWidget {
  const ReachEmptyDevices({
    super.key,
    required this.favorites,
    required this.translateLabel,
  });

  final bool favorites;
  final String Function(String) translateLabel;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final title = favorites ? 'No favorite devices yet' : 'No connections yet';
    final detail = favorites
        ? 'Choose Favorite device from the device menu in your history.'
        : 'Devices you connect to from Start assistance will appear here.';
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 380),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Container(
              decoration: BoxDecoration(
                color: colors.primary.withOpacity(.09),
                borderRadius: BorderRadius.circular(16),
              ),
              padding: const EdgeInsets.all(14),
              child: Icon(favorites ? Icons.star_outline_rounded : Icons.history_rounded,
                  size: 30, color: colors.primary),
            ),
            const SizedBox(height: 16),
            Text(translateLabel(title), textAlign: TextAlign.center,
                style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600)),
            const SizedBox(height: 6),
            Text(translateLabel(detail), textAlign: TextAlign.center,
                style: theme.textTheme.bodyMedium?.copyWith(
                    color: colors.onSurfaceVariant, height: 1.5)),
          ]),
        ),
      ),
    );
  }
}

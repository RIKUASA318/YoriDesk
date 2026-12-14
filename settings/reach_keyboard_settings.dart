part of 'page_body.dart';

// Reserved chords use the same matcher as action shortcuts, including its
// handling of modifier releases and repeats. They dispatch no session action.
const _reservedPrefix = 'reach_local_only_';

extension _ReachKeyboardSettings on KeyboardShortcutsPageBodyState {
  Widget _keycaps(String action) {
    final label = ShortcutDisplay.formatFor(action, requireEnabled: false);
    final theme = Theme.of(context);
    if (label == null)
      return Text('—', style: TextStyle(color: theme.hintColor));
    return Wrap(
        spacing: 4,
        runSpacing: 3,
        alignment: WrapAlignment.end,
        children: [
          for (final key in label.split('+'))
            Container(
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 4),
                decoration: BoxDecoration(
                    color: theme.colorScheme.primary.withOpacity(.10),
                    borderRadius: BorderRadius.circular(4)),
                child: Text(key,
                    style: TextStyle(color: theme.colorScheme.primary))),
        ]);
  }

  Widget _reachKeyboard(BuildContext context) {
    final theme = Theme.of(context);
    final enabled = ShortcutModel.isEnabled();
    final suspended = ShortcutModel.isPassThrough();
    final active = enabled && !suspended;
    final entries = allActionEntries(_groupsForCurrentPlatform()).toList();
    final reserved = ShortcutModel.readBindings()
        .map((b) => b['action'])
        .whereType<String>()
        .where((id) => id.startsWith(_reservedPrefix));
    Widget group(List<Widget> rows) => YoriSettingsCard([
          for (var i = 0; i < rows.length; i++) ...[
            if (i > 0) const Divider(height: 1),
            rows[i]
          ],
        ]);
    Widget heading(ReachSettingIcon icon, String title, Widget trailing) =>
        Padding(
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
            child: LayoutBuilder(
                builder: (context, box) => Row(children: [
                      icon.build(context),
                      const SizedBox(width: 16),
                      Expanded(
                          child: Text(translate(title),
                              style: theme.textTheme.titleMedium)),
                      ConstrainedBox(
                          constraints:
                              BoxConstraints(maxWidth: box.maxWidth * .45),
                          child: trailing)
                    ])));
    Widget toggle(String title, bool value, ValueChanged<bool> change) =>
        Row(mainAxisSize: MainAxisSize.min, children: [
          Text(translate(value ? 'On' : 'Off')),
          const SizedBox(width: 8),
          Semantics(
              label: translate(title),
              child: Switch.adaptive(value: value, onChanged: change)),
        ]);
    Widget bindingRow(KeyboardShortcutActionEntry entry, {bool local = false}) {
      final bound =
          ShortcutDisplay.formatFor(entry.id, requireEnabled: false) != null;
      return Padding(
          padding: const EdgeInsets.fromLTRB(20, 5, 12, 5),
          child: LayoutBuilder(
              builder: (context, box) => Row(children: [
                    Expanded(
                        child: local
                            ? Align(
                                alignment: Alignment.centerLeft,
                                child: _keycaps(entry.id))
                            : Text(translate(entry.labelKey))),
                    if (!local)
                      ConstrainedBox(
                          constraints:
                              BoxConstraints(maxWidth: box.maxWidth * .4),
                          child: _keycaps(entry.id)),
                    IconButton(
                        tooltip: translate('Edit'),
                        onPressed: active ? () => _onEdit(entry) : null,
                        icon: const Icon(Icons.edit_outlined, size: 17)),
                    Visibility(
                        visible: bound,
                        maintainSize: true,
                        maintainAnimation: true,
                        maintainState: true,
                        child: IconButton(
                            tooltip: translate('Clear'),
                            onPressed: active ? () => _onClear(entry) : null,
                            icon: const Icon(Icons.close, size: 16))),
                  ])));
    }

    return ListView(padding: const EdgeInsets.fromLTRB(4, 0, 4, 24), children: [
      group([
        heading(ReachSettingIcon.keyboard, 'Keyboard shortcuts',
            toggle('Keyboard shortcuts', enabled, _setEnabled)),
        if (enabled)
          heading(ReachSettingIcon.assist, 'Pass-through to remote',
              toggle('Pass-through to remote', suspended, _setPassThrough))
      ]),
      group([
        heading(
            ReachSettingIcon.localKeys,
            'Local-only shortcuts',
            OutlinedButton(
                onPressed: !active
                    ? null
                    : () => _onEdit(KeyboardShortcutActionEntry(
                        '$_reservedPrefix${DateTime.now().microsecondsSinceEpoch}',
                        'Local-only shortcuts')),
                child: Text(translate('Add')))),
        if (reserved.isEmpty)
          Padding(
              padding: const EdgeInsets.fromLTRB(56, 14, 16, 14),
              child: Text(translate('No shortcuts configured'),
                  style: TextStyle(color: theme.hintColor))),
        for (final id in reserved)
          bindingRow(KeyboardShortcutActionEntry(id, 'Local-only shortcuts'),
              local: true)
      ]),
      group([
        heading(
            ReachSettingIcon.shortcuts,
            'Function shortcuts',
            OutlinedButton(
                onPressed: active ? resetToDefaultsWithConfirm : null,
                child: Text(translate('Reset to defaults')))),
        for (final entry in entries.where((e) =>
            ShortcutDisplay.formatFor(e.id, requireEnabled: false) != null))
          bindingRow(entry),
        ExpansionTile(
            tilePadding: const EdgeInsetsDirectional.only(start: 54, end: 18),
            title: Text(translate('More actions'),
                style: theme.textTheme.bodyMedium),
            children: [
              for (final entry in entries.where((e) =>
                  ShortcutDisplay.formatFor(e.id, requireEnabled: false) ==
                  null))
                bindingRow(entry),
            ])
      ]),
      ...?widget.settingsFooter,
    ]);
  }
}

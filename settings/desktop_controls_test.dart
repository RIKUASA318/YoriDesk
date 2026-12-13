import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_hbb/desktop/widgets/desktop_controls.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  Widget page(Widget child, {double scale = 1}) => MaterialApp(
        theme: ThemeData(useMaterial3: false),
        home: Scaffold(
          body: MediaQuery(
            data: MediaQueryData(textScaler: TextScaler.linear(scale)),
            child: Center(child: child),
          ),
        ),
      );

  testWidgets('tabs keep a single hover and selection footprint',
      (tester) async {
    var selected = 0;
    await tester.pumpWidget(page(StatefulBuilder(builder: (context, rebuild) {
      return Row(mainAxisSize: MainAxisSize.min, children: [
        for (final index in [0, 1])
          Padding(
            padding: const EdgeInsetsDirectional.only(end: 4),
            child: YoriSettingsTab(
              label: ['General', 'Security'][index],
              selected: selected == index,
              onPressed: () => rebuild(() => selected = index),
            ),
          ),
      ]);
    })));
    final buttons = find.byType(TextButton);
    final rect = tester.getRect(buttons.last);
    expect(rect.left - tester.getRect(buttons.first).right, 4);
    final mouse = await tester.createGesture(kind: PointerDeviceKind.mouse);
    addTearDown(mouse.removePointer);
    await mouse.addPointer(location: rect.center);
    await tester.pumpAndSettle();
    expect(tester.getRect(buttons.last), rect);
    await mouse.down(rect.center);
    await tester.pump();
    expect(tester.getRect(buttons.last), rect);
    await mouse.up();
    await tester.pumpAndSettle();
    expect(selected, 1);
    expect(tester.getRect(buttons.last), rect);
    await tester.tapAt(Offset(rect.left - 2, rect.center.dy));
    expect(selected, 1);
  });

  const modes = {'a': 'Temporary', 'b': 'Custom', 'c': 'Either'};
  testWidgets('compact menu opens below its trigger with a single check',
      (tester) async {
    final changes = <String>[];
    await tester.pumpWidget(page(YoriCodeMenu(
      options: modes,
      current: 'a',
      onSelected: changes.add,
    )));
    final anchor = tester.getRect(find.byType(YoriCodeMenu));
    await tester.tap(find.text('Temporary'));
    await tester.pumpAndSettle();
    expect(find.byIcon(Icons.expand_less), findsOneWidget);
    final items = find.byType(MenuItemButton);
    expect(items, findsNWidgets(3));
    final first = tester.getRect(items.first);
    expect(first.top, greaterThan(anchor.bottom));
    expect(first.height, lessThan(48));
    expect(first.width, inInclusiveRange(210, 240));
    expect(find.byIcon(Icons.check_rounded), findsOneWidget);
    await tester.tap(items.first);
    await tester.pumpAndSettle();
    expect(changes, isEmpty);
    await tester.tap(find.text('Temporary'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Custom'));
    await tester.pumpAndSettle();
    expect(changes, ['b']);
    expect(items, findsNothing);
  });

  testWidgets('masked code and all three actions share their center line',
      (tester) async {
    var edits = 0;
    final changes = <String>[];
    await tester.pumpWidget(page(Row(mainAxisSize: MainAxisSize.min, children: [
      const YoriCodeValue.masked(8),
      for (final icon in [Icons.visibility_outlined, Icons.refresh_rounded])
        IconButton(
            visualDensity: VisualDensity.compact,
            onPressed: () {},
            icon: Icon(icon)),
      YoriCodeMenu(
        options: const {
          's': 'End session',
          '1': 'Hourly',
          '12': '12 h',
          '24': '24 h'
        },
        current: 's',
        onSelected: changes.add,
        settingsTooltip: 'Code settings',
        editLabel: 'Change code',
        onEdit: () => edits++,
      ),
    ])));
    final mask = find.byType(YoriCodeValue);
    final dots = find.descendant(of: mask, matching: find.byType(DecoratedBox));
    expect(dots, findsNWidgets(8));
    for (final icon in [
      Icons.visibility_outlined,
      Icons.refresh_rounded,
      Icons.settings_outlined
    ]) {
      expect(tester.getCenter(find.byIcon(icon)).dy,
          tester.getCenter(dots.first).dy);
    }
    final gear = find.byIcon(Icons.settings_outlined);
    await tester.tap(gear);
    await tester.pumpAndSettle();
    expect(find.byType(MenuItemButton), findsNWidgets(5));
    await tester.tap(find.text('12 h'));
    await tester.pumpAndSettle();
    expect(changes, ['12']);
    await tester.tap(gear);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Change code'));
    await tester.pumpAndSettle();
    expect(edits, 1);
    expect(changes, ['12']);
  });

  testWidgets('revealing a code does not move the controls', (tester) async {
    Widget row(Widget value) =>
        page(Row(mainAxisSize: MainAxisSize.min, children: [
          Flexible(child: value),
          const Icon(Icons.refresh_rounded),
        ]));
    await tester.pumpWidget(row(const YoriCodeValue.masked(8)));
    final action = find.byIcon(Icons.refresh_rounded);
    final center = tester.getCenter(action);
    await tester.pumpWidget(row(const YoriCodeValue.visible('M8w9W2mQ')));
    expect(tester.getCenter(action), center);
    expect(
        tester.getCenter(find.text('M8w9W2mQ')).dy, closeTo(center.dy, 0.01));
  });

  testWidgets('large type, keyboard dismissal and disabled menu',
      (tester) async {
    var changes = 0;
    Widget menu(bool enabled) => page(
        YoriCodeMenu(
          options: const {
            'a': 'Refresh after each session',
            'b': 'Refresh hourly'
          },
          settingsTooltip: 'Code settings',
          current: 'b',
          onSelected: enabled ? (_) => changes++ : null,
        ),
        scale: 1.5);
    final gear = find.byIcon(Icons.settings_outlined);
    await tester.pumpWidget(menu(true));
    await tester.tap(gear);
    await tester.pumpAndSettle();
    expect(find.byType(MenuItemButton), findsNWidgets(2));
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await tester.pumpAndSettle();
    expect(find.byType(MenuItemButton), findsNothing);
    await tester.pumpWidget(menu(false));
    await tester.tap(gear);
    await tester.pumpAndSettle();
    expect(find.byType(MenuItemButton), findsNothing);
    expect(changes, 0);
  });
}

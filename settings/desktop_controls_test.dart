import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_hbb/common/widgets/keyboard_shortcuts/recording_dialog.dart';
import 'package:flutter_hbb/generated_bridge.dart';
import 'package:flutter_hbb/models/platform_model.dart';
import 'package:flutter_hbb/common.dart' show SimpleWrapper;
import 'package:flutter_hbb/common/widgets/setting_widgets.dart'
    show TrackpadSpeedWidget;
import 'package:flutter_hbb/desktop/widgets/desktop_controls.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_hbb/desktop/widgets/home_controls.dart';

class _TranslationBinding extends Fake implements RustdeskImpl {
  @override
  String translate(
          {required String name, required String locale, dynamic hint}) =>
      name;
}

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

  testWidgets('credentials and share use one row even when a heading wraps',
      (tester) async {
    for (final width in [360.0, 440.0, 540.0, 622.0, 820.0]) {
      for (final scale in [1.0, 1.2, 1.6]) {
        await tester.pumpWidget(page(
          SizedBox(
            width: width,
            child: YoriDeviceDetails(
              idLabel: const Text('This device ID'),
              idValue: Row(children: [
                const Flexible(
                    child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: SelectableText('123 456 789'))),
                IconButton(
                    onPressed: () {}, icon: const Icon(Icons.copy_rounded)),
              ]),
              codeLabel: YoriChoiceMenu(
                methodLabel: 'Verification method',
                current: 'both',
                options: const {'both': 'Temporary or custom code'},
                onSelected: (_) {},
              ),
              codeValue: Row(children: [
                const Flexible(child: YoriCodeValue.masked(8)),
                for (final icon in [
                  Icons.visibility,
                  Icons.refresh,
                  Icons.settings
                ])
                  IconButton(
                      visualDensity: VisualDensity.compact,
                      onPressed: () {},
                      icon: Icon(icon)),
              ]),
              codeHint: const Text('Refresh after each session'),
              action: FilledButton.icon(
                  onPressed: () {},
                  icon: const Icon(Icons.share),
                  label: const Text('Share')),
            ),
          ),
          scale: scale,
        ));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull, reason: '$width at $scale');
        final middle = tester.getCenter(find.byType(YoriCodeValue)).dy;
        for (final icon in [Icons.visibility, Icons.refresh, Icons.settings]) {
          expect(tester.getCenter(find.byIcon(icon)).dy, closeTo(middle, .5));
        }
        if (width >= 440 && scale <= 1.45) {
          expect(tester.getCenter(find.byType(SelectableText)).dy,
              closeTo(middle, .5));
          expect(tester.getCenter(find.byIcon(Icons.copy_rounded)).dy,
              closeTo(middle, .5));
        }
        final action = tester.getCenter(find.byIcon(Icons.share));
        if (width >= 538 * scale && scale <= 1.2) {
          expect(action.dy, closeTo(middle, .5));
        } else {
          expect(action.dy, greaterThan(middle));
        }
      }
    }
  });

  testWidgets('setting trigger clips hover and focus to its rounded material',
      (tester) async {
    String? selected;
    Widget field(bool enabled) => page(YoriChoiceMenu(
          fieldLabel: 'Theme',
          options: const {
            'system': 'Follow system',
            'light': 'Light',
            'dark': 'Dark'
          },
          current: 'system',
          onSelected: enabled ? (key) => selected = key : null,
        ));
    await tester.pumpWidget(field(true));
    final target = find.byType(YoriChoiceMenu);
    final geometry = tester.getRect(target);
    final mouse = await tester.createGesture(kind: PointerDeviceKind.mouse);
    await mouse.addPointer(location: Offset.zero);
    addTearDown(mouse.removePointer);
    await mouse.moveTo(geometry.center);
    await tester.pumpAndSettle();
    final material = tester.widget<Material>(
        find.descendant(of: target, matching: find.byType(Material)).first);
    final ink = tester.widget<InkWell>(
        find.descendant(of: target, matching: find.byType(InkWell)).first);
    expect(material.clipBehavior, Clip.antiAlias);
    expect(ink.borderRadius, BorderRadius.circular(8));
    expect((material.shape as RoundedRectangleBorder).borderRadius,
        ink.borderRadius);
    expect(tester.getRect(target), geometry);
    await tester.tap(target);
    await tester.pumpAndSettle();
    expect(find.byIcon(Icons.expand_less), findsOneWidget);
    expect(find.byIcon(Icons.check_rounded), findsOneWidget);
    await tester.tap(find.text('Dark'));
    await tester.pumpAndSettle();
    expect(selected, 'dark');
    expect(find.byIcon(Icons.expand_more), findsOneWidget);
    await tester.pumpWidget(field(false));
    await tester.tap(target);
    await tester.pumpAndSettle();
    expect(find.byType(MenuItemButton), findsNothing);
  });

  testWidgets('file transfer requires a partner and calls its own action once',
      (tester) async {
    var count = 0;
    Widget button(bool enabled) => page(YoriFileTransferButton(
          size: 48,
          label: 'Transfer files',
          onPressed: enabled ? () => count++ : null,
        ));
    await tester.pumpWidget(button(false));
    await tester.tap(find.byIcon(Icons.folder_open_rounded));
    expect(count, 0);
    await tester.pumpWidget(button(true));
    await tester.tap(find.byTooltip('Transfer files'));
    expect(count, 1);
  });

  testWidgets(
      'security links use the whole row and keep action names accessible',
      (tester) async {
    final opened = <int>[];
    await tester.pumpWidget(page(
      SizedBox(
        width: 320,
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          for (final index in [0, 1])
            YoriSettingsLink(
              subrow: index == 0,
              actionLabel: ['Manage permissions', 'Manage restrictions'][index],
              onTap: () => opened.add(index),
              child: Text([
                'Keyboard, clipboard, files and audio',
                'Access restrictions'
              ][index]),
            ),
        ]),
      ),
      scale: 1.5,
    ));
    final rows = find.byType(YoriSettingsLink);
    final arrows = find.byIcon(Icons.chevron_right_rounded);
    expect(arrows, findsNWidgets(2));
    expect(tester.getCenter(arrows.first).dx, tester.getCenter(arrows.last).dx);
    expect(find.textContaining('Manage'), findsNothing);
    expect(
        tester.getSemantics(rows.first).label, contains('Manage permissions'));
    expect(
        tester.getSemantics(rows.last).label, contains('Manage restrictions'));
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.pumpAndSettle();
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    expect(opened, [0]);
    opened.clear();
    await tester.tapAt(tester.getTopLeft(rows.first) + const Offset(10, 20));
    await tester.tap(arrows.last);
    await tester.pumpAndSettle();
    expect(opened, [0, 1]);
    expect(tester.takeException(), isNull);
  });

  testWidgets('trackpad percentage stays at the trailing edge at any width',
      (tester) async {
    final speed = SimpleWrapper(100);
    for (final width in [660.0, 300.0]) {
      await tester.pumpWidget(page(
        SizedBox(width: width, child: TrackpadSpeedWidget(value: speed)),
        scale: width == 300 ? 1.5 : 1,
      ));
      final row = find.byType(TrackpadSpeedWidget);
      expect(tester.getTopRight(find.text('%')).dx, tester.getTopRight(row).dx);
      expect(tester.widget<Slider>(find.byType(Slider)).value, 100);
      expect(tester.takeException(), isNull);
    }
    await tester.enterText(find.byType(TextField), '1000');
    await tester.pump();
    expect(speed.value, 1000);
    expect(tester.widget<Slider>(find.byType(Slider)).value, 1000);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
      'Windows speed commits on blur, Enter or slider end, never an empty draft',
      (tester) async {
    final saved = <int>[];
    await tester.pumpWidget(page(
        SizedBox(
            width: 300,
            child: YoriTrackpadSpeed(initial: 100, save: saved.add)),
        scale: 1.5));
    final field = find.byType(TextField);
    final slider = find.byType(Slider);
    final row = find.byType(YoriTrackpadSpeed);
    expect(tester.getTopRight(find.text('%')).dx, tester.getTopRight(row).dx);
    await tester.enterText(field, '');
    await tester.pump();
    expect(saved, isEmpty);
    await tester.enterText(field, '160');
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.pumpAndSettle();
    expect(saved, [160]);
    await tester.enterText(field, '2000');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(saved, [160, 1000]);
    expect(tester.widget<Slider>(slider).value, 1000);
    await tester.tap(slider);
    await tester.pumpAndSettle();
    expect(saved.length, 3);
    expect(saved.last, tester.widget<Slider>(slider).value);
    expect(tester.takeException(), isNull);
  });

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
    await tester.pumpWidget(page(YoriChoiceMenu(
      options: modes,
      current: 'a',
      onSelected: changes.add,
    )));
    final anchor = tester.getRect(find.byType(YoriChoiceMenu));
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
      YoriChoiceMenu(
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
        YoriChoiceMenu(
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

  testWidgets(
      'shortcut has one prompt and reports invalid and conflicting keys',
      (tester) async {
    platformFFI.setBindingForTesting(_TranslationBinding());
    await tester.pumpWidget(page(const SizedBox.shrink()));
    final result = showRecordingDialog(
      context: tester.element(find.byType(Scaffold)),
      actionId: 'new',
      actionLabel: 'New shortcut',
      existingBindings: const [
        {
          'action': 'taken',
          'mods': ['primary'],
          'key': 'tab'
        }
      ],
      actionLabelLookup: (_) => 'Existing action',
    );
    await tester.pumpAndSettle();
    expect(find.text('shortcut-recording-press-keys-tip'), findsOneWidget);
    expect(find.text('shortcut-recording-instruction'), findsNothing);
    await tester.sendKeyEvent(LogicalKeyboardKey.keyA);
    await tester.pumpAndSettle();
    expect(
        find.textContaining('shortcut-must-include-modifiers'), findsOneWidget);
    await tester.sendKeyDownEvent(LogicalKeyboardKey.controlLeft);
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.sendKeyUpEvent(LogicalKeyboardKey.controlLeft);
    await tester.pumpAndSettle();
    expect(find.text('Ctrl+Tab'), findsOneWidget);
    expect(find.textContaining('Existing action'), findsOneWidget);
    expect(find.text('shortcut-recording-press-keys-tip'), findsNothing);
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await tester.pumpAndSettle();
    expect(await result, isNull);
  });

  testWidgets('quality sliders align, preview locally and commit once',
      (tester) async {
    final quality = <double>[], fps = <double>[];
    await tester.pumpWidget(page(YoriSettingsCard([
      YoriQualityControls(
          bitrateLabel: 'Bitrate',
          fpsLabel: 'FPS',
          quality: 50,
          fps: 30,
          setQuality: quality.add,
          setFps: fps.add),
    ])));
    final controls = find.byType(Slider);
    final first = controls.first;
    expect(tester.getTopRight(find.text('Bitrate')).dx,
        lessThanOrEqualTo(tester.getTopLeft(first).dx));
    expect(tester.getTopRight(first).dx,
        lessThanOrEqualTo(tester.getTopLeft(find.text('50%')).dx));
    expect(tester.getTopRight(find.text('50%')).dx,
        tester.getTopRight(find.text('30 fps')).dx);
    final drag = await tester.startGesture(tester.getCenter(first));
    await drag.moveBy(const Offset(110, 0));
    await tester.pump();
    expect(quality, isEmpty);
    expect(find.text('50%'), findsNothing);
    await drag.up();
    await tester.pumpAndSettle();
    expect(quality.single, greaterThan(50));
    expect(fps, isEmpty);
    await tester
        .tapAt(tester.getRect(controls.last).centerRight - const Offset(18, 0));
    await tester.pumpAndSettle();
    expect(fps.single, 120);
    expect(find.text('120 fps'), findsOneWidget);
  });

  testWidgets('quality supports large text, fixed values and extended bitrate',
      (tester) async {
    final changes = <double>[];
    Widget controls({required bool locked}) => page(
        SizedBox(
            width: 312,
            child: YoriQualityControls(
                bitrateLabel: 'Bitrate',
                fpsLabel: 'Frames per second',
                quality: 200,
                fps: double.nan,
                setQuality: locked ? null : changes.add,
                setFps: null)),
        scale: 1.7);
    await tester.pumpWidget(controls(locked: true));
    expect(tester.takeException(), isNull);
    expect(find.text('200%'), findsOneWidget);
    expect(find.text('30 fps'), findsOneWidget);
    for (final slider in tester.widgetList<Slider>(find.byType(Slider))) {
      expect(slider.onChanged, isNull);
    }
    expect(tester.widget<Checkbox>(find.byType(Checkbox)).onChanged, isNull);
    await tester.pumpWidget(controls(locked: false));
    await tester.tap(find.byType(Checkbox));
    await tester.pumpAndSettle();
    expect(changes, [100]);
    expect(find.text('100%'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
      'help and feedback share icon styling and have distinct destinations',
      (tester) async {
    await tester.pumpWidget(page(const SizedBox.shrink()));
    final context = tester.element(find.byType(Scaffold));
    for (final choice in [
      YoriSupportDestination.help,
      YoriSupportDestination.feedback,
      null
    ]) {
      final result = showDialog<YoriSupportDestination>(
          context: context,
          builder: (_) => const YoriSupportDialog(
              title: 'Support', help: 'FAQ', feedback: 'Feedback'));
      await tester.pumpAndSettle();
      for (final icon in [Icons.help_outline, Icons.feedback_outlined]) {
        expect(tester.widget<Icon>(find.byIcon(icon)).color,
            Theme.of(context).colorScheme.primary);
      }
      await tester.tap(choice == null
          ? find.byType(CloseButton)
          : find.text(
              choice == YoriSupportDestination.help ? 'FAQ' : 'Feedback'));
      await tester.pumpAndSettle();
      expect(await result, choice);
    }
  });
}

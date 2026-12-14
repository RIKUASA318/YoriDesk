import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_hbb/desktop/widgets/custom_code_dialog.dart';

Future<void> open(WidgetTester tester,
    {Future<bool> Function(String)? save,
    Future<bool> Function()? remove,
    double scale = 1}) async {
  await tester.pumpWidget(MaterialApp(
      home: Scaffold(
          body: Builder(
              builder: (context) => TextButton(
                  onPressed: () => showDialog<void>(
                      context: context,
                      barrierDismissible: false,
                      builder: (context) => MediaQuery(
                          data: MediaQuery.of(context)
                              .copyWith(textScaler: TextScaler.linear(scale)),
                          child: YoriCustomCodeDialog(
                              translate: (key) => key,
                              maxLength: 64,
                              hasCode: remove != null,
                              onSave: save ?? (_) async => true,
                              onRemove: remove))),
                  child: const Text('Open'))))));
  await tester.tap(find.text('Open'));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('compact centered editor and Escape cancel', (tester) async {
    await open(tester, save: (_) => throw StateError('Unexpected write'));
    expect(tester.getSize(find.byType(Dialog)).width, lessThanOrEqualTo(800));
    expect(tester.getSize(find.byType(TextField).first).width, 376);
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await tester.pumpAndSettle();
    expect(find.byType(Dialog), findsNothing);
  });

  testWidgets('weak, padded and mismatched values cannot be saved',
      (tester) async {
    final fields = find.byType(TextField);
    final saved = <String>[];
    await open(tester, save: (value) async {
      saved.add(value);
      return true;
    });
    for (final value in [
      'Ab0',
      'lowercase01',
      'UPPERCASE01',
      'MixedCase',
      ' Padded01'
    ]) {
      await tester.enterText(fields.first, value);
      await tester.enterText(fields.last, value);
      await tester.pump();
      expect(tester.widget<FilledButton>(find.byType(FilledButton)).onPressed,
          isNull);
    }
    await tester.enterText(fields.first, 'MixedCase01');
    await tester.enterText(fields.last, 'MixedCase02');
    await tester.pump();
    expect(find.text('The confirmation is not identical.'), findsOneWidget);
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(saved, isEmpty);
    await tester.enterText(fields.last, 'MixedCase01');
    await tester.pump();
    expect(find.text('The confirmation is not identical.'), findsNothing);
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(saved, ['MixedCase01']);
    expect(find.byType(Dialog), findsNothing);
  });

  testWidgets(
      'editing starts empty, reveal is scoped to one field and never persists',
      (tester) async {
    await open(tester, remove: () async => true);
    final fields = find.byType(TextField);
    expect(find.text('Change custom code'), findsOneWidget);
    for (final f in tester.widgetList<TextField>(fields)) {
      expect(f.controller!.text, isEmpty);
      expect(f.obscureText, isTrue);
    }
    await tester.tap(find.byTooltip('Show password').first);
    await tester.pump();
    expect(tester.widget<TextField>(fields.first).obscureText, isFalse);
    expect(tester.widget<TextField>(fields.last).obscureText, isTrue);
    await tester.enterText(fields.first, 'NewValue01');
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    expect(tester.widget<TextField>(fields.first).controller!.text, isEmpty);
    expect(tester.widget<TextField>(fields.first).obscureText, isTrue);
  });

  testWidgets(
      'failed write permits retry, double submit and Escape are ignored in flight',
      (tester) async {
    var calls = 0;
    final result = Completer<bool>();
    await open(tester, save: (value) async {
      if (++calls == 1) return result.future;
      return true;
    });
    final fields = find.byType(TextField);
    await tester.enterText(fields.first, 'TestPhrase09');
    await tester.enterText(fields.last, 'TestPhrase09');
    await tester.pump();
    final onSave =
        tester.widget<FilledButton>(find.byType(FilledButton)).onPressed!;
    onSave();
    onSave();
    await tester.pump();
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await tester.pump();
    expect(calls, 1);
    expect(find.byType(Dialog), findsOneWidget);
    result.complete(false);
    await tester.pumpAndSettle();
    expect(find.text('Settings could not be saved.'), findsOneWidget);
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(calls, 2);
    expect(find.byType(Dialog), findsNothing);
  });

  testWidgets(
      'deleting requires confirmation and cancellation clears both drafts',
      (tester) async {
    var removed = 0;
    await open(tester, remove: () async {
      removed++;
      return true;
    });
    await tester.enterText(find.byType(TextField).first, 'TestPhrase09');
    await tester.tap(find.text('Remove custom code'));
    await tester.pumpAndSettle();
    expect(removed, 0);
    expect(find.textContaining('temporary codes only'), findsOneWidget);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(removed, 0);
    expect(
        tester.widget<TextField>(find.byType(TextField).first).controller!.text,
        isEmpty);
    await tester.tap(find.text('Remove custom code'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Remove'));
    await tester.pumpAndSettle();
    expect(removed, 1);
    expect(find.byType(Dialog), findsNothing);
  });

  for (final scale in [1.0, 1.25, 1.5, 2.0]) {
    testWidgets('short screen keeps actions reachable at ${scale}x',
        (tester) async {
      await tester.binding.setSurfaceSize(const Size(532, 420));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await open(tester, remove: () async => true, scale: scale);
      expect(tester.takeException(), isNull);
      await tester.ensureVisible(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(find.text('Cancel').hitTestable(), findsOneWidget);
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(find.byType(Dialog), findsNothing);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('a long pasted value is rejected rather than silently truncated',
      (tester) async {
    await open(tester);
    final oversized = 'Test0' * 20;
    await tester.enterText(find.byType(TextField).first, oversized);
    await tester.enterText(find.byType(TextField).last, oversized);
    await tester.pumpAndSettle();
    expect(find.text('The value is too long.'), findsOneWidget);
    expect(tester.widget<FilledButton>(find.byType(FilledButton)).onPressed,
        isNull);
  });

  testWidgets(
      'PIN editing never prefills or clears a saved PIN and keeps its own rules',
      (tester) async {
    int writes = 0;
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: YoriCustomCodeDialog.pin(
                translate: (s) => s,
                maxLength: 128,
                hasCode: true,
                onSave: (s) async {
                  writes++;
                  return false;
                }))));
    expect(find.text('Change settings PIN'), findsOneWidget);
    expect(find.text('Remove custom code'), findsNothing);
    final fields = find.byType(TextField);
    for (final f in tester.widgetList<TextField>(fields)) {
      expect(f.controller!.text, isEmpty);
    }
    for (final text in ['', '456', '4567']) {
      await tester.enterText(fields.first, text);
      await tester.enterText(fields.last, text);
      await tester.pump();
      expect(
          tester.widget<FilledButton>(find.byType(FilledButton)).onPressed !=
              null,
          text.length == 4);
    }
    expect(writes, 0);
  });
}

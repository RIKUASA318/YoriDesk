import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_hbb/desktop/widgets/reach_device_toolbar.dart';

void main() {
  testWidgets('clear action is confined to history at large text scale', (tester) async {
    var taps = 0;
    for (final section in ReachDeviceSection.values) {
      await tester.pumpWidget(MaterialApp(
        theme: ThemeData.dark(),
        home: Scaffold(body: MediaQuery(
          data: const MediaQueryData(textScaler: TextScaler.linear(1.5)),
          child: SizedBox(width: 420, child: ReachDeviceToolbar(
            section: section,
            hasDirectory: true,
            onSectionChanged: (_) {},
            isGrid: true,
            onLayoutChanged: (_) {},
            onClearHistory: () => taps++,
            translateLabel: (label) => label,
          )),
        )),
      ));
      expect(tester.takeException(), isNull);
      final clear = find.byTooltip('Clear history');
      if (section == ReachDeviceSection.history) {
        await tester.tap(clear);
      } else {
        expect(clear, findsNothing);
      }
    }
    expect(taps, 1);
  });

  testWidgets('empty favorites and history stay distinct on a narrow window', (tester) async {
    for (final favorites in [true, false]) {
      await tester.pumpWidget(MaterialApp(
          theme: favorites ? ThemeData.dark() : ThemeData.light(),
          home: Scaffold(body: SizedBox(width: 300, height: 170,
              child: ReachEmptyDevices(favorites: favorites, translateLabel: (s) => s)))));
      expect(find.byIcon(favorites ? Icons.star_outline_rounded : Icons.history_rounded), findsOneWidget);
      expect(find.text(favorites ? 'No favorite devices yet' : 'No connections yet'), findsOneWidget);
      expect(tester.takeException(), isNull);
    }
  });
}

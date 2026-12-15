import 'package:flutter/material.dart';
import 'package:flutter_hbb/common/widgets/reach_session.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('privacy exit survives view-only or revoked permission and stale clicks', () {
    for (final viewOnly in [false, true]) {
      for (final permitted in [false, true]) {
        bool request(bool active, bool turnOn) => canRequestPrivacyChange(
            active: active, turnOn: turnOn, viewOnly: viewOnly, permitted: permitted);
        expect(request(true, false), isTrue);
        expect(request(false, true), permitted && !viewOnly);
        expect(request(false, false), isFalse);
        expect(request(true, true), isFalse);
      }
    }
  });

  test('keep confirmation UI for pending, mixed and unacknowledged requests', () {
    final visible = <int>{5};
    expect(canHandOffRequests([], visible.contains), isFalse);
    expect(canHandOffRequests([null], visible.contains), isFalse);
    expect(canHandOffRequests([5, null], visible.contains), isFalse);
    expect(canHandOffRequests([5, 7], visible.contains), isFalse);
    visible.add(7);
    expect(canHandOffRequests([5, 7], visible.contains), isTrue);
    visible.clear();
    expect(canHandOffRequests([5], visible.contains), isFalse);
  });

  testWidgets('requests keep both decisions visible for long browser IDs and large text', (tester) async {
    var decisions = 0;
    for (final scale in [1.0, 1.5]) {
      await tester.pumpWidget(MaterialApp(home: MediaQuery(
        data: MediaQueryData(textScaler: TextScaler.linear(scale)),
        child: Scaffold(body: SizedBox(width: 468, height: 358, child: ReachRequestFrame(
          identity: const ReachSessionIdentity(
            state: 'Incoming request', name: 'YoriDesk Web',
            peer: '11111111-2222-3333-4444-555555555555', mode: 'Desktop',
            badge: 'Confirm on this computer',
          ),
          permissions: const SizedBox(height: 120),
          actions: ReachApprovalActions(
            rejectLabel: 'Reject', allowLabel: 'Allow',
            onAllow: () => decisions++, onReject: () => decisions--,
          ),
        ))),
      )));
      expect(find.byType(CheckboxListTile), findsNothing);
      await tester.tap(find.text('Allow'));
      expect(decisions, 1);
      await tester.tap(find.text('Reject'));
      expect(decisions, 0);
      expect(tester.takeException(), isNull);
    }
  });

  testWidgets('permission rows fill the card and adapt to larger text',
      (tester) async {
    for (final scale in [1.0, 1.5]) {
      await tester.pumpWidget(MaterialApp(
        home: MediaQuery(
          data: MediaQueryData(textScaler: TextScaler.linear(scale)),
          child: Scaffold(
            body: SizedBox(
              width: 400,
              child: ReachPermissionGrid(children: [
                for (var i = 0; i < 7; i++)
                  ReachPermissionTile(
                    icon: Icons.check,
                    label: 'P$i',
                    hint: 'Permission $i',
                    enabled: i.isEven,
                    onTap: null,
                  ),
              ]),
            ),
          ),
        ),
      ));
      Rect tile(int index) => tester.getRect(find.byType(ReachPermissionTile).at(index));
      expect(tile(0).left, 0);
      expect(tile(6).right, closeTo(400, 0.1));
      expect(tile(0).height, greaterThanOrEqualTo(38));
      expect(tile(3).top == tile(0).top, scale == 1);
      expect(tester.takeException(), isNull);
    }
  });

  testWidgets('approval retains the requested peer and fingerprint with reduced motion',
      (tester) async {
    await tester.pumpWidget(const MaterialApp(home: MediaQuery(
      data: MediaQueryData(disableAnimations: true),
      child: Scaffold(body: ReachConnectionProgress(
        brand: 'YoriDesk', title: 'Waiting for approval', peer: '123 456',
        detail: 'Verify device fingerprint ABCD-EFGH',
      )),
    )));
    expect(find.text('Waiting for approval'), findsOneWidget);
    expect(find.text('123 456'), findsOneWidget);
    expect(find.textContaining('ABCD-EFGH'), findsOneWidget);
    expect(find.byType(LinearProgressIndicator), findsNothing);
  });

  testWidgets('an active session identifies the controller and exposes permitted actions',
      (tester) async {
    var clicks = 0;
    await tester.pumpWidget(MaterialApp(theme: ThemeData.dark(), home: Scaffold(
      body: SizedBox(width: 300, child: Column(children: [
        const ReachSessionIdentity(state: 'Assistance in progress',
            name: 'Laptop', peer: '123 456', mode: 'Remote desktop session',
            elapsed: Text('00:12')),
        ReachPermissionTile(icon: Icons.keyboard, label: 'Keyboard', hint: 'Input',
            enabled: true, onTap: () => clicks++),
        const ReachPermissionTile(icon: Icons.mic, label: 'Audio', hint: 'Audio',
            enabled: false, onTap: null),
      ])),
    )));
    expect(find.text('Laptop'), findsOneWidget);
    expect(find.text('123 456'), findsOneWidget);
    expect(find.text('00:12'), findsOneWidget);
    await tester.tap(find.text('Keyboard'));
    await tester.tap(find.text('Audio'));
    expect(clicks, 1);
    expect(tester.takeException(), isNull);
  });

  testWidgets('password-only and confirming requests expose only available decisions',
      (tester) async {
    var approvals = 0;
    var rejections = 0;
    Future<void> show({required bool allow, bool pending = false}) =>
        tester.pumpWidget(MaterialApp(home: Scaffold(body: ReachApprovalActions(
          rejectLabel: 'Reject', allowLabel: 'Allow',
          confirming: pending,
          onReject: () => rejections++, onAllow: allow ? () => approvals++ : null,
        ))));
    await show(allow: false);
    expect(find.text('Allow'), findsNothing);
    expect(find.byType(CheckboxListTile), findsNothing);
    await show(allow: true, pending: true);
    expect(tester.widget<FilledButton>(find.byType(FilledButton)).onPressed, isNull);
    expect(find.byType(CheckboxListTile), findsNothing);
    await tester.tap(find.text('Reject'));
    await show(allow: true);
    await tester.tap(find.text('Allow'));
    expect([approvals, rejections], [1, 1]);
  });

  testWidgets('compact and wide control centers expose disconnect as a menu action',
      (tester) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(960, 440);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    var opened = 0;
    var disconnected = 0;
    for (final width in [580.0, 960.0]) {
      await tester.pumpWidget(MaterialApp(home: MediaQuery(
        data: MediaQueryData(size: Size(width, 500)),
        child: Scaffold(body: SizedBox(height: 40, child: ReachSessionBar(
          label: 'Session controls', disconnectLabel: 'Disconnect Laptop',
          onOpen: () => opened++, onDisconnect: () => disconnected++,
          controls: [
            for (final name in ['Display', 'Next display', 'Quality', 'Window',
              'Audio', 'Security', 'Peripherals', 'Tools', 'More', 'Fullscreen'])
              SubmenuButton(menuChildren: const [MenuItemButton(child: Text('Option'))],
                  child: Text(name)),
          ],
        ))),
      )));
      final trigger = width < 740 ? find.byTooltip('Session controls') : find.text('Session controls');
      await tester.tap(trigger);
      await tester.pumpAndSettle();
      expect(find.text('Display'), findsOneWidget);
      final exit = find.text('Disconnect Laptop');
      expect(exit.hitTestable(), findsOneWidget);
      expect(tester.getBottomRight(exit).dy, lessThan(tester.view.physicalSize.height));
      await tester.tap(exit);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    }
    expect([opened, disconnected], [2, 2]);
  });

  testWidgets('latency tooltip follows measured RTT and expires independently of the session', (tester) async {
    int? rtt;
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: ReachHostStatus(
      translateLabel: (s) => s,
      readDevices: () async => '[{"id":"1","name":"Laptop","seconds":1,"rtt_ms":$rtt}]',
      onSessionStart: () async {}, onDisconnect: (_) async {}, home: const SizedBox(),
    ))));
    await tester.pump();
    expect(find.byTooltip('Measuring round-trip latency'), findsOneWidget);
    for (final (value, level) in [(0, 'Low'), (79, 'Low'), (80, 'Low'), (81, 'Medium'), (150, 'Medium'), (151, 'High')]) {
      rtt = value;
      await tester.pump(const Duration(seconds: 1));
      await tester.pump();
      expect(find.byTooltip('Round-trip latency $value ms · $level'), findsOneWidget);
    }
    rtt = null;
    await tester.pump(const Duration(seconds: 1));
    await tester.pump();
    expect(find.byTooltip('Measuring round-trip latency'), findsOneWidget);
    expect(find.text('Laptop is controlling this computer'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('lost host snapshots release the handoff after two failed reads', (tester) async {
    var snapshot = '[{"id":"9","name":"PC","seconds":1,"connections":[9]}]';
    Set<int>? visible;
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: ReachHostStatus(
      translateLabel: (s) => s, readDevices: () async => snapshot,
      onDisplayed: (ids) => visible = ids, onSessionStart: () async {},
      onDisconnect: (_) async {}, home: const SizedBox(),
    ))));
    await tester.pump();
    expect(visible, {9});
    snapshot = '';
    await tester.pump(const Duration(seconds: 1));
    expect(visible, {9});
    await tester.pump(const Duration(seconds: 1));
    expect(visible, isEmpty);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('approved devices open the status page once and disconnect returns home', (tester) async {
    var peers = '[]';
    var openings = 0;
    Set<int>? displayed;
    List<int>? disconnected;
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: ReachHostStatus(
      translateLabel: (s) => s, readDevices: () async => peers,
      onDisplayed: (ids) => displayed = ids,
      onSessionStart: () async { openings++; }, onDisconnect: (ids) async { disconnected = ids; }, home: const Column(children: [ReachHostSidebarCard(), Text('Home page')]),
    ))));
    await tester.pump();
    expect(find.text('Home page').hitTestable(), findsOneWidget);
    peers = '[{"id":"1","name":"Laptop","seconds":59,"connections":[5,7]},{"id":"2","name":"Office","seconds":4}]';
    await tester.pump(const Duration(seconds: 2));
    await tester.pump();
    expect(find.text('Connected devices: 2'), findsOneWidget);
    expect(displayed, {5, 7});
    expect(find.text('00:00:59'), findsOneWidget);
    expect(find.text('Office').hitTestable(), findsOneWidget);
    await tester.tap(find.text('Disconnect').first);
    expect(disconnected, [5, 7]);
    await tester.tap(find.text('Collapse session view'));
    await tester.pump();
    expect(find.text('Home page').hitTestable(), findsOneWidget);
    expect(find.text('Connected devices: 2').hitTestable(), findsOneWidget);
    await tester.pump(const Duration(seconds: 1));
    await tester.pump();
    expect(openings, 1);
    await tester.tap(find.textContaining('This computer is being controlled'));
    await tester.pump();
    expect(find.text('Laptop').hitTestable(), findsOneWidget);
    peers = '[]';
    await tester.pump(const Duration(seconds: 1));
    await tester.pump();
    expect(find.text('Home page').hitTestable(), findsOneWidget);
    peers = '[{"id":"42","name":"","seconds":0}]';
    await tester.pump(const Duration(seconds: 2));
    await tester.pump();
    expect(find.text('42 is controlling this computer'), findsOneWidget);
    expect(openings, 2);
    expect(displayed, isEmpty);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('live status pill displays path, telemetry, duration and triggers toggle', (tester) async {
    var tapped = 0;
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: ReachLiveStatusPill(
      pathLabel: 'P2P',
      isDirect: true,
      delay: '18',
      fps: '60',
      codec: 'H264',
      elapsedText: '02:15',
      tooltip: 'Toggle quality monitor',
      onTap: () => tapped++,
    ))));
    expect(find.text('P2P'), findsOneWidget);
    expect(find.text('18ms'), findsOneWidget);
    expect(find.text('60 FPS'), findsOneWidget);
    expect(find.byTooltip('Toggle quality monitor\nH264 · 02:15'), findsOneWidget);
    await tester.tap(find.text('P2P'));
    expect(tapped, 1);
  });
}

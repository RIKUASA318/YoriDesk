// Run with the same Dart SDK and package config as the Windows client.
import 'dart:ffi';
import 'dart:io';

import 'package:ffi/ffi.dart';

import '../phone_host.dart';

Future<void> main(List<String> args) async {
  final host = PhoneHost.forTest(Directory(args.single).absolute.path);
  final user = DynamicLibrary.open('user32.dll');
  final owner = user.lookupFunction<Uint32 Function(IntPtr, Pointer<Uint32>),
      int Function(int, Pointer<Uint32>)>('GetWindowThreadProcessId');
  final close = user.lookupFunction<
      Int32 Function(IntPtr, Uint32, UintPtr, IntPtr),
      int Function(int, int, int, int)>('PostMessageW');
  final active = user
      .lookupFunction<Int32 Function(IntPtr), int Function(int)>('IsWindow');
  for (var cycle = 0; cycle < 2; cycle++) {
    final window = await host.open();
    using((arena) {
      final owningPid = arena<Uint32>();
      if (owner(window, owningPid) == 0 || owningPid.value != pid) {
        throw StateError('Phone control must share its host process');
      }
    });
    if (await host.open() != window) throw StateError('Duplicate phone window');
    if (close(window, 0x0010, 0, 0) == 0) throw StateError('WM_CLOSE failed');
    for (var i = 0; i < 100 && active(window) != 0; i++) {
      await Future<void>.delayed(const Duration(milliseconds: 100));
    }
    if (active(window) != 0) throw StateError('Window did not close');
  }
  print('In-process iPhone window opened, reused, closed and reopened.');
}

// Open the Windows feature in this process. hostfxr resolves the private
// runtime beside YoriDesk.Phone.dll. No command is run or passed to a shell.
import 'dart:ffi';
import 'dart:io';
import 'dart:isolate';

import 'package:ffi/ffi.dart';

typedef _Handle = Pointer<Void>;
typedef _Out = Pointer<_Handle>;
typedef _Text = Pointer<Utf16>;
typedef _GetMethod = Int32 Function(
    _Text, _Text, _Handle, _Handle, _Handle, _Out);

int _loadPhone(String directory) => using((arena) {
      final host = DynamicLibrary.open('$directory\\hostfxr.dll');
      final initialize = host.lookupFunction<
          Int32 Function(Int32, Pointer<_Text>, _Handle, _Out),
          int Function(int, Pointer<_Text>, _Handle, _Out)>(
        'hostfxr_initialize_for_dotnet_command_line',
      );
      final getDelegate = host.lookupFunction<
          Int32 Function(_Handle, Int32, _Out),
          int Function(_Handle, int, _Out)>('hostfxr_get_runtime_delegate');
      final close =
          host.lookupFunction<Int32 Function(_Handle), int Function(_Handle)>(
              'hostfxr_close');
      final context = arena<_Handle>();
      final argv = arena<_Text>();
      argv.value =
          '$directory\\YoriDesk.Phone.dll'.toNativeUtf16(allocator: arena);

      void check(int result, _Out output) {
        if (result != 0 || output.value == nullptr) {
          throw StateError('YoriDesk.Phone initialization failed ($result)');
        }
      }

      check(initialize(1, argv, nullptr, context), context);
      try {
        final getter = arena<_Handle>();
        // hdt_get_function_pointer resolves the entry in the default context.
        check(getDelegate(context.value, 6, getter), getter);
        final getMethod = getter.value
            .cast<NativeFunction<_GetMethod>>()
            .asFunction<
                int Function(_Text, _Text, _Handle, _Handle, _Handle, _Out)>();
        final method = arena<_Handle>();
        final status = getMethod(
          'YoriPhone.PhoneFeature, YoriDesk.Phone'
              .toNativeUtf16(allocator: arena),
          'Open'.toNativeUtf16(allocator: arena),
          Pointer<Void>.fromAddress(-1), // UNMANAGEDCALLERSONLY_METHOD
          nullptr,
          nullptr,
          method,
        );
        check(status, method);
        return method.value.address;
      } finally {
        close(context.value);
      }
    });

int _show(int address) {
  final open = Pointer<NativeFunction<IntPtr Function()>>.fromAddress(address)
      .asFunction<int Function()>();
  final window = open();
  if (window == 0) throw StateError('Cannot open iPhone control');
  return window;
}

class PhoneHost {
  PhoneHost.installed()
      : _directory = File(Platform.resolvedExecutable)
            .parent
            .uri
            .resolve('phone')
            .toFilePath();
  PhoneHost.forTest(this._directory);

  final String _directory;
  Future<int>? _entry;

  Future<int> open() async {
    if (!Platform.isWindows) throw UnsupportedError('Windows only');
    final directory = _directory;
    final address = await (_entry ??= Isolate.run(() => _loadPhone(directory)));
    // Never block the Flutter window while WPF exchanges Win32 owner messages.
    return Isolate.run(() => _show(address));
  }
}

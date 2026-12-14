part of 'desktop_setting_page.dart';

const _settingsPadding = EdgeInsets.fromLTRB(4, 0, 4, 24);
const _awakeKey = 'allow-reach-idle-wakelock';
const _incomingKey = 'enable-reach-incoming';
const _manualKey = 'enable-yori-manual';

Widget _settingDetail(BuildContext context, String detail) {
  final theme = Theme.of(context);
  return Text(translate(detail),
      style: theme.textTheme.bodyMedium?.copyWith(
          fontSize: 13,
          height: 1.4,
          color: theme.colorScheme.onSurfaceVariant));
}

Widget _settingLabel(BuildContext context, ReachSettingIcon icon, String title,
        String? detail) =>
    Row(children: [
      icon.build(context),
      const SizedBox(width: 16),
      Expanded(
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(translate(title),
            style: Theme.of(context)
                .textTheme
                .titleMedium
                ?.copyWith(fontWeight: FontWeight.w500)),
        if (detail != null) ...[
          const SizedBox(height: 3),
          _settingDetail(context, detail),
        ],
      ])),
    ]);

class _SettingRow extends StatelessWidget {
  final ReachSettingIcon icon;
  final String title;
  final String? detail;
  final Widget control;
  final Widget? body;
  const _SettingRow(this.icon, this.title, this.control,
      {this.detail, this.body});

  @override
  Widget build(BuildContext context) {
    final label = _settingLabel(context, icon, title, detail);
    return YoriSettingsCard([
      ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 68),
          child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
              child: LayoutBuilder(builder: (context, box) {
                if (box.maxWidth < 390 ||
                    MediaQuery.textScalerOf(context).scale(16) > 24) {
                  return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        label,
                        const SizedBox(height: 8),
                        Align(alignment: Alignment.centerRight, child: control),
                      ]);
                }
                return Row(children: [
                  Expanded(child: label),
                  const SizedBox(width: 10),
                  ConstrainedBox(
                      constraints: BoxConstraints(maxWidth: box.maxWidth * .5),
                      child: control),
                ]);
              }))),
      if (body != null) ...[const Divider(height: 1), body!],
    ]);
  }
}

Widget _settingSwitch(String title, bool value, ValueChanged<bool>? change) =>
    Row(mainAxisSize: MainAxisSize.min, children: [
      ExcludeSemantics(child: Text(translate(value ? 'On' : 'Off'))),
      const SizedBox(width: 8),
      Semantics(
          container: true,
          label: translate(title),
          child: Switch.adaptive(value: value, onChanged: change)),
    ]);

Widget _settingChoice(String title, String current, Map<String, String> choices,
        ValueChanged<String>? change) =>
    Builder(builder: (context) {
      final theme = Theme.of(context);
      final accent = theme.colorScheme.primary;
      return Semantics(
          container: true,
          label: translate(title),
          child: PopupMenuButton<String>(
            enabled: change != null,
            tooltip: translate(title),
            position: PopupMenuPosition.under,
            shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
                side: BorderSide(color: theme.dividerColor)),
            elevation: 2,
            onSelected: change,
            itemBuilder: (_) => [
              for (final e in choices.entries)
                PopupMenuItem(
                    value: e.key,
                    height: 36,
                    padding: const EdgeInsets.symmetric(horizontal: 6),
                    child: Semantics(
                        selected: e.key == current,
                        child: Container(
                            constraints: const BoxConstraints(minHeight: 32),
                            decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(8),
                                color: e.key == current
                                    ? accent.withOpacity(0.10)
                                    : null),
                            child: Row(children: [
                              Container(
                                  width: 3,
                                  height: 16,
                                  decoration: BoxDecoration(
                                      color: e.key == current ? accent : null,
                                      borderRadius: BorderRadius.circular(2))),
                              const SizedBox(width: 8),
                              Flexible(child: Text(translate(e.value))),
                            ])))),
            ],
            child: Container(
                width: 244,
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                decoration: BoxDecoration(
                    color: theme.brightness == Brightness.dark
                        ? const Color(0xFF2B2A40)
                        : const Color(0xFFF6F7FC),
                    border: Border.all(color: theme.dividerColor),
                    borderRadius: BorderRadius.circular(8)),
                child: Row(children: [
                  Expanded(
                      child: Text(translate(choices[current] ?? current),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: change == null
                              ? TextStyle(color: theme.disabledColor)
                              : null)),
                  const SizedBox(width: 8),
                  const Icon(Icons.expand_more, size: 16),
                ])),
          ));
    });

class _StartupRow extends StatefulWidget {
  const _StartupRow();
  @override
  State<_StartupRow> createState() => _StartupRowState();
}

class _StartupRowState extends State<_StartupRow> with WidgetsBindingObserver {
  int? status;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    update('read');
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) update('read');
  }

  Future<int> run(String command) async {
    final exe = File(Platform.resolvedExecutable).parent;
    return (await Process.run(
            '${exe.path}/YoriUpdate.exe', ['--tray-startup', command]))
        .exitCode;
  }

  Future<void> update(String command) async {
    if (busy) return;
    setState(() => busy = true);
    int next = 3;
    try {
      next = await run(command);
      if (command != 'read' && next != (command == 'on' ? 0 : 1)) {
        if (mounted) showToast(translate('Startup setting was not changed.'));
        next = await run('read');
      }
    } on ProcessException catch (e) {
      debugPrint('YoriDesk startup: $e');
    } finally {
      if (mounted) {
        setState(() {
          status = next;
          busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    const title = 'Start at sign-in';
    final ready = status == 0 || status == 1;
    return _SettingRow(
        ReachSettingIcon.startup,
        title,
        status == 4
            ? TextButton(
                onPressed: () => launchUrlString('ms-settings:startupapps'),
                child: Text(translate('Open startup settings')))
            : _settingSwitch(title, status == 0,
                ready && !busy ? (on) => update(on ? 'on' : 'off') : null),
        detail: status == 4
            ? 'This startup entry is disabled in Windows.'
            : status == null || ready
                ? 'Start YoriDesk in the tray when you sign in.'
                : 'The Windows startup entry is unavailable.');
  }
}

class _ProxyRow extends StatefulWidget {
  final void Function(VoidCallback) authorize;
  const _ProxyRow(this.authorize);

  @override
  State<_ProxyRow> createState() => _ProxyRowState();
}

class _ProxyRowState extends State<_ProxyRow> {
  final host = TextEditingController(), port = TextEditingController();
  final user = TextEditingController(), password = TextEditingController();
  bool ready = false, manual = false, busy = false, obscure = true;
  String scheme = 'http', feedback = '';
  // Never put the stored password in the form or copy it to another endpoint.
  (String, String?, int?, String)? savedTarget;
  bool hadPassword = false, removePassword = false;
  (String, String?, int?, String) get target =>
      (scheme, address, int.tryParse(port.text), user.text);
  bool get changed => manual
      ? target != savedTarget || password.text.isNotEmpty || removePassword
      : savedTarget != null;

  void selectMode(bool next) {
    if (manual == next) return;
    setState(() {
      manual = next;
      feedback = '';
      password.clear();
      obscure = true;
      removePassword = false;
    });
  }

  static const protocols = {
    'http': 'HTTP',
    'https': 'HTTPS',
    'socks5': 'SOCKS5'
  };
  static const ports = {'http': 80, 'https': 443, 'socks5': 1080};

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final saved = await bind.mainGetSocks();
      if (!mounted) return;
      final raw = saved.isEmpty ? '' : saved.first;
      manual = raw.isNotEmpty;
      if (manual) {
        final uri = Uri.parse(raw.contains('://') ? raw : 'socks5://$raw');
        scheme = uri.scheme;
        host.text = uri.host;
        port.text = (uri.hasPort ? uri.port : ports[scheme] ?? '').toString();
        if (saved.length >= 3) {
          user.text = saved[1];
          hadPassword = saved[2].isNotEmpty;
        }
        savedTarget = target;
      } else {
        port.text = '80';
      }
    } catch (_) {
      feedback = 'Could not read proxy settings';
    }
    if (mounted) setState(() => ready = true);
  }

  @override
  void dispose() {
    for (final field in [host, port, user, password]) {
      field.dispose();
    }
    super.dispose();
  }

  String? get address {
    var value = host.text.trim();
    if (value.startsWith('[') && value.endsWith(']')) {
      value = value.substring(1, value.length - 1);
    }
    if (value.isEmpty || RegExp(r'[\s/?#@\\%]').hasMatch(value)) return null;
    if (value.contains(':') &&
        InternetAddress.tryParse(value)?.type != InternetAddressType.IPv6) {
      return null;
    }
    return value;
  }

  Future<void> submit({bool clear = false, bool test = false}) async {
    if (!mounted || busy || isOptionFixed('proxy-url')) return;
    if (!test && (!changed || manual == clear)) return;
    final server = address, number = int.tryParse(port.text);
    if (!clear &&
        (server == null ||
            number == null ||
            number < 1 ||
            number > 65535 ||
            !protocols.containsKey(scheme))) {
      setState(() => feedback = 'Check the address and port');
      return;
    }
    setState(() {
      busy = true;
      feedback = '';
    });
    try {
      if (test) {
        final socket = await Socket.connect(server!, number!,
            timeout: const Duration(seconds: 5));
        socket.destroy();
        feedback = 'Proxy port reachable';
      } else {
        final endpoint = clear
            ? ''
            : '$scheme://${server!.contains(':') ? '[$server]' : server}:$number';
        final name = clear ? '' : user.text;
        final secret = clear ? '' : password.text;
        await bind.mainSetSocks(
            proxy: endpoint, username: name, password: secret);
        final saved = await bind.mainGetSocks();
        final ok = clear
            ? saved.isEmpty || saved.first.isEmpty
            : saved.length >= 3 &&
                saved[0] == endpoint &&
                saved[1] == name &&
                saved[2] == secret;
        if (!mounted) return;
        if (ok) {
          savedTarget = clear ? null : target;
          hadPassword = secret.isNotEmpty;
          if (clear) user.clear();
          password.clear();
          obscure = true;
          removePassword = false;
        }
        feedback = ok ? 'Applied' : 'Failed';
      }
    } catch (_) {
      feedback = test ? 'Proxy port unreachable' : 'Failed';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final editable = ready && !busy && !isOptionFixed('proxy-url');
    final hasSavedPassword = target == savedTarget && hadPassword;
    final canSubmit = editable &&
        address != null &&
        (int.tryParse(port.text) ?? 0) > 0 &&
        (int.tryParse(port.text) ?? 65536) <= 65535 &&
        protocols.containsKey(scheme);
    Widget formRow(String? title, Widget input) =>
        LayoutBuilder(builder: (context, box) {
          final label = title == null ? null : Text(translate(title));
          if (box.maxWidth < 260 ||
              MediaQuery.textScalerOf(context).scale(16) > 24) {
            if (label == null) return input;
            return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [label, const SizedBox(height: 5), input]);
          }
          return Row(children: [
            SizedBox(width: 94, child: label),
            Expanded(child: input)
          ]);
        });
    Widget field(String title, TextEditingController controller,
            {bool secret = false, String? hint}) =>
        formRow(
            title,
            Semantics(
                label: translate(title),
                child: TextField(
                    controller: controller,
                    enabled: editable,
                    obscureText: secret && obscure,
                    onChanged: (_) => setState(() {
                          if (!secret) password.clear();
                          removePassword = false;
                          feedback = '';
                        }),
                    keyboardType: controller == port
                        ? TextInputType.number
                        : TextInputType.text,
                    decoration: InputDecoration(
                        isDense: true,
                        hintText: hint == null ? null : translate(hint),
                        border: const OutlineInputBorder(),
                        suffixIcon: secret
                            ? IconButton(
                                tooltip: translate(obscure
                                    ? 'Show password'
                                    : 'Hide password'),
                                icon: Icon(
                                    obscure
                                        ? Icons.visibility_off_outlined
                                        : Icons.visibility_outlined,
                                    size: 18),
                                onPressed: () =>
                                    setState(() => obscure = !obscure))
                            : null))));
    return _SettingRow(
        ReachSettingIcon.network,
        'Proxy settings',
        _settingChoice(
            'Proxy',
            manual ? 'manual' : 'none',
            const {'none': 'No proxy', 'manual': 'Manual proxy'},
            editable ? (mode) => selectMode(mode == 'manual') : null),
        detail: !manual && changed ? 'Apply to turn off the proxy.' : null,
        body: manual
            ? Padding(
                padding:
                    const EdgeInsets.symmetric(horizontal: 24, vertical: 18),
                child: Align(
                    alignment: Alignment.centerLeft,
                    child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 350),
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              formRow(
                                  'Protocol',
                                  _settingChoice(
                                      'Protocol',
                                      scheme,
                                      protocols,
                                      editable
                                          ? (value) => setState(() {
                                                if (port.text ==
                                                    ports[scheme]?.toString()) {
                                                  port.text =
                                                      ports[value].toString();
                                                }
                                                if (scheme != value) {
                                                  password.clear();
                                                }
                                                removePassword = false;
                                                scheme = value;
                                                feedback = '';
                                              })
                                          : null)),
                              const SizedBox(height: 14),
                              field('Proxy address', host),
                              const SizedBox(height: 12),
                              field('Port', port),
                              const SizedBox(height: 12),
                              field('Username', user, hint: 'Optional'),
                              const SizedBox(height: 12),
                              field('Password', password,
                                  secret: true,
                                  hint: hasSavedPassword && !removePassword
                                      ? 'Password saved'
                                      : 'Optional'),
                              if (hasSavedPassword && password.text.isEmpty)
                                CheckboxListTile(
                                  contentPadding: EdgeInsets.zero,
                                  value: removePassword,
                                  title:
                                      Text(translate('Remove saved password')),
                                  onChanged: editable
                                      ? (v) => setState(
                                          () => removePassword = v ?? false)
                                      : null,
                                ),
                              const SizedBox(height: 14),
                              formRow(
                                  null,
                                  Wrap(spacing: 8, runSpacing: 4, children: [
                                    OutlinedButton(
                                        onPressed: canSubmit
                                            ? () => submit(test: true)
                                            : null,
                                        child: Text(translate('Test port'))),
                                    ElevatedButton(
                                        onPressed: canSubmit && changed
                                            ? () =>
                                                widget.authorize(() => submit())
                                            : null,
                                        child: Text(translate('Apply'))),
                                  ])),
                              if (feedback.isNotEmpty)
                                formRow(null, Text(translate(feedback))),
                            ]))))
            : changed
                ? Padding(
                    padding: const EdgeInsets.all(12),
                    child: Wrap(
                        alignment: WrapAlignment.end,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 8,
                        children: [
                          if (feedback.isNotEmpty) Text(translate(feedback)),
                          TextButton(
                              onPressed:
                                  editable ? () => selectMode(true) : null,
                              child: Text(translate('Cancel'))),
                          FilledButton(
                              onPressed: editable
                                  ? () => widget
                                      .authorize(() => submit(clear: true))
                                  : null,
                              child: Text(translate('Apply'))),
                        ]))
                : feedback.isEmpty
                    ? null
                    : Padding(
                        padding: const EdgeInsets.all(12),
                        child: Text(translate(feedback))));
  }
}

Widget _aboutCard(String title, List<Widget> rows) => YoriSettingsCard([
      Padding(
        padding: const EdgeInsets.fromLTRB(18, 16, 18, 6),
        child: Builder(
            builder: (context) => Text(translate(title),
                style: Theme.of(context)
                    .textTheme
                    .titleMedium
                    ?.copyWith(fontWeight: FontWeight.w600))),
      ),
      ...rows,
      const SizedBox(height: 6),
    ]);

class _WindowsKeyboardMode extends StatefulWidget {
  const _WindowsKeyboardMode();
  @override
  State<_WindowsKeyboardMode> createState() => _WindowsKeyboardModeState();
}

class _WindowsKeyboardModeState extends State<_WindowsKeyboardMode> {
  @override
  Widget build(BuildContext context) {
    const options = {
      kKeyMapMode: 'Map mode',
      kKeyTranslateMode: 'Translate mode',
      kKeyLegacyMode: 'Legacy mode',
    };
    final current = bind.mainGetUserDefaultOption(key: kOptionKeyboardMode);
    return _SettingRow(
        ReachSettingIcon.keyboard,
        'Keyboard mode',
        _settingChoice(
            'Keyboard mode',
            options.containsKey(current) ? current : kKeyMapMode,
            options,
            isOptionFixed(kOptionKeyboardMode)
                ? null
                : (mode) async {
                    await bind.mainSetUserDefaultOption(
                        key: kOptionKeyboardMode, value: mode);
                    if (mounted) setState(() {});
                  }));
  }
}

Widget _windowsTrackpadSpeed() => YoriSettingsCard([
      Padding(
        padding: const EdgeInsets.fromLTRB(18, 14, 18, 6),
        child: Builder(
            builder: (context) => _settingLabel(context,
                ReachSettingIcon.permissions, 'Default trackpad speed', null)),
      ),
      Padding(
        padding: const EdgeInsetsDirectional.fromSTEB(0, 0, 18, 10),
        child: YoriTrackpadSpeed(
          initial: int.tryParse(
                  bind.mainGetUserDefaultOption(key: kKeyTrackpadSpeed)) ??
              kDefaultTrackpadSpeed,
          save: isOptionFixed(kKeyTrackpadSpeed)
              ? null
              : (v) => bind.mainSetUserDefaultOption(
                  key: kKeyTrackpadSpeed, value: v.toString()),
        ),
      ),
    ]);

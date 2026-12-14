part of 'desktop_setting_page.dart';

// Read-only navigation must never call the Windows elevation helper. Keep
// write authorization scoped to the current pane, just as for the PIN gate.
abstract class _ProtectedPreferences<T extends StatefulWidget> extends State<T>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;
  // A PIN change invalidates the other pane too, even if its tab is kept alive.
  static int _pinRevision = 0;
  int? _authorizedRevision;
  bool _checking = false;

  void refresh() {
    if (mounted) setState(() {});
  }

  void lock() {
    _pinRevision++;
    refresh();
  }

  Future<void> edit(VoidCallback change) async {
    if (!mounted || _checking) return;
    final revision = _pinRevision;
    if (_authorizedRevision == revision ||
        (!bind.mainIsInstalled() && bind.mainGetUnlockPin().isEmpty)) {
      change();
      return;
    }
    _checking = true;
    try {
      await _authorizeSettingsChange(() {
        if (!mounted || revision != _pinRevision) return;
        _authorizedRevision = revision;
        change();
      });
    } finally {
      _checking = false;
    }
  }

  Future<void> save(String key, String value) async {
    if (isOptionFixed(key)) return;
    try {
      await bind.mainSetOption(key: key, value: value);
      if (mounted && bind.mainGetOptionSync(key: key) != value) {
        showToast(translate('Settings could not be saved.'));
      }
    } catch (_) {
      if (mounted) showToast(translate('Settings could not be saved.'));
    } finally {
      refresh();
    }
  }

  Widget toggle(ReachSettingIcon icon, String label, String key,
      {String? detail}) {
    return _SettingRow(
        icon,
        label,
        _settingSwitch(
            label,
            mainGetBoolOptionSync(key),
            isOptionFixed(key)
                ? null
                : (v) => edit(() => save(key, bool2option(key, v)))),
        detail: detail);
  }
}

enum _SecurityPanel { overview, permissions, restrictions }

class _WindowsSafetyState extends _ProtectedPreferences<_Safety> {
  _SecurityPanel panel = _SecurityPanel.overview;
  void open(_SecurityPanel value) => setState(() => panel = value);

  Widget pinRow() {
    final hasPin = bind.mainGetUnlockPin().isNotEmpty;
    final fixed = isOptionFixed(kOptionDisableUnlockPin);
    void configure() {
      showDialog<void>(
        context: context,
        barrierDismissible: false,
        builder: (_) => YoriCustomCodeDialog.pin(
          translate: translate,
          maxLength: bind.mainMaxEncryptLen(),
          hasCode: hasPin,
          onSave: (value) async {
            if (!mounted || isOptionFixed(kOptionDisableUnlockPin) || isUnlockPinDisabled()) return false;
            final error = bind.mainSetUnlockPin(pin: value);
            if (error.isNotEmpty) return false;
            lock();
            return true;
          },
        ),
      );
    }
    return _SettingRow(
        ReachSettingIcon.lock,
        'Settings PIN',
        Wrap(
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 6,
            children: [
              if (hasPin)
                TextButton(
                    onPressed: fixed ? null : () => edit(configure),
                    child: Text(translate('Change settings PIN'))),
              _settingSwitch(
                  'Settings PIN',
                  hasPin,
                  fixed
                      ? null
                      : (enable) => edit(() {
                            if (enable) return configure();
                            final error = bind.mainSetUnlockPin(pin: '');
                            if (error.isNotEmpty) showToast(translate(error));
                            lock();
                          })),
            ]));
  }

  Widget verificationRow() {
    final enabled = bind.mainHasValid2FaSync();
    void configure() => edit(() => change2fa(callback: refresh));
    return _SettingRow(
        ReachSettingIcon.verify,
        'Two-step verification',
        _settingSwitch('Two-step verification', enabled, (enable) {
          if (enable) return configure();
          CommonConfirmDialog(gFFI.dialogManager,
              translate('cancel-2fa-confirm-tip'), configure);
        }));
  }

  List<Widget> overview() {
    const syncKey = kOptionAllowSyncClipboardBetweenSessions;
    const syncLabel = 'Sync clipboard between sessions';
    final mode = bind.mainGetOptionSync(key: kOptionAccessMode);
    final custom = mode != 'full' && mode != 'view';
    final current = custom ? defaultOptionAccessMode : mode;
    return [
      toggle(ReachSettingIcon.assist, 'Accept remote assistance', _incomingKey),
      toggle(ReachSettingIcon.approval, 'Allow manual requests', _manualKey,
          detail: 'Let others request approval without a code.'),
      _SettingRow(
          ReachSettingIcon.permissions,
          'Remote permissions',
          _settingChoice(
              'Remote permissions',
              current,
              {
                defaultOptionAccessMode: 'Custom',
                'view': 'Screen Share',
                'full': 'Full Access',
              },
              isOptionFixed(kOptionAccessMode)
                  ? null
                  : (value) {
                      if (value != current) {
                        edit(() => save(kOptionAccessMode, value));
                      }
                    }),
          body: custom
              ? YoriSettingsLink(
                  subrow: true,
                  actionLabel: translate('Manage permissions'),
                  onTap: () => open(_SecurityPanel.permissions),
                  child: _settingDetail(
                      context, 'Keyboard, clipboard, files and audio'),
                )
              : null),
      verificationRow(),
      if (bind.mainIsInstalled() && !isUnlockPinDisabled()) pinRow(),
      YoriSettingsCard([
        YoriSettingsLink(
          actionLabel: translate('Manage restrictions'),
          onTap: () => open(_SecurityPanel.restrictions),
          child: _settingLabel(context, ReachSettingIcon.restrictions,
              'Access restrictions', 'Idle timeout and allowed devices'),
        ),
      ]),
      // Older versions offered opt-in forwarding between concurrent sessions.
      // Keep a local opt-out, independent of the host's clipboard permission.
      if (mainGetLocalBoolOptionSync(syncKey))
        _SettingRow(
            ReachSettingIcon.clipboard,
            syncLabel,
            _settingSwitch(
                syncLabel,
                true,
                isOptionFixed(syncKey)
                    ? null
                    : (_) async {
                        await mainSetLocalBoolOption(syncKey, false);
                        refresh();
                      }),
            detail: 'sync-clipboard-between-sessions-tip'),
    ];
  }

  List<Widget> permissions() => [
        toggle(ReachSettingIcon.keyboard, 'Enable keyboard/mouse',
            kOptionEnableKeyboard),
        toggle(ReachSettingIcon.clipboard, 'Enable clipboard',
            kOptionEnableClipboard),
        toggle(ReachSettingIcon.files, 'Enable file transfer',
            kOptionEnableFileTransfer),
        toggle(
            ReachSettingIcon.audio, 'Share system audio', kOptionEnableAudio),
        if (bind.mainSupportedPrivacyModeImpls() != '[]')
          toggle(ReachSettingIcon.display, 'Enable privacy mode',
              kOptionEnablePrivacyMode,
              detail: 'privacy_local_display_hint'),
        toggle(ReachSettingIcon.restart, 'Enable remote restart',
            kOptionEnableRemoteRestart),
        toggle(ReachSettingIcon.localKeys, 'Enable blocking user input',
            kOptionEnableBlockInput),
        toggle(ReachSettingIcon.camera, 'Enable camera', kOptionEnableCamera),
        toggle(ReachSettingIcon.terminal, 'Enable terminal',
            kOptionEnableTerminal),
        toggle(ReachSettingIcon.network, 'Enable TCP tunneling',
            kOptionEnableTunnel),
        toggle(
            ReachSettingIcon.permissions,
            'Enable remote configuration modification',
            kOptionAllowRemoteConfigModification),
      ];

  Widget allowList(bool byId) {
    final key = byId ? kOptionIdWhitelist : kOptionWhitelist;
    final active = byId ? idWhitelistNotEmpty() : whitelistNotEmpty();
    return _SettingRow(
        byId ? ReachSettingIcon.paired : ReachSettingIcon.network,
        byId ? 'ID whitelisting' : 'IP Whitelisting',
        TextButton(
            onPressed: isOptionFixed(key)
                ? null
                : () => edit(() {
                      if (byId) {
                        changeIdWhiteList(callback: refresh);
                      } else {
                        changeWhiteList(callback: refresh);
                      }
                    }),
            child: Text(translate(active ? 'Edit' : 'Configure'))),
        detail: active
            ? (byId ? 'Use ID whitelisting' : 'Use IP Whitelisting')
            : 'Off');
  }

  Widget timeoutRow() {
    const option = kOptionAllowAutoDisconnect;
    const minutes = kOptionAutoDisconnectTimeout;
    final enabled = mainGetBoolOptionSync(option);
    final saved = int.tryParse(bind.mainGetOptionSync(key: minutes)) ?? 10;
    final current = saved > 0 ? saved : 10;
    final choices = <String, String>{
      'off': 'Off',
      for (final n in <int>{5, 10, 15, 30, 60, current})
        '$n': '$n ${translate('min')}',
    };
    return _SettingRow(
        ReachSettingIcon.timer,
        'Disconnect when idle',
        _settingChoice(
            'Disconnect when idle',
            enabled ? '$current' : 'off',
            choices,
            isOptionFixed(option) || isOptionFixed(minutes)
                ? null
                : (value) {
                    if (value == (enabled ? '$current' : 'off')) return;
                    edit(() async {
                      if (value != 'off') {
                        await save(minutes, value);
                        if (!mounted ||
                            bind.mainGetOptionSync(key: minutes) != value) {
                          return;
                        }
                      }
                      await save(option, bool2option(option, value != 'off'));
                    });
                  }));
  }

  List<Widget> restrictions() => [
        if (bind.mainIsInstalled())
          toggle(
              ReachSettingIcon.window,
              'Only accept requests while the window is open',
              'allow-only-conn-window-open'),
        timeoutRow(),
        allowList(true),
        allowList(false),
        // Keep opt-outs for people who enabled these features in older builds.
        if (bind.mainIsShareRdp())
          _SettingRow(
              ReachSettingIcon.paired,
              'Enable RDP session sharing',
              _settingSwitch(
                  'Enable RDP session sharing',
                  true,
                  (_) => edit(() async {
                        await bind.mainSetShareRdp(enable: false);
                        refresh();
                      }))),
        if (bind.mainHasValidBotSync())
          _SettingRow(
              ReachSettingIcon.approval,
              'Telegram bot',
              _settingSwitch(
                  'Telegram bot',
                  true,
                  (_) => CommonConfirmDialog(
                      gFFI.dialogManager,
                      translate('cancel-bot-confirm-tip'),
                      () => edit(() => changeBot(callback: refresh))))),
      ];

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final heading = panel == _SecurityPanel.permissions
        ? 'Permission details'
        : 'Access restrictions';
    return AnimatedSwitcher(
        duration: MediaQuery.disableAnimationsOf(context)
            ? Duration.zero
            : const Duration(milliseconds: 150),
        switchInCurve: Curves.easeOut,
        layoutBuilder: (current, previous) =>
            Stack(fit: StackFit.expand, children: [
              for (final old in previous)
                IgnorePointer(
                    child: ExcludeSemantics(child: ExcludeFocus(child: old))),
              if (current != null) current,
            ]),
        child: ListView(
            key: PageStorageKey(panel),
            padding: _settingsPadding,
            children: [
              if (panel != _SecurityPanel.overview)
                Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Row(children: [
                      IconButton(
                          tooltip: translate('Back'),
                          icon: const Icon(Icons.arrow_back_rounded),
                          onPressed: () => open(_SecurityPanel.overview)),
                      const SizedBox(width: 6),
                      Expanded(
                          child: Text(translate(heading),
                              style: Theme.of(context).textTheme.titleMedium)),
                    ])),
              ...switch (panel) {
                _SecurityPanel.overview => overview(),
                _SecurityPanel.permissions => permissions(),
                _SecurityPanel.restrictions => restrictions(),
              },
            ]));
  }
}

class _WindowsNetworkState extends _ProtectedPreferences<_Network> {
  @override
  Widget build(BuildContext context) {
    super.build(context);
    return ListView(padding: _settingsPadding, children: [
      if (!bind.isOutgoingOnly())
        toggle(ReachSettingIcon.paired, 'Discoverable on local network',
            'enable-lan-discovery',
            detail:
                'Other devices on the same network can find this computer. Approval or verification is still required.'),
      if (bind.mainGetBuildinOption(key: kOptionHideProxySetting) != 'Y')
        _ProxyRow(edit),
      if (mainGetBoolOptionSync(kOptionDirectServer))
        toggle(ReachSettingIcon.paired, 'Enable direct IP access',
            kOptionDirectServer),
    ]);
  }
}

class _WindowsDisplayOptions extends StatefulWidget {
  const _WindowsDisplayOptions();
  @override
  State<_WindowsDisplayOptions> createState() => _WindowsDisplayOptionsState();
}

class _WindowsDisplayOptionsState extends State<_WindowsDisplayOptions> {
  @override
  Widget build(BuildContext context) {
    const cursor = kOptionShowRemoteCursor;
    const hardware = kOptionEnableHwcodec;
    return Column(children: [
      if (isMacOS)
        _SettingRow(
            ReachSettingIcon.gpu,
            'Use texture rendering',
            _settingSwitch(
                'Use texture rendering',
                bind.mainGetUseTextureRender(),
                isOptionFixed(kOptionTextureRender)
                    ? null
                    : (on) async {
                        await bind.mainSetLocalOption(
                            key: kOptionTextureRender, value: on ? 'Y' : 'N');
                        if (mounted) setState(() {});
                      }),
            detail: 'texture_render_tip'),
      if (bind.mainHasHwcodec() || bind.mainHasVram())
        _SettingRow(
            ReachSettingIcon.gpu,
            'Hardware acceleration',
            _settingSwitch(
                'Hardware acceleration',
                mainGetBoolOptionSync(hardware),
                isOptionFixed(hardware)
                    ? null
                    : (on) async {
                        await mainSetBoolOption(hardware, on);
                        if (on) bind.mainCheckHwcodec();
                        if (mounted) setState(() {});
                      }),
            detail:
                'Use the GPU for video encoding and decoding when supported.'),
      _SettingRow(
          ReachSettingIcon.cursor,
          'Show remote cursor',
          _settingSwitch(
              'Show remote cursor',
              getOtherDefaultSettingOption(cursor) == 'Y',
              isOtherDefaultSettingReadOnly(cursor)
                  ? null
                  : (on) async {
                      await setOtherDefaultSettingOption(
                          cursor, on ? 'Y' : defaultOptionNo);
                      if (mounted) setState(() {});
                    }),
          detail: 'Show the pointer of the remote computer.'),
      if (!bind.isOutgoingOnly() && !mainGetBoolOptionSync(kOptionEnableAbr))
        _SettingRow(
            ReachSettingIcon.quality,
            'Restore automatic bitrate',
            TextButton(
                onPressed: isOptionFixed(kOptionEnableAbr)
                    ? null
                    : () async {
                        await mainSetBoolOption(kOptionEnableAbr, true);
                        if (mounted) setState(() {});
                      },
                child: Text(translate('Enable'))),
            detail: 'Adjust outgoing video to network conditions.'),
    ]);
  }
}

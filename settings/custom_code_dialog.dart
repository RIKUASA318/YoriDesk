import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_hbb/common/widgets/custom_password.dart';

/// The saved credential is never read into the form. Only the two new
/// entries live here, for the lifetime of this route.
class YoriCustomCodeDialog extends StatefulWidget {
  const YoriCustomCodeDialog({
    super.key,
    required this.translate,
    required this.maxLength,
    required this.hasCode,
    required this.onSave,
    this.onRemove,
  }) : settingsPin = false;

  const YoriCustomCodeDialog.pin({
    super.key,
    required this.translate,
    required this.maxLength,
    required this.hasCode,
    required this.onSave,
  })  : settingsPin = true,
        onRemove = null;

  final bool settingsPin;

  final String Function(String) translate;
  final int maxLength;
  final bool hasCode;
  final Future<bool> Function(String) onSave;
  final Future<bool> Function()? onRemove;

  @override
  State<YoriCustomCodeDialog> createState() => _YoriCustomCodeDialogState();
}

class _YoriCustomCodeDialogState extends State<YoriCustomCodeDialog> {
  final code = TextEditingController();
  final repeat = TextEditingController();
  final confirmFocus = FocusNode();
  final rules = [
    DigitValidationRule(),
    UppercaseValidationRule(),
    LowercaseValidationRule()
  ];
  final visible = [false, false];
  bool removing = false;
  bool busy = false;
  String? failure;
  String tr(String key) => widget.translate(key);

  @override
  void dispose() {
    code.dispose();
    repeat.dispose();
    confirmFocus.dispose();
    super.dispose();
  }

  String? get problem {
    final value = code.text;
    if (value.characters.length > widget.maxLength ||
        repeat.text.characters.length > widget.maxLength) {
      return 'The value is too long.';
    }
    if (value != value.trim()) return 'Remove leading or trailing spaces.';
    if (widget.settingsPin) {
      if (value.characters.length < 4) return 'Use at least 4 characters.';
    } else if (value.characters.length < 8 ||
        !rules.every((rule) => rule.validate(value))) {
      return 'Use at least 8 characters with uppercase and lowercase letters and a number.';
    }
    if (repeat.text.isNotEmpty && value != repeat.text) {
      return 'The confirmation is not identical.';
    }
    return null;
  }

  bool get canSave =>
      !busy && (removing || (repeat.text.isNotEmpty && problem == null));

  Future<void> submit() async {
    if (!canSave) return;
    setState(() {
      busy = true;
      failure = null;
      visible.fillRange(0, 2, false);
    });
    bool ok = false;
    try {
      ok = removing ? await widget.onRemove!() : await widget.onSave(code.text);
    } catch (_) {
      // Never expose exception contents or a submitted credential.
    }
    if (!mounted) return;
    if (ok) {
      Navigator.of(context).pop();
    } else {
      setState(() {
        busy = false;
        failure = 'Settings could not be saved.';
      });
    }
  }

  void cancel() {
    if (busy) return;
    if (removing) {
      setState(() {
        removing = false;
        failure = null;
      });
    } else {
      Navigator.of(context).pop();
    }
  }

  Widget field(int index) {
    final first = index == 0;
    final colors = Theme.of(context).colorScheme;
    final label = widget.settingsPin
        ? tr(first ? 'PIN' : 'Confirm PIN')
        : tr(first ? 'Custom code' : 'Confirm custom code');
    return TextField(
      controller: first ? code : repeat,
      autofocus: first,
      focusNode: first ? null : confirmFocus,
      obscureText: !visible[index],
      enabled: !busy,
      autocorrect: false,
      enableSuggestions: false,
      enableIMEPersonalizedLearning: false,
      maxLength: widget.maxLength,
      maxLengthEnforcement: MaxLengthEnforcement.none,
      textInputAction: first ? TextInputAction.next : TextInputAction.done,
      onEditingComplete: first ? confirmFocus.requestFocus : submit,
      onChanged: (_) => setState(() => failure = null),
      decoration: InputDecoration(
        labelText: label,
        counterText: '',
        filled: true,
        fillColor: colors.primary.withOpacity(.035),
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 14, vertical: 16),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: BorderSide(color: Theme.of(context).dividerColor),
        ),
        suffixIcon: IconButton(
          tooltip: tr(visible[index] ? 'Hide password' : 'Show password'),
          icon: Icon(
              visible[index]
                  ? Icons.visibility_off_outlined
                  : Icons.visibility_outlined,
              size: 19),
          onPressed: busy
              ? null
              : () => setState(() => visible[index] = !visible[index]),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final title = widget.settingsPin
        ? (widget.hasCode ? 'Change settings PIN' : 'Set PIN')
        : removing
            ? 'Remove custom code?'
            : widget.hasCode
                ? 'Change custom code'
                : 'Set custom code';
    final issue = removing ? null : problem;
    final message = failure ??
        (removing
            ? 'Removing this code switches verification to temporary codes only.'
            : issue ??
                (widget.settingsPin
                    ? 'This PIN protects settings on this computer.'
                    : 'Valid until changed'));
    final error = failure != null ||
        (issue != null &&
            (repeat.text.isNotEmpty ||
                code.text != code.text.trim() ||
                code.text.characters.length > widget.maxLength));
    return PopScope(
      canPop: !busy,
      child: CallbackShortcuts(
          bindings: {const SingleActivator(LogicalKeyboardKey.escape): cancel},
          child: Dialog(
            insetPadding: const EdgeInsets.all(16),
            shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(18),
                side: BorderSide(color: theme.dividerColor)),
            backgroundColor: colors.surface,
            surfaceTintColor: Colors.transparent,
            child: SizedBox(
              width: 424,
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(24),
                child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(children: [
                        Icon(
                            removing
                                ? Icons.delete_outline_rounded
                                : Icons.lock_outline_rounded,
                            color: removing ? colors.error : colors.primary,
                            size: 22),
                        const SizedBox(width: 10),
                        Expanded(
                            child: Text(tr(title),
                                style: theme.textTheme.titleLarge?.copyWith(
                                    fontSize: 19,
                                    fontWeight: FontWeight.w600))),
                      ]),
                      const SizedBox(height: 22),
                      if (!removing) ...[
                        field(0),
                        const SizedBox(height: 16),
                        field(1),
                        const SizedBox(height: 12),
                      ],
                      ConstrainedBox(
                          constraints: BoxConstraints(
                              minHeight:
                                  MediaQuery.textScalerOf(context).scale(14) *
                                      2.9),
                          child: Semantics(
                              liveRegion: true,
                              child: Text(tr(message),
                                  style: theme.textTheme.bodyMedium?.copyWith(
                                      height: 1.45,
                                      color: error
                                          ? colors.error
                                          : colors.onSurfaceVariant)))),
                      const SizedBox(height: 20),
                      Wrap(
                          alignment: WrapAlignment.end,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          spacing: 10,
                          runSpacing: 8,
                          children: [
                            if (!removing && widget.onRemove != null)
                              TextButton(
                                onPressed: busy
                                    ? null
                                    : () => setState(() {
                                          code.clear();
                                          repeat.clear();
                                          visible.fillRange(0, 2, false);
                                          failure = null;
                                          removing = true;
                                        }),
                                style: TextButton.styleFrom(
                                    foregroundColor: colors.error),
                                child: Text(tr('Remove custom code')),
                              ),
                            OutlinedButton(
                                onPressed: busy ? null : cancel,
                                child: Text(tr('Cancel'))),
                            FilledButton(
                                onPressed: canSave ? submit : null,
                                style: FilledButton.styleFrom(
                                    backgroundColor: removing
                                        ? colors.error
                                        : colors.primary),
                                child: busy
                                    ? const SizedBox.square(
                                        dimension: 16,
                                        child: CircularProgressIndicator(
                                            strokeWidth: 2))
                                    : Text(tr(removing ? 'Remove' : 'Save'))),
                          ]),
                    ]),
              ),
            ),
          )),
    );
  }
}

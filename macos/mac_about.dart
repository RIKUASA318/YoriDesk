part of 'desktop_setting_page.dart';

class _MacAbout extends StatelessWidget {
  const _MacAbout();

  @override
  Widget build(BuildContext context) {
    final zh = macChinese;
    return ListView(padding: _settingsPadding, children: [
      ListTile(
        leading: Image.asset('assets/icon.png', width: 40, height: 40),
        title: const Text('YoriDesk for Mac'),
        subtitle: const SelectableText('@YORI_VERSION@ Beta · Apple Silicon'),
      ),
      const Divider(),
      ListTile(
        leading: const Icon(Icons.help_outline),
        title: Text(translate('Help and feedback')),
        trailing: const Icon(Icons.open_in_new, size: 18),
        onTap: () => launchUrlString('https://github.com/RIKUASA318/YoriDesk/issues'),
      ),
      ListTile(
        leading: const Icon(Icons.code),
        title: Text(zh ? '源代码与许可' : 'Source and license'),
        subtitle: const Text('YoriDesk · RustDesk · AGPL-3.0'),
        trailing: const Icon(Icons.open_in_new, size: 18),
        onTap: () => launchUrlString('https://github.com/RIKUASA318/YoriDesk'),
      ),
    ]);
  }
}

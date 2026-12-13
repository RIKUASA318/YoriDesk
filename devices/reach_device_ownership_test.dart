import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_hbb/models/reach_device_ownership.dart';

void main() {
  final rows = [
    {'id': 'friend', 'username': 'alice'},
    {
      'id': 'shared',
      'user_name': 'bob',
      'info': {'username': 'alice'}
    },
    {
      'id': 'own',
      'user_name': 'alice',
      'info': {'username': 'bob'}
    },
    {'id': 'here', 'user_name': 'alice'},
    {'id': '', 'user_name': 'alice'},
    {'id': 'bad', 'user_name': ''},
    null,
  ];
  test('ownership follows directory assignment across account changes', () {
    expect(ownedRemoteRows(rows, 'alice', 'here').map((p) => p['id']), ['own']);
    expect(
        ownedRemoteRows(rows, 'bob', 'here').map((p) => p['id']), ['shared']);
    expect(ownedRemoteRows(rows, '', 'here'), isEmpty);
    expect(ownedRemoteRows([], 'alice', 'here'), isEmpty);
  });
}

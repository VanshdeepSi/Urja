import 'package:flutter_test/flutter_test.dart';
import 'package:urja/api.dart';

void main() {
  test('Fixture parses the API contract shape', () {
    final f = Fixture.fromJson({
      'id': 'sample-kabaddi', 'sportId': 'kabaddi', 'stage': 'Group round', 'home': 'Raiders', 'away': 'Bulls',
      'venue': 'Indoor court', 'startsAt': '2026-11-29T18:53:34.310Z', 'status': 'live', 'homeScore': 21, 'awayScore': 18,
      'streamUrl': null, 'predictable': false,
    });
    expect(f.isLive, isTrue);
    expect(f.title, 'Raiders vs Bulls');
    expect(f.homeScore - f.awayScore, 3);
  });

  test('Sport parses', () {
    final s = Sport.fromJson({'id': 'chess', 'name': 'Chess', 'kind': 'individual', 'venue': 'Seminar hall', 'blurb': 'Quiet rooms.'});
    expect(s.name, 'Chess');
  });
}

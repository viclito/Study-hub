import 'package:flutter_test/flutter_test.dart';
import 'package:studyhub_client/core/network/api_client.dart';
import 'package:studyhub_client/features/focus/focus_controller.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';
import 'package:studyhub_client/features/hud/focus_pill_hud.dart';

void main() {
  test('FocusController pauses focus when entering Resting Lounge', () async {
    final controller = FocusController(apiClient: ApiClient(), isOnline: false);
    addTearDown(controller.dispose);

    await controller.sitAtSeat('exam-desk-1', ZoneType.examHall, goalTitle: 'DSA');
    expect(controller.state.isActiveSession, isTrue);
    expect(controller.state.isPaused, isFalse);
    expect(controller.state.currentZone, ZoneType.examHall);

    await controller.onZoneEntered(ZoneType.lounge);
    expect(controller.state.isPaused, isTrue);
    expect(controller.state.currentZone, ZoneType.lounge);
    expect(controller.state.currentSeatId, isNull);

    await controller.onZoneEntered(ZoneType.studyCenter);
    expect(controller.state.isPaused, isFalse);
    expect(controller.state.currentZone, ZoneType.studyCenter);

    await controller.endSession();
    expect(controller.state.isActiveSession, isFalse);
  });

  test('FocusClockText formats HH:MM:SS cleanly', () {
    expect(FocusClockText.formatHms(0), '00:00:00');
    expect(FocusClockText.formatHms(65), '00:01:05');
    expect(FocusClockText.formatHms(3661), '01:01:01');
  });
}

import 'package:flame/game.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/world/study_hub_game.dart';
import 'package:studyhub_client/features/world/virtual_joystick.dart';

void main() {
  testWidgets('VirtualJoystick emits clamped vectors and resets on release',
      (tester) async {
    final emitted = <Offset>[];

    await tester.pumpWidget(
      MaterialApp(
        theme: StudyHubTheme.light(),
        home: Scaffold(
          body: Center(
            child: VirtualJoystick(
              size: 104,
              onChanged: emitted.add,
            ),
          ),
        ),
      ),
    );

    final center = tester.getCenter(find.byType(VirtualJoystick));
    final gesture = await tester.startGesture(center);
    await tester.pump();
    // Drag far to the right to verify magnitude clamping <= 1.0
    await gesture.moveBy(const Offset(120, 0));
    await tester.pump();

    expect(emitted, isNotEmpty);
    expect(emitted.last.dx, closeTo(1.0, 0.01));
    expect(emitted.last.dy, closeTo(0.0, 0.01));
    expect(emitted.last.distance, lessThanOrEqualTo(1.001));

    await gesture.up();
    await tester.pump();
    expect(emitted.last, Offset.zero);
  });

  testWidgets('StudyHubGame moves avatar smoothly with joystick vector',
      (tester) async {
    final game = StudyHubGame(
      localUserId: 'u1',
      localDisplayName: 'Tester',
      onZoneChanged: (_) {},
      onNearSeatChanged: (_) {},
      onAvatarMoved: (_, _, _, _, _) {},
      onSeatActionRequested: (_) {},
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: GameWidget(game: game),
        ),
      ),
    );
    for (var i = 0; i < 60 && !game.isLoaded; i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 20)),
      );
      await tester.pump(const Duration(milliseconds: 20));
    }
    expect(game.isLoaded, isTrue);

    final startPos = game.localAvatar.position.clone();
    game.setJoystickVector(1.0, 0.0);
    game.update(0.25);

    expect(game.localAvatar.position.x, greaterThan(startPos.x));
    expect(game.localAvatar.isMoving, isTrue);

    game.setJoystickVector(0.0, 0.0);
    game.update(0.016);
    expect(game.localAvatar.isMoving, isFalse);
  });
}

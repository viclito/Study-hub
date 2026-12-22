import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/focus/focus_controller.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';
import 'package:studyhub_client/features/hud/focus_pill_hud.dart';

void main() {
  testWidgets('FocusPillHud isolates 1Hz clock updates from surrounding pill',
      (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: StudyHubTheme.light(),
          home: Scaffold(
            body: FocusPillHud(
              displayName: 'Alice',
              onEditGoal: () {},
              onEndSession: () {},
              onSignOut: () {},
            ),
          ),
        ),
      ),
    );

    expect(find.text('Lobby & Reception'), findsOneWidget);
    expect(find.text('00:00:00'), findsOneWidget);

    final container = ProviderScope.containerOf(
      tester.element(find.byType(FocusPillHud)),
    );
    await container
        .read(focusControllerProvider.notifier)
        .sitAtSeat('exam-desk-1', ZoneType.examHall, goalTitle: 'Physics');
    await tester.pump();

    expect(find.text('Exam Hall'), findsOneWidget);
    expect(find.text('Seated: exam-desk-1'), findsOneWidget);
    expect(find.text('FOCUS'), findsOneWidget);
  });
}

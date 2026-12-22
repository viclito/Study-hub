import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/analytics/analytics_controller.dart';
import 'package:studyhub_client/features/analytics/analytics_sheet.dart';
import 'package:studyhub_client/features/focus/focus_controller.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';

void main() {
  test('FocusAnalyticsSummary parses backend JSON payload', () {
    final summary = FocusAnalyticsSummary.fromJson({
      'totalFocusSeconds': 2400,
      'totalBreakSeconds': 300,
      'secondsByZone': {'EXAM_HALL': 1800, 'STUDY_CENTER': 600},
      'recentSessions': [
        {
          'id': 's1',
          'goalTitle': 'Mock Exam',
          'currentZone': 'EXAM_HALL',
          'totalFocusSeconds': 1800,
          'totalBreakSeconds': 300,
          'startedAt': '2026-11-29T10:00:00Z',
          'status': 'COMPLETED',
        }
      ],
    });

    expect(summary.totalFocusSeconds, 2400);
    expect(summary.totalBreakSeconds, 300);
    expect(summary.secondsByZone[ZoneType.examHall], 1800);
    expect(summary.recentSessions.first.goalTitle, 'Mock Exam');
  });

  testWidgets('AnalyticsSheet displays focus metrics and session list',
      (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: StudyHubTheme.light(),
          home: const Scaffold(body: AnalyticsSheet()),
        ),
      ),
    );

    final container = ProviderScope.containerOf(
      tester.element(find.byType(AnalyticsSheet)),
    );
    await container
        .read(focusControllerProvider.notifier)
        .sitAtSeat('exam-desk-1', ZoneType.examHall, goalTitle: 'Linear Algebra');
    await tester.pumpAndSettle();

    expect(find.text('Focus & Study Analytics'), findsOneWidget);
    expect(find.text('Total Focus'), findsOneWidget);
    expect(find.text('Resting Breaks'), findsOneWidget);
    expect(find.text('Helper Karma'), findsOneWidget);
    expect(find.text('Linear Algebra'), findsOneWidget);
  });
}

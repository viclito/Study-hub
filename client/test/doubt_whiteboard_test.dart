import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/network/api_client.dart';
import 'package:studyhub_client/core/network/world_socket_client.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/doubt/doubt_controller.dart';
import 'package:studyhub_client/features/doubt/doubt_models.dart';
import 'package:studyhub_client/features/doubt/doubt_sheet.dart';
import 'package:studyhub_client/features/doubt/whiteboard_canvas.dart';
import 'package:studyhub_client/features/doubt/whiteboard_controller.dart';

void main() {
  test('WhiteboardController commits, dedupes, undoes own stroke, and clears', () async {
    final wb = WhiteboardController(
      apiClient: ApiClient(),
      socketClient: WorldSocketClient(),
      currentUserId: 'user-a',
      isOnline: false,
    );

    await wb.openRoom('doubt:t1');
    wb.commitStroke([const Offset(0.1, 0.2), const Offset(0.5, 0.6)]);
    expect(wb.state.strokes.length, 1);

    // Duplicate echo should be ignored
    wb.onStrokeReceived(wb.state.strokes.first);
    expect(wb.state.strokes.length, 1);

    // Peer stroke arrives
    wb.onStrokeReceived(const WhiteboardStroke(
      strokeId: 'peer-1',
      authorId: 'user-b',
      tool: WhiteboardTool.pen,
      colorValue: 0xFFD98245,
      width: 3.0,
      points: [Offset(0.2, 0.2), Offset(0.3, 0.3)],
    ));
    expect(wb.state.strokes.length, 2);

    // Undo removes only user-a's stroke
    wb.undoLast();
    expect(wb.state.strokes.length, 1);
    expect(wb.state.strokes.first.authorId, 'user-b');

    // Clear wipes board
    wb.clearBoard();
    expect(wb.state.strokes, isEmpty);
  });

  test('DoubtController creates, messages, and resolves doubt ticket locally', () async {
    final controller = DoubtController(
      apiClient: ApiClient(),
      socketClient: WorldSocketClient(),
      currentUserId: 'user-a',
      isOnline: false,
    );

    final created = await controller.createTicket(
      boothId: 'doubt-booth-1',
      subject: 'Calculus',
      title: 'Chain rule question',
      description: 'How to differentiate sin(x^2)?',
    );
    expect(created, isNotNull);
    expect(controller.state.tickets.length, 1);
    expect(controller.state.activeTicket?.id, created!.id);

    await controller.sendMessage('Start with outer derivative cos(x^2)');
    expect(controller.state.messages.length, 1);

    await controller.resolveActiveTicket();
    expect(controller.state.tickets, isEmpty);
    expect(controller.state.activeTicket, isNull);
  });

  testWidgets('DoubtSheet creates ticket and opens Whiteboard + Chat workspace',
      (tester) async {
    tester.view.physicalSize = const Size(1200, 800);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: StudyHubTheme.light(),
          home: const Scaffold(body: DoubtSheet()),
        ),
      ),
    );

    expect(find.text('Doubt Clearing Center'), findsOneWidget);
    await tester.tap(find.text('Ask a Doubt'));
    await tester.pumpAndSettle();

    await tester.enterText(
      find.widgetWithText(TextField, 'Question Summary'),
      'Binary search edge case',
    );
    await tester.enterText(
      find.widgetWithText(TextField, 'Details / What you tried'),
      'Off-by-one when mid == high',
    );
    await tester.tap(find.text('Post & Wait at Booth'));
    await tester.pumpAndSettle();

    expect(find.byType(WhiteboardCanvas), findsOneWidget);
    expect(find.text('Binary search edge case'), findsOneWidget);
    expect(find.text('Off-by-one when mid == high'), findsOneWidget);
  });
}

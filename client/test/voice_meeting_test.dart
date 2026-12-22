import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/network/api_client.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/doubt/whiteboard_canvas.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';
import 'package:studyhub_client/features/meeting/meeting_sheet.dart';
import 'package:studyhub_client/features/voice/voice_controller.dart';

void main() {
  test('VoiceController blocks quiet zones and connects in meeting/doubt zones',
      () async {
    final voice = VoiceController(
      apiClient: ApiClient(),
      localUserId: 'u1',
      localDisplayName: 'Alice',
      isOnline: false,
    );
    addTearDown(voice.dispose);

    await voice.joinRoom(ZoneType.examHall, 'exam:1');
    expect(voice.state.status, VoiceConnectionStatus.error);
    expect(voice.state.isConnected, isFalse);

    await voice.joinRoom(ZoneType.meetingRoom, 'meeting:conference-1');
    expect(voice.state.isConnected, isTrue);
    expect(voice.state.isMicEnabled, isTrue);
    expect(voice.state.participants.length, 1);

    await voice.toggleMic();
    expect(voice.state.isMicEnabled, isFalse);

    await voice.leaveRoom();
    expect(voice.state.status, VoiceConnectionStatus.disconnected);
  });

  testWidgets('MeetingSheet joins voice and toggles mic alongside whiteboard',
      (tester) async {
    tester.view.physicalSize = const Size(1100, 760);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: StudyHubTheme.light(),
          home: const Scaffold(body: MeetingSheet()),
        ),
      ),
    );

    expect(find.text('Group Meeting Room'), findsOneWidget);
    expect(find.byType(WhiteboardCanvas), findsOneWidget);
    expect(find.text('Join Voice'), findsOneWidget);

    await tester.tap(find.text('Join Voice'));
    await tester.pumpAndSettle();

    expect(find.text('Voice Connected (1)'), findsOneWidget);
    expect(find.text('Mute'), findsOneWidget);

    await tester.tap(find.text('Mute'));
    await tester.pumpAndSettle();
    expect(find.text('Unmute'), findsOneWidget);
  });
}

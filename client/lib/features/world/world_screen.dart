import 'package:flame/game.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/analytics/analytics_sheet.dart';
import 'package:studyhub_client/features/auth/auth_controller.dart';
import 'package:studyhub_client/features/doubt/doubt_controller.dart';
import 'package:studyhub_client/features/doubt/doubt_sheet.dart';
import 'package:studyhub_client/features/focus/focus_controller.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';
import 'package:studyhub_client/features/hud/focus_pill_hud.dart';
import 'package:studyhub_client/features/meeting/meeting_sheet.dart';
import 'package:studyhub_client/features/voice/voice_controller.dart';
import 'package:studyhub_client/features/world/study_hub_game.dart';
import 'package:studyhub_client/features/world/virtual_joystick.dart';
import 'package:studyhub_client/features/world/world_models.dart';

class WorldScreen extends ConsumerStatefulWidget {
  const WorldScreen({super.key});

  @override
  ConsumerState<WorldScreen> createState() => _WorldScreenState();
}

class _WorldScreenState extends ConsumerState<WorldScreen> {
  StudyHubGame? _game;
  SeatAnchor? _nearSeat;
  bool _showJoystick = true;

  @override
  void initState() {
    super.initState();
    final session = ref.read(authControllerProvider).valueOrNull;
    final socket = ref.read(worldSocketProvider);

    final game = StudyHubGame(
      localUserId: session?.user.id ?? 'local',
      localDisplayName: session?.user.displayName ?? 'Learner',
      onZoneChanged: (zone) {
        ref.read(focusControllerProvider.notifier).onZoneEntered(zone);
        if (!zone.voiceAllowed &&
            ref.read(voiceControllerProvider).isConnected) {
          ref.read(voiceControllerProvider.notifier).leaveRoom();
        }
      },
      onNearSeatChanged: (seat) {
        if (mounted) setState(() => _nearSeat = seat);
      },
      onAvatarMoved: (x, y, zone, seatId, state) {
        socket.sendMove(x: x, y: y, zone: zone, seatId: seatId, state: state);
      },
      onSeatActionRequested: _sitAtSeat,
      onStoodUp: () => ref.read(focusControllerProvider.notifier).standUp(),
    );

    socket.onAvatarUpdate = game.upsertRemoteAvatar;
    _game = game;
  }

  Future<void> _sitAtSeat(SeatAnchor seat) async {
    await ref
        .read(focusControllerProvider.notifier)
        .sitAtSeat(seat.seatId, seat.zoneType);
    _game?.snapToSeat(seat);
    if (seat.zoneType == ZoneType.doubtCenter && mounted) {
      await _openDoubtSheet(initialBoothId: seat.seatId);
    } else if (seat.zoneType == ZoneType.meetingRoom && mounted) {
      await _openMeetingSheet();
    }
  }

  Future<void> _openDoubtSheet({String? initialBoothId}) async {
    await showDialog<void>(
      context: context,
      builder: (_) => DoubtSheet(initialBoothId: initialBoothId),
    );
  }

  Future<void> _openMeetingSheet() async {
    await showDialog<void>(
      context: context,
      builder: (_) => const MeetingSheet(),
    );
  }

  Future<void> _openAnalyticsSheet() async {
    await showDialog<void>(
      context: context,
      builder: (_) => const AnalyticsSheet(),
    );
  }

  Future<void> _editGoalDialog() async {
    final currentGoal = ref.read(focusControllerProvider).goalTitle;
    final controller = TextEditingController(text: currentGoal);
    final updated = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: StudyHubColors.cardElevated,
        title: const Text('Session Focus Goal'),
        content: TextField(
          controller: controller,
          autofocus: true,
          decoration: const InputDecoration(hintText: 'e.g. DSA Mock Test (2h)'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, controller.text),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    controller.dispose();
    if (updated != null) {
      ref.read(focusControllerProvider.notifier).updateGoal(updated);
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(authControllerProvider).valueOrNull;
    final focusState = ref.watch(focusControllerProvider);
    final doubtTickets = ref.watch(doubtControllerProvider.select((s) => s.tickets));
    final activeSpeakers =
        ref.watch(voiceControllerProvider.select((s) => s.activeSpeakerIds));
    final waitingBooths = doubtTickets
        .where((t) => t.status.apiValue == 'WAITING')
        .map((t) => t.boothId)
        .toSet();
    _game?.updateWaitingDoubtBooths(waitingBooths);
    _game?.updateActiveSpeakers(activeSpeakers);

    final game = _game;
    if (game == null) return const SizedBox.shrink();

    return Scaffold(
      backgroundColor: StudyHubColors.paper,
      body: Stack(
        children: [
          // 100% spatial canvas
          Positioned.fill(child: GameWidget(game: game)),

          // Analog movement joystick (bottom-left above room bar)
          if (_showJoystick)
            Positioned(
              left: 18,
              bottom: 78,
              child: SafeArea(
                child: VirtualJoystick(
                  onChanged: (delta) => game.setJoystickVector(delta.dx, delta.dy),
                ),
              ),
            ),

          // Top compact diegetic HUD
          Align(
            alignment: Alignment.topCenter,
            child: FocusPillHud(
              displayName: session?.user.displayName ?? 'Learner',
              onEditGoal: _editGoalDialog,
              onEndSession: () {
                ref.read(focusControllerProvider.notifier).endSession();
                game.standFromSeat();
              },
              onSignOut: () =>
                  ref.read(authControllerProvider.notifier).signOut(),
            ),
          ),

          // Bottom quick-jump room bar + contextual seat prompt
          Align(
            alignment: Alignment.bottomCenter,
            child: SafeArea(
              child: Padding(
                padding: const EdgeInsets.only(bottom: 14, left: 16, right: 16),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (focusState.statusMessage != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 7,
                          ),
                          decoration: BoxDecoration(
                            color: StudyHubColors.cardElevated,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(
                              color: StudyHubColors.terracotta,
                              width: 1.5,
                            ),
                          ),
                          child: Text(
                            focusState.statusMessage!,
                            style: const TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ),
                    if (_nearSeat != null &&
                        focusState.currentSeatId != _nearSeat!.seatId)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: ElevatedButton.icon(
                          onPressed: () => _sitAtSeat(_nearSeat!),
                          icon: const Icon(Icons.chair_alt_rounded, size: 18),
                          label: Text(
                            'Sit at ${_nearSeat!.seatId} (E)',
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                        ),
                      )
                    else if (focusState.currentSeatId != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: OutlinedButton.icon(
                          style: OutlinedButton.styleFrom(
                            backgroundColor: StudyHubColors.cardElevated,
                            foregroundColor: StudyHubColors.ink,
                            side: const BorderSide(
                              color: StudyHubColors.border,
                              width: 1.5,
                            ),
                          ),
                          onPressed: () {
                            ref.read(focusControllerProvider.notifier).standUp();
                            game.standFromSeat();
                          },
                          icon: const Icon(Icons.directions_walk_rounded, size: 18),
                          label: const Text('Stand up'),
                        ),
                      ),
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: StudyHubColors.cardElevated
                              .withValues(alpha: 0.94),
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: StudyHubColors.border,
                            width: 1.5,
                          ),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            for (final z in [
                              ZoneType.examHall,
                              ZoneType.studyCenter,
                              ZoneType.doubtCenter,
                              ZoneType.coStudy,
                              ZoneType.meetingRoom,
                              ZoneType.lounge,
                            ])
                              Padding(
                                padding: const EdgeInsets.symmetric(horizontal: 3),
                                child: TextButton(
                                  style: TextButton.styleFrom(
                                    foregroundColor:
                                        focusState.currentZone == z
                                            ? z.badgeColor
                                            : StudyHubColors.ink,
                                    backgroundColor:
                                        focusState.currentZone == z
                                            ? z.badgeColor.withValues(alpha: 0.14)
                                            : Colors.transparent,
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 10,
                                      vertical: 8,
                                    ),
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                  ),
                                  onPressed: () => game.walkToZone(z),
                                  child: Text(
                                    z.label,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ),
                              ),
                            const SizedBox(width: 6),
                            Container(
                              width: 1,
                              height: 20,
                              color: StudyHubColors.border,
                            ),
                            const SizedBox(width: 6),
                            TextButton.icon(
                              style: TextButton.styleFrom(
                                foregroundColor: StudyHubColors.terracotta,
                                backgroundColor: StudyHubColors.terracotta
                                    .withValues(alpha: 0.12),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 8,
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(10),
                                ),
                              ),
                              onPressed: () => _openDoubtSheet(),
                              icon: const Icon(
                                Icons.help_outline_rounded,
                                size: 16,
                              ),
                              label: Text(
                                waitingBooths.isEmpty
                                    ? 'Doubts'
                                    : 'Doubts (${waitingBooths.length})',
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                            const SizedBox(width: 4),
                            TextButton.icon(
                              style: TextButton.styleFrom(
                                foregroundColor: StudyHubColors.studySlate,
                                backgroundColor: StudyHubColors.studySlate
                                    .withValues(alpha: 0.12),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 8,
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(10),
                                ),
                              ),
                              onPressed: _openMeetingSheet,
                              icon: const Icon(Icons.groups_rounded, size: 16),
                              label: const Text(
                                'Meeting',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                            const SizedBox(width: 4),
                            TextButton.icon(
                              style: TextButton.styleFrom(
                                foregroundColor: StudyHubColors.sage,
                                backgroundColor:
                                    StudyHubColors.sage.withValues(alpha: 0.12),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 8,
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(10),
                                ),
                              ),
                              onPressed: _openAnalyticsSheet,
                              icon: const Icon(Icons.insights_rounded, size: 16),
                              label: const Text(
                                'Stats',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                            const SizedBox(width: 4),
                            Tooltip(
                              message: _showJoystick
                                  ? 'Hide movement joystick'
                                  : 'Show movement joystick',
                              child: IconButton(
                                visualDensity: VisualDensity.compact,
                                onPressed: () {
                                  if (_showJoystick) {
                                    game.setJoystickVector(0, 0);
                                  }
                                  setState(() => _showJoystick = !_showJoystick);
                                },
                                icon: Icon(
                                  Icons.gamepad_outlined,
                                  size: 18,
                                  color: _showJoystick
                                      ? StudyHubColors.studySlate
                                      : StudyHubColors.inkMuted,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

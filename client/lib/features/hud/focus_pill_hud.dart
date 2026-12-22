import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/focus/focus_controller.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';

/// Compact diegetic floating HUD leaving 85%+ of the screen to the 2D room.
class FocusPillHud extends ConsumerWidget {
  const FocusPillHud({
    super.key,
    required this.displayName,
    required this.onEditGoal,
    required this.onEndSession,
    required this.onSignOut,
  });

  final String displayName;
  final VoidCallback onEditGoal;
  final VoidCallback onEndSession;
  final VoidCallback onSignOut;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final zone = ref.watch(focusControllerProvider.select((s) => s.currentZone));
    final isActive =
        ref.watch(focusControllerProvider.select((s) => s.isActiveSession));
    final isPaused = ref.watch(focusControllerProvider.select((s) => s.isPaused));
    final goal = ref.watch(focusControllerProvider.select((s) => s.goalTitle));
    final seatId =
        ref.watch(focusControllerProvider.select((s) => s.currentSeatId));

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Left Pill: Current Zone & Seat
            _HudPill(
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 10,
                    height: 10,
                    decoration: BoxDecoration(
                      color: zone.badgeColor,
                      shape: BoxShape.circle,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        zone.label,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: StudyHubColors.ink,
                        ),
                      ),
                      Text(
                        seatId != null
                            ? 'Seated: $seatId'
                            : (zone.voiceAllowed
                                ? 'Voice eligible'
                                : 'Quiet focus zone'),
                        style: const TextStyle(
                          fontSize: 11,
                          color: StudyHubColors.inkMuted,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),

            // Right Pill: Isolated 1Hz Timer + Goal + Sign Out
            _HudPill(
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  InkWell(
                    onTap: onEditGoal,
                    borderRadius: BorderRadius.circular(8),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 6,
                        vertical: 2,
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            goal,
                            style: const TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w600,
                              color: StudyHubColors.inkMuted,
                            ),
                          ),
                          const SizedBox(width: 4),
                          const Icon(
                            Icons.edit_outlined,
                            size: 13,
                            color: StudyHubColors.inkMuted,
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Container(width: 1, height: 22, color: StudyHubColors.border),
                  const SizedBox(width: 10),
                  const FocusClockText(),
                  if (isActive) ...[
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 7,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: (isPaused
                                ? StudyHubColors.mustard
                                : StudyHubColors.sage)
                            .withValues(alpha: 0.2),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        isPaused ? 'BREAK' : 'FOCUS',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          color: isPaused
                              ? StudyHubColors.terracotta
                              : StudyHubColors.sage,
                        ),
                      ),
                    ),
                    const SizedBox(width: 6),
                    IconButton(
                      tooltip: 'End session',
                      visualDensity: VisualDensity.compact,
                      onPressed: onEndSession,
                      icon: const Icon(
                        Icons.stop_circle_outlined,
                        size: 19,
                        color: StudyHubColors.danger,
                      ),
                    ),
                  ],
                  const SizedBox(width: 4),
                  Tooltip(
                    message: '$displayName — Sign out',
                    child: IconButton(
                      visualDensity: VisualDensity.compact,
                      onPressed: onSignOut,
                      icon: const Icon(
                        Icons.logout_rounded,
                        size: 18,
                        color: StudyHubColors.inkMuted,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Leaf Consumer widget: 1Hz clock ticks only rebuild this Text widget,
/// never the Flame canvas or surrounding HUD pills.
class FocusClockText extends ConsumerWidget {
  const FocusClockText({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final zone = ref.watch(focusControllerProvider.select((s) => s.currentZone));
    final seconds = zone == ZoneType.lounge
        ? ref.watch(breakClockSecondsProvider)
        : ref.watch(focusClockSecondsProvider);

    return Text(
      formatHms(seconds),
      style: StudyHubTheme.timerTextStyle(
        fontSize: 15,
        color: zone == ZoneType.lounge
            ? StudyHubColors.terracotta
            : StudyHubColors.ink,
      ),
    );
  }

  static String formatHms(int totalSeconds) {
    final h = totalSeconds ~/ 3600;
    final m = (totalSeconds % 3600) ~/ 60;
    final s = totalSeconds % 60;
    String two(int n) => n.toString().padLeft(2, '0');
    return '${two(h)}:${two(m)}:${two(s)}';
  }
}

class _HudPill extends StatelessWidget {
  const _HudPill({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      decoration: BoxDecoration(
        color: StudyHubColors.cardElevated.withValues(alpha: 0.94),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: StudyHubColors.border, width: 1.5),
      ),
      child: child,
    );
  }
}

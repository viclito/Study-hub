import 'dart:math';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/analytics/analytics_controller.dart';
import 'package:studyhub_client/features/auth/auth_controller.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';
import 'package:studyhub_client/features/hud/focus_pill_hud.dart';

class AnalyticsSheet extends ConsumerWidget {
  const AnalyticsSheet({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final summaryAsync = ref.watch(focusAnalyticsProvider);
    final user = ref.watch(authControllerProvider).valueOrNull?.user;

    return Dialog(
      backgroundColor: StudyHubColors.paper,
      insetPadding: const EdgeInsets.all(20),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: StudyHubColors.border, width: 1.5),
      ),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 720, maxHeight: 620),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  const Icon(
                    Icons.insights_rounded,
                    color: StudyHubColors.studySlate,
                  ),
                  const SizedBox(width: 10),
                  Text(
                    'Focus & Study Analytics',
                    style: Theme.of(context)
                        .textTheme
                        .titleLarge
                        ?.copyWith(fontWeight: FontWeight.w700),
                  ),
                  const Spacer(),
                  IconButton(
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.close_rounded),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Expanded(
                child: summaryAsync.when(
                  loading: () => const Center(child: CircularProgressIndicator()),
                  error: (err, _) => Center(
                    child: Text(
                      'Could not load focus analytics: $err',
                      style: const TextStyle(color: StudyHubColors.danger),
                    ),
                  ),
                  data: (summary) => _buildContent(
                    context,
                    summary,
                    user?.helperPoints ?? 0,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildContent(
    BuildContext context,
    FocusAnalyticsSummary summary,
    int helperPoints,
  ) {
    final maxZoneSecs = summary.secondsByZone.values.isEmpty
        ? 1
        : max(1, summary.secondsByZone.values.reduce(max));

    return ListView(
      children: [
        // Top Summary Row (3 warm paper stat tiles)
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: [
            _MetricCard(
              label: 'Total Focus',
              value: FocusClockText.formatHms(summary.totalFocusSeconds),
              accent: StudyHubColors.studySlate,
            ),
            _MetricCard(
              label: 'Resting Breaks',
              value: FocusClockText.formatHms(summary.totalBreakSeconds),
              accent: StudyHubColors.terracotta,
            ),
            _MetricCard(
              label: 'Helper Karma',
              value: '$helperPoints pts',
              accent: StudyHubColors.sage,
            ),
          ],
        ),
        const SizedBox(height: 18),

        // Breakdown by Room
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Time by Study Space',
                  style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 12),
                if (summary.secondsByZone.isEmpty)
                  const Text(
                    'Sit at any Exam Hall or Study Center desk to start tracking.',
                    style: TextStyle(fontSize: 13, color: StudyHubColors.inkMuted),
                  )
                else
                  for (final zone in [
                    ZoneType.examHall,
                    ZoneType.studyCenter,
                    ZoneType.doubtCenter,
                    ZoneType.coStudy,
                    ZoneType.meetingRoom,
                    ZoneType.lounge,
                  ])
                    if ((summary.secondsByZone[zone] ?? 0) > 0)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: _ZoneBarRow(
                          zone: zone,
                          seconds: summary.secondsByZone[zone]!,
                          maxSeconds: maxZoneSecs,
                        ),
                      ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 14),

        // Recent Sessions
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Recent Study Sessions',
                  style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 10),
                if (summary.recentSessions.isEmpty)
                  const Text(
                    'No completed sessions recorded yet.',
                    style: TextStyle(fontSize: 13, color: StudyHubColors.inkMuted),
                  )
                else
                  for (final s in summary.recentSessions.take(8))
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      child: Row(
                        children: [
                          Container(
                            width: 9,
                            height: 9,
                            decoration: BoxDecoration(
                              color: s.zone.badgeColor,
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  s.goalTitle,
                                  style: const TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                Text(
                                  '${s.zone.label} · ${s.status}',
                                  style: const TextStyle(
                                    fontSize: 11.5,
                                    color: StudyHubColors.inkMuted,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Text(
                            FocusClockText.formatHms(s.focusSeconds),
                            style: StudyHubTheme.timerTextStyle(fontSize: 13),
                          ),
                        ],
                      ),
                    ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _MetricCard extends StatelessWidget {
  const _MetricCard({
    required this.label,
    required this.value,
    required this.accent,
  });

  final String label;
  final String value;
  final Color accent;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 210,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: StudyHubColors.cardElevated,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: StudyHubColors.border, width: 1.5),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(color: accent, shape: BoxShape.circle),
              ),
              const SizedBox(width: 6),
              Flexible(
                child: Text(
                  label,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: StudyHubColors.inkMuted,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(value, style: StudyHubTheme.timerTextStyle(fontSize: 20)),
        ],
      ),
    );
  }
}

class _ZoneBarRow extends StatelessWidget {
  const _ZoneBarRow({
    required this.zone,
    required this.seconds,
    required this.maxSeconds,
  });

  final ZoneType zone;
  final int seconds;
  final int maxSeconds;

  @override
  Widget build(BuildContext context) {
    final ratio = (seconds / maxSeconds).clamp(0.04, 1.0);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              zone.label,
              style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
            ),
            Text(
              FocusClockText.formatHms(seconds),
              style: StudyHubTheme.timerTextStyle(fontSize: 12),
            ),
          ],
        ),
        const SizedBox(height: 4),
        ClipRRect(
          borderRadius: BorderRadius.circular(6),
          child: LinearProgressIndicator(
            value: ratio,
            minHeight: 8,
            backgroundColor: StudyHubColors.card,
            valueColor: AlwaysStoppedAnimation<Color>(zone.badgeColor),
          ),
        ),
      ],
    );
  }
}

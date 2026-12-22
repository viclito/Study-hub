import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:studyhub_client/features/auth/auth_controller.dart';
import 'package:studyhub_client/features/focus/focus_controller.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';

class FocusSessionRecord {
  const FocusSessionRecord({
    required this.id,
    required this.goalTitle,
    required this.zone,
    required this.focusSeconds,
    required this.breakSeconds,
    required this.startedAt,
    required this.status,
  });

  final String id;
  final String goalTitle;
  final ZoneType zone;
  final int focusSeconds;
  final int breakSeconds;
  final DateTime startedAt;
  final String status;

  factory FocusSessionRecord.fromJson(Map<String, dynamic> json) {
    return FocusSessionRecord(
      id: json['id'] as String,
      goalTitle: (json['goalTitle'] as String?) ?? 'Focus Session',
      zone: ZoneType.fromApi(json['currentZone'] as String?),
      focusSeconds: (json['totalFocusSeconds'] as num?)?.toInt() ?? 0,
      breakSeconds: (json['totalBreakSeconds'] as num?)?.toInt() ?? 0,
      startedAt: DateTime.tryParse((json['startedAt'] as String?) ?? '') ??
          DateTime.now(),
      status: (json['status'] as String?) ?? 'COMPLETED',
    );
  }
}

class FocusAnalyticsSummary {
  const FocusAnalyticsSummary({
    required this.totalFocusSeconds,
    required this.totalBreakSeconds,
    required this.secondsByZone,
    required this.recentSessions,
  });

  final int totalFocusSeconds;
  final int totalBreakSeconds;
  final Map<ZoneType, int> secondsByZone;
  final List<FocusSessionRecord> recentSessions;

  factory FocusAnalyticsSummary.fromJson(Map<String, dynamic> json) {
    final rawByZone = (json['secondsByZone'] as Map<String, dynamic>?) ?? const {};
    final parsedZones = <ZoneType, int>{};
    for (final entry in rawByZone.entries) {
      parsedZones[ZoneType.fromApi(entry.key)] = (entry.value as num).toInt();
    }
    final rawSessions = (json['recentSessions'] as List<dynamic>?) ?? const [];
    return FocusAnalyticsSummary(
      totalFocusSeconds: (json['totalFocusSeconds'] as num?)?.toInt() ?? 0,
      totalBreakSeconds: (json['totalBreakSeconds'] as num?)?.toInt() ?? 0,
      secondsByZone: parsedZones,
      recentSessions: rawSessions
          .map((e) => FocusSessionRecord.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}

final focusAnalyticsProvider =
    FutureProvider.autoDispose<FocusAnalyticsSummary>((ref) async {
  final auth = ref.watch(authControllerProvider).valueOrNull;
  final focusState = ref.watch(focusControllerProvider);

  if (auth == null || auth.isOfflinePreview) {
    final map = <ZoneType, int>{};
    if (focusState.focusSeconds > 0) {
      final zone = focusState.currentZone.isFocusZone
          ? focusState.currentZone
          : ZoneType.examHall;
      map[zone] = focusState.focusSeconds;
    }
    if (focusState.breakSeconds > 0) {
      map[ZoneType.lounge] = focusState.breakSeconds;
    }
    return FocusAnalyticsSummary(
      totalFocusSeconds: focusState.focusSeconds,
      totalBreakSeconds: focusState.breakSeconds,
      secondsByZone: map,
      recentSessions: [
        if (focusState.isActiveSession || focusState.focusSeconds > 0)
          FocusSessionRecord(
            id: 'local-active',
            goalTitle: focusState.goalTitle,
            zone: focusState.currentZone,
            focusSeconds: focusState.focusSeconds,
            breakSeconds: focusState.breakSeconds,
            startedAt: DateTime.now(),
            status: focusState.isActiveSession ? 'ACTIVE' : 'COMPLETED',
          ),
      ],
    );
  }

  final api = ref.read(apiClientProvider);
  final res = await api.dio.get<Map<String, dynamic>>('/api/focus/analytics');
  return FocusAnalyticsSummary.fromJson(res.data!);
});

import 'dart:async';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:studyhub_client/core/network/api_client.dart';
import 'package:studyhub_client/features/auth/auth_controller.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';

class FocusState {
  const FocusState({
    this.isActiveSession = false,
    this.isPaused = false,
    this.currentZone = ZoneType.lobby,
    this.currentSeatId,
    this.goalTitle = 'Deep Study',
    this.focusSeconds = 0,
    this.breakSeconds = 0,
    this.statusMessage,
  });

  final bool isActiveSession;
  final bool isPaused;
  final ZoneType currentZone;
  final String? currentSeatId;
  final String goalTitle;
  final int focusSeconds;
  final int breakSeconds;
  final String? statusMessage;

  FocusState copyWith({
    bool? isActiveSession,
    bool? isPaused,
    ZoneType? currentZone,
    String? currentSeatId,
    bool clearSeat = false,
    String? goalTitle,
    int? focusSeconds,
    int? breakSeconds,
    String? statusMessage,
    bool clearStatus = false,
  }) {
    return FocusState(
      isActiveSession: isActiveSession ?? this.isActiveSession,
      isPaused: isPaused ?? this.isPaused,
      currentZone: currentZone ?? this.currentZone,
      currentSeatId: clearSeat ? null : (currentSeatId ?? this.currentSeatId),
      goalTitle: goalTitle ?? this.goalTitle,
      focusSeconds: focusSeconds ?? this.focusSeconds,
      breakSeconds: breakSeconds ?? this.breakSeconds,
      statusMessage:
          clearStatus ? null : (statusMessage ?? this.statusMessage),
    );
  }
}

final focusControllerProvider =
    StateNotifierProvider<FocusController, FocusState>((ref) {
  final api = ref.read(apiClientProvider);
  final auth = ref.watch(authControllerProvider).valueOrNull;
  return FocusController(
    apiClient: api,
    isOnline: auth != null && !auth.isOfflinePreview,
  );
});

/// Isolated 1 Hz clock provider so ticking every second only rebuilds the tiny timer text.
final focusClockSecondsProvider = Provider<int>((ref) {
  return ref.watch(focusControllerProvider.select((s) => s.focusSeconds));
});

final breakClockSecondsProvider = Provider<int>((ref) {
  return ref.watch(focusControllerProvider.select((s) => s.breakSeconds));
});

class FocusController extends StateNotifier<FocusState> {
  FocusController({
    required ApiClient apiClient,
    required this.isOnline,
  })  : _api = apiClient,
        super(const FocusState());

  final ApiClient _api;
  final bool isOnline;
  Timer? _tickTimer;
  Timer? _heartbeatTimer;

  Future<void> onZoneEntered(ZoneType zone) async {
    if (zone == state.currentZone) return;

    if (!state.isActiveSession) {
      state = state.copyWith(currentZone: zone, clearStatus: true);
      return;
    }

    // Automatically pause when entering the Resting Lounge; resume in focus zones.
    final paused = !zone.isFocusZone;
    state = state.copyWith(
      currentZone: zone,
      isPaused: paused,
      clearSeat: true,
      statusMessage: zone == ZoneType.lounge
          ? 'Resting Lounge — focus timer paused'
          : null,
      clearStatus: zone != ZoneType.lounge,
    );

    if (isOnline) {
      try {
        await _api.dio.post<void>(
          '/api/focus/zone',
          data: {'zone': zone.apiValue, 'seatId': null},
        );
      } catch (_) {}
    }
  }

  Future<void> sitAtSeat(String seatId, ZoneType zone, {String? goalTitle}) async {
    final goal = (goalTitle ?? state.goalTitle).trim();
    final isNewSession = !state.isActiveSession;

    if (isOnline) {
      try {
        await _api.dio.post<void>(
          isNewSession ? '/api/focus/start' : '/api/focus/zone',
          data: {
            if (isNewSession) 'goalTitle': goal,
            'zone': zone.apiValue,
            'seatId': seatId,
          },
        );
      } catch (e) {
        state = state.copyWith(statusMessage: 'Seat unavailable ($seatId)');
        return;
      }
    }

    state = state.copyWith(
      isActiveSession: true,
      isPaused: !zone.isFocusZone,
      currentZone: zone,
      currentSeatId: seatId,
      goalTitle: goal,
      clearStatus: true,
    );
    _ensureTimers();
  }

  Future<void> standUp() async {
    if (state.currentSeatId == null) return;
    final zone = state.currentZone;
    state = state.copyWith(clearSeat: true);
    if (isOnline && state.isActiveSession) {
      try {
        await _api.dio.post<void>(
          '/api/focus/zone',
          data: {'zone': zone.apiValue, 'seatId': null},
        );
      } catch (_) {}
    }
  }

  Future<void> endSession() async {
    _stopTimers();
    if (isOnline && state.isActiveSession) {
      try {
        await _api.dio.post<void>('/api/focus/end');
      } catch (_) {}
    }
    state = FocusState(
      currentZone: state.currentZone,
      goalTitle: state.goalTitle,
    );
  }

  void updateGoal(String goalTitle) {
    if (goalTitle.trim().isEmpty) return;
    state = state.copyWith(goalTitle: goalTitle.trim());
  }

  void _ensureTimers() {
    _tickTimer ??= Timer.periodic(const Duration(seconds: 1), (_) {
      if (!state.isActiveSession) return;
      if (state.currentZone.isFocusZone && !state.isPaused) {
        state = state.copyWith(focusSeconds: state.focusSeconds + 1);
      } else if (state.currentZone.isBreakZone) {
        state = state.copyWith(breakSeconds: state.breakSeconds + 1);
      }
    });

    if (isOnline) {
      _heartbeatTimer ??= Timer.periodic(const Duration(seconds: 30), (_) async {
        try {
          await _api.dio.post<void>('/api/focus/heartbeat');
        } catch (_) {}
      });
    }
  }

  void _stopTimers() {
    _tickTimer?.cancel();
    _tickTimer = null;
    _heartbeatTimer?.cancel();
    _heartbeatTimer = null;
  }

  @override
  void dispose() {
    _stopTimers();
    super.dispose();
  }
}

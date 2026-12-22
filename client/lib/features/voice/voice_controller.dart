import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:livekit_client/livekit_client.dart';
import 'package:studyhub_client/core/network/api_client.dart';
import 'package:studyhub_client/features/auth/auth_controller.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';

enum VoiceConnectionStatus { disconnected, connecting, connected, error }

class VoiceParticipantInfo {
  const VoiceParticipantInfo({
    required this.identity,
    required this.displayName,
    this.isSpeaking = false,
    this.isMicMuted = false,
  });

  final String identity;
  final String displayName;
  final bool isSpeaking;
  final bool isMicMuted;
}

class VoiceState {
  const VoiceState({
    this.status = VoiceConnectionStatus.disconnected,
    this.roomName,
    this.isMicEnabled = false,
    this.activeSpeakerIds = const {},
    this.participants = const [],
    this.errorMessage,
  });

  final VoiceConnectionStatus status;
  final String? roomName;
  final bool isMicEnabled;
  final Set<String> activeSpeakerIds;
  final List<VoiceParticipantInfo> participants;
  final String? errorMessage;

  bool get isConnected => status == VoiceConnectionStatus.connected;

  VoiceState copyWith({
    VoiceConnectionStatus? status,
    String? roomName,
    bool clearRoom = false,
    bool? isMicEnabled,
    Set<String>? activeSpeakerIds,
    List<VoiceParticipantInfo>? participants,
    String? errorMessage,
    bool clearError = false,
  }) {
    return VoiceState(
      status: status ?? this.status,
      roomName: clearRoom ? null : (roomName ?? this.roomName),
      isMicEnabled: isMicEnabled ?? this.isMicEnabled,
      activeSpeakerIds: activeSpeakerIds ?? this.activeSpeakerIds,
      participants: participants ?? this.participants,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

final voiceControllerProvider =
    StateNotifierProvider<VoiceController, VoiceState>((ref) {
  final auth = ref.watch(authControllerProvider).valueOrNull;
  return VoiceController(
    apiClient: ref.read(apiClientProvider),
    localUserId: auth?.user.id ?? 'local-preview',
    localDisplayName: auth?.user.displayName ?? 'Learner',
    isOnline: auth != null && !auth.isOfflinePreview,
  );
});

class VoiceController extends StateNotifier<VoiceState> {
  VoiceController({
    required ApiClient apiClient,
    required this.localUserId,
    required this.localDisplayName,
    required this.isOnline,
  })  : _api = apiClient,
        super(const VoiceState());

  final ApiClient _api;
  final String localUserId;
  final String localDisplayName;
  final bool isOnline;

  Room? _room;
  EventsListener<RoomEvent>? _listener;

  Future<void> joinRoom(ZoneType zone, String roomName) async {
    if (!zone.voiceAllowed) {
      state = state.copyWith(
        status: VoiceConnectionStatus.error,
        errorMessage: 'Voice audio is disabled in ${zone.label}.',
      );
      return;
    }

    if (state.isConnected && state.roomName == roomName) return;
    await leaveRoom();

    state = state.copyWith(
      status: VoiceConnectionStatus.connecting,
      roomName: roomName,
      clearError: true,
    );

    if (!isOnline) {
      // Local preview mode when Docker/LiveKit is not running yet.
      state = state.copyWith(
        status: VoiceConnectionStatus.connected,
        isMicEnabled: true,
        participants: [
          VoiceParticipantInfo(
            identity: localUserId,
            displayName: localDisplayName,
            isMicMuted: false,
          ),
        ],
      );
      return;
    }

    try {
      final res = await _api.dio.post<Map<String, dynamic>>(
        '/api/voice/token',
        data: {'zone': zone.apiValue, 'roomName': roomName},
      );
      final url = res.data!['url'] as String;
      final token = res.data!['token'] as String;

      final room = Room();
      final listener = room.createListener();
      _room = room;
      _listener = listener;

      listener
        ..on<ActiveSpeakersChangedEvent>((event) {
          final ids = event.speakers
              .map((p) => p.identity)
              .where((id) => id.isNotEmpty)
              .toSet();
          state = state.copyWith(activeSpeakerIds: ids);
          _syncParticipants();
        })
        ..on<ParticipantConnectedEvent>((_) => _syncParticipants())
        ..on<ParticipantDisconnectedEvent>((_) => _syncParticipants())
        ..on<RoomDisconnectedEvent>((_) {
          state = const VoiceState();
        });

      await room.connect(
        url,
        token,
        connectOptions: const ConnectOptions(autoSubscribe: true),
      );
      await room.localParticipant?.setMicrophoneEnabled(true);

      state = state.copyWith(
        status: VoiceConnectionStatus.connected,
        isMicEnabled: true,
      );
      _syncParticipants();
    } catch (e) {
      await _disposeRoom();
      state = state.copyWith(
        status: VoiceConnectionStatus.error,
        errorMessage: 'Could not connect to LiveKit voice room.',
      );
    }
  }

  Future<void> toggleMic() async {
    if (!state.isConnected) return;
    final next = !state.isMicEnabled;
    if (_room != null) {
      await _room!.localParticipant?.setMicrophoneEnabled(next);
    }
    state = state.copyWith(isMicEnabled: next);
    _syncParticipants();
  }

  Future<void> leaveRoom() async {
    await _disposeRoom();
    state = const VoiceState();
  }

  void _syncParticipants() {
    final room = _room;
    if (room == null) {
      if (state.isConnected) {
        state = state.copyWith(
          participants: [
            VoiceParticipantInfo(
              identity: localUserId,
              displayName: localDisplayName,
              isSpeaking: state.activeSpeakerIds.contains(localUserId),
              isMicMuted: !state.isMicEnabled,
            ),
          ],
        );
      }
      return;
    }

    final list = <VoiceParticipantInfo>[
      VoiceParticipantInfo(
        identity: room.localParticipant?.identity ?? localUserId,
        displayName: room.localParticipant?.name ?? localDisplayName,
        isSpeaking: state.activeSpeakerIds.contains(room.localParticipant?.identity),
        isMicMuted: !state.isMicEnabled,
      ),
      for (final p in room.remoteParticipants.values)
        VoiceParticipantInfo(
          identity: p.identity,
          displayName: p.name.isEmpty ? p.identity : p.name,
          isSpeaking: state.activeSpeakerIds.contains(p.identity),
          isMicMuted: p.isMuted,
        ),
    ];
    state = state.copyWith(participants: list);
  }

  Future<void> _disposeRoom() async {
    await _listener?.dispose();
    _listener = null;
    await _room?.disconnect();
    await _room?.dispose();
    _room = null;
  }

  @override
  void dispose() {
    _disposeRoom();
    super.dispose();
  }
}

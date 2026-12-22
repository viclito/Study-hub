import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';
import 'package:studyhub_client/features/voice/voice_controller.dart';

class VoiceControlBar extends ConsumerWidget {
  const VoiceControlBar({
    super.key,
    required this.zone,
    required this.roomName,
  });

  final ZoneType zone;
  final String roomName;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final voice = ref.watch(voiceControllerProvider);
    final notifier = ref.read(voiceControllerProvider.notifier);
    final inThisRoom = voice.isConnected && voice.roomName == roomName;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: StudyHubColors.card,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: StudyHubColors.border, width: 1.5),
      ),
      child: Wrap(
        spacing: 10,
        runSpacing: 8,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Icon(
            inThisRoom ? Icons.graphic_eq_rounded : Icons.headset_mic_outlined,
            size: 18,
            color: inThisRoom ? StudyHubColors.sage : StudyHubColors.inkMuted,
          ),
          Text(
            inThisRoom
                ? 'Voice Connected (${voice.participants.length})'
                : (voice.status == VoiceConnectionStatus.connecting
                    ? 'Connecting audio...'
                    : 'Voice Audio Ready'),
            style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
          ),
          if (inThisRoom) ...[
            for (final p in voice.participants)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: StudyHubColors.cardElevated,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(
                    color: p.isSpeaking
                        ? StudyHubColors.sage
                        : StudyHubColors.border,
                    width: p.isSpeaking ? 1.8 : 1.0,
                  ),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      p.isMicMuted ? Icons.mic_off_rounded : Icons.mic_rounded,
                      size: 13,
                      color: p.isMicMuted
                          ? StudyHubColors.inkMuted
                          : StudyHubColors.sage,
                    ),
                    const SizedBox(width: 4),
                    Text(
                      p.displayName,
                      style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
              ),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                visualDensity: VisualDensity.compact,
                foregroundColor: voice.isMicEnabled
                    ? StudyHubColors.sage
                    : StudyHubColors.terracotta,
                side: BorderSide(
                  color: voice.isMicEnabled
                      ? StudyHubColors.sage
                      : StudyHubColors.terracotta,
                ),
              ),
              onPressed: notifier.toggleMic,
              icon: Icon(
                voice.isMicEnabled ? Icons.mic_rounded : Icons.mic_off_rounded,
                size: 16,
              ),
              label: Text(voice.isMicEnabled ? 'Mute' : 'Unmute'),
            ),
            TextButton(
              style: TextButton.styleFrom(
                visualDensity: VisualDensity.compact,
                foregroundColor: StudyHubColors.danger,
              ),
              onPressed: notifier.leaveRoom,
              child: const Text('Leave Audio'),
            ),
          ] else
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                visualDensity: VisualDensity.compact,
                backgroundColor: StudyHubColors.sage,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              ),
              onPressed: voice.status == VoiceConnectionStatus.connecting
                  ? null
                  : () => notifier.joinRoom(zone, roomName),
              icon: const Icon(Icons.call_rounded, size: 16),
              label: const Text('Join Voice'),
            ),
          if (voice.errorMessage != null)
            Text(
              voice.errorMessage!,
              style: const TextStyle(fontSize: 11.5, color: StudyHubColors.danger),
            ),
        ],
      ),
    );
  }
}

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/doubt/whiteboard_canvas.dart';
import 'package:studyhub_client/features/doubt/whiteboard_controller.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';
import 'package:studyhub_client/features/voice/voice_control_bar.dart';

class MeetingSheet extends ConsumerStatefulWidget {
  const MeetingSheet({super.key, this.roomKey = 'meeting:conference-1'});

  final String roomKey;

  @override
  ConsumerState<MeetingSheet> createState() => _MeetingSheetState();
}

class _MeetingSheetState extends ConsumerState<MeetingSheet> {
  @override
  void initState() {
    super.initState();
    Future.microtask(() {
      ref.read(whiteboardControllerProvider.notifier).openRoom(widget.roomKey);
    });
  }

  @override
  Widget build(BuildContext context) {
    return Dialog(
      backgroundColor: StudyHubColors.paper,
      insetPadding: const EdgeInsets.all(20),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: StudyHubColors.border, width: 1.5),
      ),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 960, maxHeight: 680),
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  const Icon(Icons.groups_rounded, color: StudyHubColors.studySlate),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Group Meeting Room',
                          style: Theme.of(context)
                              .textTheme
                              .titleLarge
                              ?.copyWith(fontWeight: FontWeight.w700),
                        ),
                        const Text(
                          'Live voice huddle + shared conference whiteboard',
                          style: TextStyle(
                            fontSize: 12,
                            color: StudyHubColors.inkMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.close_rounded),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              VoiceControlBar(
                zone: ZoneType.meetingRoom,
                roomName: widget.roomKey,
              ),
              const SizedBox(height: 12),
              const Expanded(child: WhiteboardCanvas()),
            ],
          ),
        ),
      ),
    );
  }
}

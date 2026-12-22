import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';

enum ZoneType {
  lobby('LOBBY', 'Lobby & Reception', false, false, false, StudyHubColors.inkMuted),
  examHall('EXAM_HALL', 'Exam Hall', true, false, false, StudyHubColors.danger),
  studyCenter('STUDY_CENTER', 'Quiet Study Center', true, false, false, StudyHubColors.studySlate),
  doubtCenter('DOUBT_CENTER', 'Doubt Clearing Center', true, false, true, StudyHubColors.terracotta),
  coStudy('CO_STUDY', 'Co-Study Booths', true, false, true, StudyHubColors.sage),
  meetingRoom('MEETING_ROOM', 'Group Meeting Room', true, false, true, StudyHubColors.studySlate),
  lounge('LOUNGE', 'Resting Lounge', false, true, true, StudyHubColors.mustard);

  const ZoneType(
    this.apiValue,
    this.label,
    this.isFocusZone,
    this.isBreakZone,
    this.voiceAllowed,
    this.badgeColor,
  );

  final String apiValue;
  final String label;
  final bool isFocusZone;
  final bool isBreakZone;
  final bool voiceAllowed;
  final Color badgeColor;

  static ZoneType fromApi(String? raw) {
    for (final z in values) {
      if (z.apiValue == raw) return z;
    }
    return ZoneType.lobby;
  }
}

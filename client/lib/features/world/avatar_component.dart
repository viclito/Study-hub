import 'dart:math';
import 'package:flame/components.dart';
import 'package:flutter/painting.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';

/// Handcrafted 2D top-down avatar component with smooth walking bob,
/// sitting state, and diegetic overhead name + zone badge.
class AvatarComponent extends PositionComponent {
  AvatarComponent({
    required this.displayName,
    required this.shirtColor,
    required this.isLocal,
    super.position,
  }) : super(size: Vector2(28, 34), anchor: Anchor.center);

  final String displayName;
  final Color shirtColor;
  final bool isLocal;

  Vector2 targetPosition = Vector2.zero();
  bool isMoving = false;
  bool isSitting = false;
  bool isSpeaking = false;
  ZoneType currentZone = ZoneType.lobby;
  double _bobPhase = 0;

  @override
  Future<void> onLoad() async {
    targetPosition = position.clone();
    priority = 20;
  }

  void setRemoteTarget(double x, double y, ZoneType zone, bool sitting) {
    targetPosition.setValues(x, y);
    currentZone = zone;
    isSitting = sitting;
  }

  @override
  void update(double dt) {
    super.update(dt);
    if (!isLocal) {
      final delta = targetPosition - position;
      if (delta.length > 1.5) {
        isMoving = true;
        position.lerp(targetPosition, min(1.0, dt * 10.0));
      } else {
        position.setFrom(targetPosition);
        isMoving = false;
      }
    }

    if (isMoving && !isSitting) {
      _bobPhase += dt * 12;
    } else {
      _bobPhase = 0;
    }
    // Y-sorted depth priority so avatars walk naturally in front of/behind desks.
    priority = (position.y).toInt() + 10;
  }

  @override
  void render(Canvas canvas) {
    final bobY = isMoving ? sin(_bobPhase) * 1.6 : 0.0;
    final cx = size.x / 2;
    final cy = size.y / 2 + bobY;

    // Soft ground shadow (or active-speaker sage ring)
    if (isSpeaking) {
      canvas.drawOval(
        Rect.fromCenter(center: Offset(cx, size.y - 3), width: 24, height: 11),
        Paint()
          ..color = StudyHubColors.sage
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.0,
      );
    }
    canvas.drawOval(
      Rect.fromCenter(center: Offset(cx, size.y - 3), width: 18, height: 7),
      Paint()..color = const Color(0x332C302E),
    );

    // Shirt / torso
    final torsoRect = RRect.fromRectAndRadius(
      Rect.fromCenter(
        center: Offset(cx, cy + (isSitting ? 4 : 6)),
        width: 16,
        height: isSitting ? 11 : 13,
      ),
      const Radius.circular(6),
    );
    canvas.drawRRect(torsoRect, Paint()..color = shirtColor);
    canvas.drawRRect(
      torsoRect,
      Paint()
        ..color = StudyHubColors.ink
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.4,
    );

    // Head
    final headCenter = Offset(cx, cy - 4);
    canvas.drawCircle(headCenter, 7.5, Paint()..color = const Color(0xFFF3C6A5));
    canvas.drawCircle(
      headCenter,
      7.5,
      Paint()
        ..color = StudyHubColors.ink
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.4,
    );

    // Hair cap
    final hairPath = Path()
      ..addArc(
        Rect.fromCircle(center: headCenter, radius: 7.5),
        pi,
        pi,
      );
    canvas.drawPath(hairPath, Paint()..color = const Color(0xFF4B382A));

    // Pose accents for sit_study / sit_relax / raising_doubt
    if (isSitting && (currentZone == ZoneType.examHall || currentZone == ZoneType.studyCenter)) {
      canvas.drawRect(
        Rect.fromLTWH(cx - 5, cy + 7, 10, 5),
        Paint()..color = const Color(0xFFFAF6F0),
      );
    } else if (isSitting && currentZone == ZoneType.lounge) {
      canvas.drawCircle(
        Offset(cx + 8, cy + 5),
        2.8,
        Paint()..color = StudyHubColors.terracotta,
      );
    } else if (isSitting && currentZone == ZoneType.doubtCenter) {
      canvas.drawLine(
        Offset(cx + 8, cy + 2),
        Offset(cx + 11, cy - 8),
        Paint()
          ..color = const Color(0xFFF3C6A5)
          ..strokeWidth = 2.6
          ..strokeCap = StrokeCap.round,
      );
    }

    // Diegetic overhead name tag
    final tp = TextPainter(
      text: TextSpan(
        text: displayName,
        style: TextStyle(
          color: StudyHubColors.ink,
          fontSize: 9.5,
          fontWeight: isLocal ? FontWeight.w700 : FontWeight.w600,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout(maxWidth: 96);

    final tagW = tp.width + 10;
    final tagH = tp.height + 4;
    final tagRect = RRect.fromRectAndRadius(
      Rect.fromLTWH(cx - tagW / 2, -tagH - 2, tagW, tagH),
      const Radius.circular(6),
    );
    canvas.drawRRect(
      tagRect,
      Paint()..color = StudyHubColors.cardElevated.withValues(alpha: 0.92),
    );
    canvas.drawRRect(
      tagRect,
      Paint()
        ..color = isLocal ? currentZone.badgeColor : StudyHubColors.border
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.2,
    );
    tp.paint(canvas, Offset(cx - tp.width / 2, -tagH));
  }
}

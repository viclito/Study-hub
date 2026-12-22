import 'dart:ui';
import 'package:studyhub_client/features/focus/zone_type.dart';

class ZoneRegion {
  const ZoneRegion({required this.zoneType, required this.bounds});

  final ZoneType zoneType;
  final Rect bounds;
}

class SeatAnchor {
  const SeatAnchor({
    required this.seatId,
    required this.zoneType,
    required this.position,
  });

  final String seatId;
  final ZoneType zoneType;
  final Offset position;
}

class RemoteAvatarState {
  const RemoteAvatarState({
    required this.userId,
    required this.x,
    required this.y,
    required this.zone,
    this.seatId,
    this.state = 'idle',
  });

  final String userId;
  final double x;
  final double y;
  final ZoneType zone;
  final String? seatId;
  final String state;

  factory RemoteAvatarState.fromJson(Map<String, dynamic> json) {
    return RemoteAvatarState(
      userId: json['userId'] as String,
      x: (json['x'] as num).toDouble(),
      y: (json['y'] as num).toDouble(),
      zone: ZoneType.fromApi(json['zone'] as String?),
      seatId: json['seatId'] as String?,
      state: (json['state'] as String?) ?? 'idle',
    );
  }
}

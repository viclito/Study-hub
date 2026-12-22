import 'dart:math';
import 'package:flame/cache.dart';
import 'package:flame/components.dart';
import 'package:flame/events.dart';
import 'package:flame/game.dart';
import 'package:flame_tiled/flame_tiled.dart';
import 'package:flutter/painting.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart' show Color, KeyEvent, KeyEventResult;
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';
import 'package:studyhub_client/features/world/avatar_component.dart';
import 'package:studyhub_client/features/world/world_models.dart';
import 'package:tiled/tiled.dart' as tiled;

class StudyHubGame extends FlameGame with KeyboardEvents {
  StudyHubGame({
    required this.localUserId,
    required this.localDisplayName,
    required this.onZoneChanged,
    required this.onNearSeatChanged,
    required this.onAvatarMoved,
    required this.onSeatActionRequested,
    this.onStoodUp,
  });

  static const double tileSize = 32;
  static const double walkSpeed = 148;
  static const Set<int> _solidWallTiles = {9, 10}; // wall, glass_wall
  static const Set<int> _solidFurnitureTiles = {
    14, 15, 16, 17, 20, 22, 23, 24, 27,
  };

  final String localUserId;
  final String localDisplayName;
  final void Function(ZoneType zone) onZoneChanged;
  final void Function(SeatAnchor? seat) onNearSeatChanged;
  final void Function(double x, double y, ZoneType zone, String? seatId, String state)
      onAvatarMoved;
  final void Function(SeatAnchor seat) onSeatActionRequested;
  final VoidCallback? onStoodUp;

  late final AvatarComponent localAvatar;
  final List<ZoneRegion> _zones = [];
  final List<SeatAnchor> _seats = [];
  final Set<String> _occupiedSeatIds = {};
  final Set<String> _waitingDoubtBoothIds = {};
  final Map<String, AvatarComponent> _remoteAvatars = {};
  final Set<LogicalKeyboardKey> _heldKeys = {};

  TiledComponent? _mapComponent;
  final Vector2 _joystickVector = Vector2.zero();
  Vector2? _walkTarget;
  SeatAnchor? _nearestSeat;
  ZoneType _lastReportedZone = ZoneType.lobby;
  String? _localSeatedId;
  double _mapWidth = 40 * tileSize;
  double _mapHeight = 24 * tileSize;

  @override
  Color backgroundColor() => StudyHubColors.paper;

  @override
  Future<void> onLoad() async {
    await super.onLoad();

    final mapComp = await TiledComponent.load(
      'maps/study_hub.tmx',
      Vector2.all(tileSize),
      prefix: 'assets/',
      images: Images(prefix: 'assets/tiles/final/'),
    );
    _mapComponent = mapComp;
    _mapWidth = mapComp.tileMap.map.width * tileSize;
    _mapHeight = mapComp.tileMap.map.height * tileSize;

    _extractZonesAndSeats(mapComp.tileMap.map);

    final tapOverlay = _WorldTapOverlay(
      size: Vector2(_mapWidth, _mapHeight),
      onWorldTap: _handleWorldTap,
    );

    await world.add(mapComp);
    await world.add(tapOverlay);
    await world.add(_ZoneOverlayLabels(zones: _zones));
    await world.add(_SeatMarkersLayer(
      seats: _seats,
      occupiedIds: _occupiedSeatIds,
      waitingDoubtBoothIds: _waitingDoubtBoothIds,
    ));

    // Spawn at central entrance lobby
    localAvatar = AvatarComponent(
      displayName: localDisplayName,
      shirtColor: StudyHubColors.studySlate,
      isLocal: true,
      position: Vector2(18 * tileSize + 16, 20 * tileSize + 16),
    );
    await world.add(localAvatar);

    camera.viewfinder.zoom = 1.25;
    camera.follow(localAvatar, maxSpeed: 320);
  }

  void _extractZonesAndSeats(tiled.TiledMap map) {
    final zonesLayer = map.layerByName('zones');
    if (zonesLayer is tiled.ObjectGroup) {
      for (final obj in zonesLayer.objects) {
        final rawType = obj.properties.getValue<String>('zoneType') ?? obj.name;
        _zones.add(ZoneRegion(
          zoneType: ZoneType.fromApi(rawType),
          bounds: Rect.fromLTWH(obj.x, obj.y, obj.width, obj.height),
        ));
      }
    }

    final seatsLayer = map.layerByName('seats');
    if (seatsLayer is tiled.ObjectGroup) {
      for (final obj in seatsLayer.objects) {
        final seatId = obj.properties.getValue<String>('seatId') ?? obj.name;
        final rawType = obj.properties.getValue<String>('zoneType');
        _seats.add(SeatAnchor(
          seatId: seatId,
          zoneType: ZoneType.fromApi(rawType),
          position: Offset(obj.x + obj.width / 2, obj.y + obj.height / 2),
        ));
      }
    }
  }

  void setJoystickVector(double dx, double dy) {
    _joystickVector.setValues(dx, dy);
    if (_joystickVector.length2 > 1.0) {
      _joystickVector.normalize();
    }
  }

  void _handleWorldTap(Vector2 worldPos) {
    // Tapping close to an available seat walks straight to it.
    if (_localSeatedId != null) {
      _localSeatedId = null;
      localAvatar.isSitting = false;
      onStoodUp?.call();
    }
    _walkTarget = Vector2(
      worldPos.x.clamp(tileSize * 1.5, _mapWidth - tileSize * 1.5),
      worldPos.y.clamp(tileSize * 1.5, _mapHeight - tileSize * 1.5),
    );
  }

  void walkToZone(ZoneType targetZone) {
    for (final region in _zones) {
      if (region.zoneType == targetZone) {
        _localSeatedId = null;
        localAvatar.isSitting = false;
        localAvatar.position.setValues(region.bounds.center.dx, region.bounds.center.dy);
        _walkTarget = null;
        _evaluatePosition();
        onAvatarMoved(
          localAvatar.position.x,
          localAvatar.position.y,
          _lastReportedZone,
          null,
          'idle',
        );
        return;
      }
    }
  }

  void snapToSeat(SeatAnchor seat) {
    _walkTarget = null;
    _localSeatedId = seat.seatId;
    localAvatar.position.setValues(seat.position.dx, seat.position.dy);
    localAvatar.isSitting = true;
    localAvatar.isMoving = false;
    _evaluatePosition();
    onAvatarMoved(
      seat.position.dx,
      seat.position.dy,
      seat.zoneType,
      seat.seatId,
      'sitting',
    );
  }

  void standFromSeat() {
    _localSeatedId = null;
    localAvatar.isSitting = false;
    localAvatar.position.y += 14;
    _evaluatePosition();
  }

  void updateOccupiedSeats(Set<String> seatIds) {
    _occupiedSeatIds
      ..clear()
      ..addAll(seatIds);
  }

  void updateWaitingDoubtBooths(Set<String> boothIds) {
    _waitingDoubtBoothIds
      ..clear()
      ..addAll(boothIds);
  }

  void updateActiveSpeakers(Set<String> speakerIds) {
    if (isLoaded) {
      localAvatar.isSpeaking = speakerIds.contains(localUserId);
    }
    for (final entry in _remoteAvatars.entries) {
      entry.value.isSpeaking = speakerIds.contains(entry.key);
    }
  }

  void upsertRemoteAvatar(RemoteAvatarState state) {
    if (state.userId == localUserId || !isLoaded) return;
    final existing = _remoteAvatars[state.userId];
    if (existing != null) {
      existing.setRemoteTarget(state.x, state.y, state.zone, state.seatId != null);
      return;
    }
    final avatar = AvatarComponent(
      displayName: 'Peer ${state.userId.substring(0, min(4, state.userId.length))}',
      shirtColor: StudyHubColors.terracotta,
      isLocal: false,
      position: Vector2(state.x, state.y),
    );
    _remoteAvatars[state.userId] = avatar;
    world.add(avatar);
  }

  @override
  KeyEventResult onKeyEvent(KeyEvent event, Set<LogicalKeyboardKey> keysPressed) {
    _heldKeys
      ..clear()
      ..addAll(keysPressed);

    if (event is KeyDownEvent && event.logicalKey == LogicalKeyboardKey.keyE) {
      final near = _nearestSeat;
      if (near != null && !_occupiedSeatIds.contains(near.seatId)) {
        onSeatActionRequested(near);
        return KeyEventResult.handled;
      }
    }
    return KeyEventResult.ignored;
  }

  @override
  void update(double dt) {
    super.update(dt);
    if (!isLoaded) return;

    final kbDir = _readKeyboardVector();
    final moveDir = kbDir.length2 > 0 ? kbDir.normalized() : _joystickVector;
    if (moveDir.length2 > 0.01) {
      _walkTarget = null;
      if (_localSeatedId != null) {
        _localSeatedId = null;
        localAvatar.isSitting = false;
        onStoodUp?.call();
      } else {
        localAvatar.isSitting = false;
      }
      final stepDir = moveDir.length > 1.0 ? moveDir.normalized() : moveDir;
      final moved = _moveWithCollision(stepDir * walkSpeed * dt);
      localAvatar.isMoving = moved;
    } else if (_walkTarget != null) {
      final delta = _walkTarget! - localAvatar.position;
      if (delta.length <= 4) {
        _walkTarget = null;
        localAvatar.isMoving = false;
      } else {
        final step = delta.normalized() * min(delta.length, walkSpeed * dt);
        final moved = _moveWithCollision(step);
        if (!moved) _walkTarget = null;
        localAvatar.isMoving = moved;
      }
    } else {
      localAvatar.isMoving = false;
    }

    _evaluatePosition();
    if (localAvatar.isMoving) {
      onAvatarMoved(
        localAvatar.position.x,
        localAvatar.position.y,
        _lastReportedZone,
        _localSeatedId,
        'walking',
      );
    }
  }

  Vector2 _readKeyboardVector() {
    var dx = 0.0;
    var dy = 0.0;
    if (_heldKeys.contains(LogicalKeyboardKey.keyW) ||
        _heldKeys.contains(LogicalKeyboardKey.arrowUp)) {
      dy -= 1;
    }
    if (_heldKeys.contains(LogicalKeyboardKey.keyS) ||
        _heldKeys.contains(LogicalKeyboardKey.arrowDown)) {
      dy += 1;
    }
    if (_heldKeys.contains(LogicalKeyboardKey.keyA) ||
        _heldKeys.contains(LogicalKeyboardKey.arrowLeft)) {
      dx -= 1;
    }
    if (_heldKeys.contains(LogicalKeyboardKey.keyD) ||
        _heldKeys.contains(LogicalKeyboardKey.arrowRight)) {
      dx += 1;
    }
    return Vector2(dx, dy);
  }

  bool _moveWithCollision(Vector2 step) {
    var moved = false;
    final nextX = localAvatar.position.x + step.x;
    if (!_isBlocked(nextX, localAvatar.position.y)) {
      localAvatar.position.x = nextX;
      moved = true;
    }
    final nextY = localAvatar.position.y + step.y;
    if (!_isBlocked(localAvatar.position.x, nextY)) {
      localAvatar.position.y = nextY;
      moved = true;
    }
    return moved;
  }

  bool _isBlocked(double x, double y) {
    if (x < tileSize || y < tileSize || x > _mapWidth - tileSize || y > _mapHeight - tileSize) {
      return true;
    }
    final map = _mapComponent?.tileMap.map;
    if (map == null) return false;

    final tx = (x / tileSize).floor();
    final ty = (y / tileSize).floor();
    final wallTile = _tileIdAt(map, 'walls', tx, ty);
    if (_solidWallTiles.contains(wallTile)) return true;

    final furnTile = _tileIdAt(map, 'furniture', tx, ty);
    return _solidFurnitureTiles.contains(furnTile);
  }

  int _tileIdAt(tiled.TiledMap map, String layerName, int tx, int ty) {
    final layer = map.layerByName(layerName);
    if (layer is! tiled.TileLayer) return 0;
    if (ty < 0 || ty >= layer.height || tx < 0 || tx >= layer.width) return 0;
    return layer.tileData?[ty][tx].tile ?? 0;
  }

  void _evaluatePosition() {
    final p = Offset(localAvatar.position.x, localAvatar.position.y);
    var detectedZone = ZoneType.lobby;
    for (final z in _zones) {
      if (z.bounds.contains(p)) {
        detectedZone = z.zoneType;
        break;
      }
    }
    if (detectedZone != _lastReportedZone) {
      _lastReportedZone = detectedZone;
      localAvatar.currentZone = detectedZone;
      onZoneChanged(detectedZone);
    }

    SeatAnchor? closest;
    var bestDist = 36.0;
    for (final seat in _seats) {
      final d = (seat.position - p).distance;
      if (d < bestDist) {
        bestDist = d;
        closest = seat;
      }
    }
    if (closest?.seatId != _nearestSeat?.seatId) {
      _nearestSeat = closest;
      onNearSeatChanged(closest);
    }
  }
}

class _WorldTapOverlay extends PositionComponent with TapCallbacks {
  _WorldTapOverlay({required super.size, required this.onWorldTap}) : super(priority: 1);

  final void Function(Vector2 pos) onWorldTap;

  @override
  void onTapDown(TapDownEvent event) {
    onWorldTap(event.localPosition);
  }
}

class _ZoneOverlayLabels extends PositionComponent {
  _ZoneOverlayLabels({required this.zones}) : super(priority: 5);

  final List<ZoneRegion> zones;

  @override
  void render(Canvas canvas) {
    for (final z in zones) {
      if (z.zoneType == ZoneType.lobby) continue;
      final tp = TextPainter(
        text: TextSpan(
          text: z.zoneType.label.toUpperCase(),
          style: TextStyle(
            color: StudyHubColors.ink.withValues(alpha: 0.72),
            fontSize: 9.5,
            fontWeight: FontWeight.w700,
            letterSpacing: 0.8,
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      final badge = RRect.fromRectAndRadius(
        Rect.fromLTWH(z.bounds.left + 10, z.bounds.top + 8, tp.width + 12, tp.height + 6),
        const Radius.circular(6),
      );
      canvas.drawRRect(
        badge,
        Paint()..color = StudyHubColors.paper.withValues(alpha: 0.82),
      );
      tp.paint(canvas, Offset(z.bounds.left + 16, z.bounds.top + 11));
    }
  }
}

class _SeatMarkersLayer extends PositionComponent {
  _SeatMarkersLayer({
    required this.seats,
    required this.occupiedIds,
    required this.waitingDoubtBoothIds,
  }) : super(priority: 6);

  final List<SeatAnchor> seats;
  final Set<String> occupiedIds;
  final Set<String> waitingDoubtBoothIds;

  @override
  void render(Canvas canvas) {
    for (final seat in seats) {
      final occupied = occupiedIds.contains(seat.seatId);
      canvas.drawCircle(
        seat.position + const Offset(0, 11),
        3.5,
        Paint()
          ..color = occupied ? StudyHubColors.terracotta : StudyHubColors.sage,
      );

      if (waitingDoubtBoothIds.contains(seat.seatId)) {
        final badgeCenter = seat.position + const Offset(0, -24);
        canvas.drawCircle(
          badgeCenter,
          8.5,
          Paint()..color = StudyHubColors.terracotta,
        );
        final tp = TextPainter(
          text: const TextSpan(
            text: '?',
            style: TextStyle(
              color: Color(0xFFFFFFFF),
              fontSize: 10,
              fontWeight: FontWeight.w800,
            ),
          ),
          textDirection: TextDirection.ltr,
        )..layout();
        tp.paint(
          canvas,
          badgeCenter - Offset(tp.width / 2, tp.height / 2),
        );
      }
    }
  }
}

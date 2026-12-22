import 'dart:ui';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:studyhub_client/core/network/api_client.dart';
import 'package:studyhub_client/core/network/world_socket_client.dart';
import 'package:studyhub_client/features/auth/auth_controller.dart';
import 'package:studyhub_client/features/doubt/doubt_models.dart';

class WhiteboardState {
  const WhiteboardState({
    this.roomKey,
    this.strokes = const [],
    this.tool = WhiteboardTool.pen,
    this.colorValue = 0xFF2C302E,
    this.strokeWidth = 3.0,
  });

  final String? roomKey;
  final List<WhiteboardStroke> strokes;
  final WhiteboardTool tool;
  final int colorValue;
  final double strokeWidth;

  WhiteboardState copyWith({
    String? roomKey,
    List<WhiteboardStroke>? strokes,
    WhiteboardTool? tool,
    int? colorValue,
    double? strokeWidth,
  }) {
    return WhiteboardState(
      roomKey: roomKey ?? this.roomKey,
      strokes: strokes ?? this.strokes,
      tool: tool ?? this.tool,
      colorValue: colorValue ?? this.colorValue,
      strokeWidth: strokeWidth ?? this.strokeWidth,
    );
  }
}

final whiteboardControllerProvider =
    StateNotifierProvider<WhiteboardController, WhiteboardState>((ref) {
  final auth = ref.watch(authControllerProvider).valueOrNull;
  final controller = WhiteboardController(
    apiClient: ref.read(apiClientProvider),
    socketClient: ref.read(worldSocketProvider),
    currentUserId: auth?.user.id ?? 'local-preview',
    isOnline: auth != null && !auth.isOfflinePreview,
  );
  ref.read(worldSocketProvider).onWhiteboardStrokeReceived =
      controller.onStrokeReceived;
  return controller;
});

class WhiteboardController extends StateNotifier<WhiteboardState> {
  WhiteboardController({
    required ApiClient apiClient,
    required WorldSocketClient socketClient,
    required this.currentUserId,
    required this.isOnline,
  })  : _api = apiClient,
        _socket = socketClient,
        super(const WhiteboardState());

  final ApiClient _api;
  final WorldSocketClient _socket;
  final String currentUserId;
  final bool isOnline;
  int _localCounter = 0;
  final Set<String> _seenStrokeIds = {};

  Future<void> openRoom(String roomKey) async {
    _seenStrokeIds.clear();
    state = WhiteboardState(
      roomKey: roomKey,
      strokes: const [],
      tool: state.tool,
      colorValue: state.colorValue,
      strokeWidth: state.strokeWidth,
    );
    _socket.subscribeWhiteboard(roomKey);
    if (!isOnline) return;
    try {
      final res = await _api.dio.get<List<dynamic>>(
        '/api/doubts/whiteboard/$roomKey',
      );
      for (final item in (res.data ?? const [])) {
        onStrokeReceived(
          WhiteboardStroke.fromServerEntity(item as Map<String, dynamic>),
        );
      }
    } catch (_) {}
  }

  void setTool(WhiteboardTool tool) {
    state = state.copyWith(tool: tool);
  }

  void setColor(int colorValue) {
    state = state.copyWith(
      colorValue: colorValue,
      tool: state.tool == WhiteboardTool.eraser ? WhiteboardTool.pen : state.tool,
    );
  }

  void setStrokeWidth(double width) {
    state = state.copyWith(strokeWidth: width);
  }

  void commitStroke(List<Offset> normalizedPoints) {
    final roomKey = state.roomKey;
    if (roomKey == null || normalizedPoints.isEmpty) return;

    final effectiveTool = (state.tool == WhiteboardTool.clear ||
            state.tool == WhiteboardTool.undo)
        ? WhiteboardTool.pen
        : state.tool;

    final stroke = WhiteboardStroke(
      strokeId: '$currentUserId-${DateTime.now().microsecondsSinceEpoch}-${_localCounter++}',
      authorId: currentUserId,
      tool: effectiveTool,
      colorValue: state.colorValue,
      width: effectiveTool == WhiteboardTool.highlighter
          ? state.strokeWidth * 3.2
          : (effectiveTool == WhiteboardTool.eraser
              ? state.strokeWidth * 4.0
              : state.strokeWidth),
      points: normalizedPoints,
    );

    onStrokeReceived(stroke);
    _socket.sendWhiteboardStroke(roomKey, stroke);
  }

  void undoLast() {
    final roomKey = state.roomKey;
    if (roomKey == null) return;

    WhiteboardStroke? ownLast;
    for (var i = state.strokes.length - 1; i >= 0; i--) {
      if (state.strokes[i].authorId == currentUserId) {
        ownLast = state.strokes[i];
        break;
      }
    }
    if (ownLast == null) return;

    final undoOp = WhiteboardStroke(
      strokeId: 'undo-${DateTime.now().microsecondsSinceEpoch}-${_localCounter++}',
      authorId: currentUserId,
      tool: WhiteboardTool.undo,
      colorValue: 0,
      width: 0,
      points: const [],
      targetStrokeId: ownLast.strokeId,
    );
    onStrokeReceived(undoOp);
    _socket.sendWhiteboardStroke(roomKey, undoOp);
  }

  void clearBoard() {
    final roomKey = state.roomKey;
    if (roomKey == null) return;
    final clearOp = WhiteboardStroke(
      strokeId: 'clear-${DateTime.now().microsecondsSinceEpoch}-${_localCounter++}',
      authorId: currentUserId,
      tool: WhiteboardTool.clear,
      colorValue: 0,
      width: 0,
      points: const [],
    );
    onStrokeReceived(clearOp);
    _socket.sendWhiteboardStroke(roomKey, clearOp);
  }

  void onStrokeReceived(WhiteboardStroke stroke) {
    if (!_seenStrokeIds.add(stroke.strokeId)) return;

    if (stroke.tool == WhiteboardTool.clear) {
      state = state.copyWith(strokes: const []);
      return;
    }
    if (stroke.tool == WhiteboardTool.undo) {
      final target = stroke.targetStrokeId;
      if (target == null) return;
      state = state.copyWith(
        strokes: state.strokes.where((s) => s.strokeId != target).toList(),
      );
      return;
    }
    state = state.copyWith(strokes: [...state.strokes, stroke]);
  }
}

import 'dart:convert';
import 'package:stomp_dart_client/stomp_dart_client.dart';
import 'package:studyhub_client/core/config/app_config.dart';
import 'package:studyhub_client/features/doubt/doubt_models.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';
import 'package:studyhub_client/features/world/world_models.dart';

class WorldSocketClient {
  StompClient? _client;
  DateTime _lastMoveSent = DateTime.fromMillisecondsSinceEpoch(0);

  StompUnsubscribe? _chatUnsub;
  StompUnsubscribe? _whiteboardUnsub;
  String? _activeTicketChatId;
  String? _activeWhiteboardRoom;

  void Function(RemoteAvatarState avatar)? onAvatarUpdate;
  void Function(DoubtTicket ticket)? onDoubtTicketUpdate;
  void Function(DoubtMessage message)? onDoubtMessageReceived;
  void Function(WhiteboardStroke stroke)? onWhiteboardStrokeReceived;

  bool get isConnected => _client?.connected ?? false;

  void connect(String jwt) {
    disconnect();
    _client = StompClient(
      config: StompConfig(
        url: AppConfig.wsUrl,
        stompConnectHeaders: {'Authorization': 'Bearer $jwt'},
        webSocketConnectHeaders: {'Authorization': 'Bearer $jwt'},
        onConnect: (_) {
          _client?.subscribe(
            destination: '/topic/world.avatars',
            callback: (frame) {
              if (frame.body == null) return;
              final map = jsonDecode(frame.body!) as Map<String, dynamic>;
              onAvatarUpdate?.call(RemoteAvatarState.fromJson(map));
            },
          );
          _client?.subscribe(
            destination: '/topic/doubts',
            callback: (frame) {
              if (frame.body == null) return;
              final map = jsonDecode(frame.body!) as Map<String, dynamic>;
              onDoubtTicketUpdate?.call(DoubtTicket.fromJson(map));
            },
          );
          if (_activeTicketChatId != null) {
            subscribeDoubtChat(_activeTicketChatId!);
          }
          if (_activeWhiteboardRoom != null) {
            subscribeWhiteboard(_activeWhiteboardRoom!);
          }
        },
      ),
    )..activate();
  }

  void subscribeDoubtChat(String ticketId) {
    _chatUnsub?.call();
    _activeTicketChatId = ticketId;
    if (!isConnected) return;
    _chatUnsub = _client?.subscribe(
      destination: '/topic/doubts.$ticketId.chat',
      callback: (frame) {
        if (frame.body == null) return;
        final map = jsonDecode(frame.body!) as Map<String, dynamic>;
        onDoubtMessageReceived?.call(DoubtMessage.fromJson(map));
      },
    );
  }

  void subscribeWhiteboard(String roomKey) {
    _whiteboardUnsub?.call();
    _activeWhiteboardRoom = roomKey;
    if (!isConnected) return;
    _whiteboardUnsub = _client?.subscribe(
      destination: '/topic/whiteboard.$roomKey',
      callback: (frame) {
        if (frame.body == null) return;
        final map = jsonDecode(frame.body!) as Map<String, dynamic>;
        onWhiteboardStrokeReceived?.call(WhiteboardStroke.fromServerEntity(map));
      },
    );
  }

  void unsubscribeSessionChannels() {
    _chatUnsub?.call();
    _chatUnsub = null;
    _activeTicketChatId = null;
    _whiteboardUnsub?.call();
    _whiteboardUnsub = null;
    _activeWhiteboardRoom = null;
  }

  void sendWhiteboardStroke(String roomKey, WhiteboardStroke stroke) {
    if (!isConnected) return;
    _client!.send(
      destination: '/app/whiteboard.$roomKey',
      body: jsonEncode(stroke.toPayload()),
    );
  }

  /// Throttles outgoing position packets to 10 Hz (100ms) for smooth low-bandwidth sync.
  void sendMove({
    required double x,
    required double y,
    required ZoneType zone,
    String? seatId,
    required String state,
    bool force = false,
  }) {
    if (!isConnected) return;
    final now = DateTime.now();
    if (!force && now.difference(_lastMoveSent).inMilliseconds < 100) return;
    _lastMoveSent = now;

    _client!.send(
      destination: '/app/world.move',
      body: jsonEncode({
        'x': x,
        'y': y,
        'zone': zone.apiValue,
        'seatId': seatId,
        'state': state,
      }),
    );
  }

  void disconnect() {
    unsubscribeSessionChannels();
    _client?.deactivate();
    _client = null;
  }
}

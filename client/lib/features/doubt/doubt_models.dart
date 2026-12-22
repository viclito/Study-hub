import 'dart:ui';

enum DoubtStatus {
  waiting('WAITING', 'Waiting'),
  claimed('CLAIMED', 'In Progress'),
  resolved('RESOLVED', 'Resolved'),
  cancelled('CANCELLED', 'Cancelled');

  const DoubtStatus(this.apiValue, this.label);
  final String apiValue;
  final String label;

  static DoubtStatus fromApi(String? raw) {
    for (final s in values) {
      if (s.apiValue == raw) return s;
    }
    return DoubtStatus.waiting;
  }
}

class DoubtTicket {
  const DoubtTicket({
    required this.id,
    required this.authorId,
    this.helperId,
    required this.boothId,
    required this.subject,
    required this.title,
    required this.description,
    required this.status,
    required this.createdAt,
  });

  final String id;
  final String authorId;
  final String? helperId;
  final String boothId;
  final String subject;
  final String title;
  final String description;
  final DoubtStatus status;
  final DateTime createdAt;

  DoubtTicket copyWith({
    String? helperId,
    DoubtStatus? status,
  }) {
    return DoubtTicket(
      id: id,
      authorId: authorId,
      helperId: helperId ?? this.helperId,
      boothId: boothId,
      subject: subject,
      title: title,
      description: description,
      status: status ?? this.status,
      createdAt: createdAt,
    );
  }

  factory DoubtTicket.fromJson(Map<String, dynamic> json) {
    return DoubtTicket(
      id: json['id'] as String,
      authorId: json['authorId'] as String,
      helperId: json['helperId'] as String?,
      boothId: json['boothId'] as String,
      subject: json['subject'] as String,
      title: json['title'] as String,
      description: json['description'] as String,
      status: DoubtStatus.fromApi(json['status'] as String?),
      createdAt: DateTime.tryParse((json['createdAt'] as String?) ?? '') ??
          DateTime.now(),
    );
  }
}

class DoubtMessage {
  const DoubtMessage({
    required this.id,
    required this.ticketId,
    required this.senderId,
    required this.body,
    required this.createdAt,
  });

  final String id;
  final String ticketId;
  final String senderId;
  final String body;
  final DateTime createdAt;

  factory DoubtMessage.fromJson(Map<String, dynamic> json) {
    return DoubtMessage(
      id: json['id'] as String,
      ticketId: json['ticketId'] as String,
      senderId: json['senderId'] as String,
      body: json['body'] as String,
      createdAt: DateTime.tryParse((json['createdAt'] as String?) ?? '') ??
          DateTime.now(),
    );
  }
}

enum WhiteboardTool { pen, highlighter, eraser, clear, undo }

class WhiteboardStroke {
  const WhiteboardStroke({
    required this.strokeId,
    required this.authorId,
    required this.tool,
    required this.colorValue,
    required this.width,
    required this.points,
    this.seqNum = 0,
    this.targetStrokeId,
  });

  final String strokeId;
  final String authorId;
  final WhiteboardTool tool;
  final int colorValue;
  final double width;
  /// Normalized coordinates (0.0 .. 1.0) for cross-device screen parity.
  final List<Offset> points;
  final int seqNum;
  final String? targetStrokeId;

  Map<String, dynamic> toPayload() {
    return {
      'strokeId': strokeId,
      'tool': tool.name,
      'color': colorValue,
      'width': width,
      if (targetStrokeId != null) 'targetStrokeId': targetStrokeId,
      'points': points
          .map((p) => {'x': p.dx, 'y': p.dy})
          .toList(growable: false),
    };
  }

  factory WhiteboardStroke.fromPayload(
    Map<String, dynamic> payload, {
    required String authorId,
    int seqNum = 0,
  }) {
    final rawTool = (payload['tool'] as String?) ?? 'pen';
    final tool = WhiteboardTool.values.firstWhere(
      (t) => t.name == rawTool,
      orElse: () => WhiteboardTool.pen,
    );
    final rawPoints = (payload['points'] as List<dynamic>?) ?? const [];
    final parsedPoints = rawPoints.map((pt) {
      final m = pt as Map<String, dynamic>;
      return Offset((m['x'] as num).toDouble(), (m['y'] as num).toDouble());
    }).toList(growable: false);

    return WhiteboardStroke(
      strokeId: (payload['strokeId'] as String?) ?? 's-$seqNum',
      authorId: authorId,
      tool: tool,
      colorValue: (payload['color'] as num?)?.toInt() ?? 0xFF2C302E,
      width: (payload['width'] as num?)?.toDouble() ?? 3.0,
      points: parsedPoints,
      seqNum: seqNum,
      targetStrokeId: payload['targetStrokeId'] as String?,
    );
  }

  factory WhiteboardStroke.fromServerEntity(Map<String, dynamic> json) {
    final payload = json['strokePayload'] as Map<String, dynamic>;
    return WhiteboardStroke.fromPayload(
      payload,
      authorId: json['authorId'] as String,
      seqNum: (json['seqNum'] as num?)?.toInt() ?? 0,
    );
  }
}

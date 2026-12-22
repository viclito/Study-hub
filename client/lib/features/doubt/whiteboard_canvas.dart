import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/doubt/doubt_models.dart';
import 'package:studyhub_client/features/doubt/whiteboard_controller.dart';

class WhiteboardCanvas extends ConsumerStatefulWidget {
  const WhiteboardCanvas({super.key});

  @override
  ConsumerState<WhiteboardCanvas> createState() => _WhiteboardCanvasState();
}

class _WhiteboardCanvasState extends ConsumerState<WhiteboardCanvas> {
  static const List<int> _palette = [
    0xFF2C302E, // Ink charcoal
    0xFF3B6E8C, // Study slate
    0xFFD98245, // Terracotta
    0xFF5D8A66, // Sage
  ];

  final List<Offset> _draftPoints = [];

  @override
  Widget build(BuildContext context) {
    final wb = ref.watch(whiteboardControllerProvider);
    final notifier = ref.read(whiteboardControllerProvider.notifier);

    return Column(
      children: [
        // Compact tool bar
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          decoration: BoxDecoration(
            color: StudyHubColors.card,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: StudyHubColors.border, width: 1.5),
          ),
          child: Wrap(
            spacing: 6,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              _ToolBtn(
                icon: Icons.edit_rounded,
                tooltip: 'Pen',
                active: wb.tool == WhiteboardTool.pen,
                onTap: () => notifier.setTool(WhiteboardTool.pen),
              ),
              _ToolBtn(
                icon: Icons.brush_rounded,
                tooltip: 'Highlighter',
                active: wb.tool == WhiteboardTool.highlighter,
                onTap: () => notifier.setTool(WhiteboardTool.highlighter),
              ),
              _ToolBtn(
                icon: Icons.cleaning_services_outlined,
                tooltip: 'Eraser',
                active: wb.tool == WhiteboardTool.eraser,
                onTap: () => notifier.setTool(WhiteboardTool.eraser),
              ),
              const SizedBox(width: 4),
              for (final hex in _palette)
                GestureDetector(
                  onTap: () => notifier.setColor(hex),
                  child: Container(
                    width: 22,
                    height: 22,
                    decoration: BoxDecoration(
                      color: Color(hex),
                      shape: BoxShape.circle,
                      border: Border.all(
                        color: wb.colorValue == hex && wb.tool != WhiteboardTool.eraser
                            ? StudyHubColors.ink
                            : StudyHubColors.border,
                        width: wb.colorValue == hex && wb.tool != WhiteboardTool.eraser
                            ? 2.4
                            : 1.2,
                      ),
                    ),
                  ),
                ),
              const SizedBox(width: 6),
              IconButton(
                visualDensity: VisualDensity.compact,
                tooltip: 'Undo',
                onPressed: notifier.undoLast,
                icon: const Icon(Icons.undo_rounded, size: 19),
              ),
              IconButton(
                visualDensity: VisualDensity.compact,
                tooltip: 'Clear board',
                onPressed: notifier.clearBoard,
                icon: const Icon(
                  Icons.delete_outline_rounded,
                  size: 19,
                  color: StudyHubColors.danger,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        Expanded(
          child: Container(
            decoration: BoxDecoration(
              color: StudyHubColors.cardElevated,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: StudyHubColors.border, width: 1.5),
            ),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: LayoutBuilder(
                builder: (context, constraints) {
                  final size = Size(constraints.maxWidth, constraints.maxHeight);
                  return GestureDetector(
                    onPanStart: (details) {
                      setState(() {
                        _draftPoints
                          ..clear()
                          ..add(_normalize(details.localPosition, size));
                      });
                    },
                    onPanUpdate: (details) {
                      setState(() {
                        _draftPoints.add(_normalize(details.localPosition, size));
                      });
                    },
                    onPanEnd: (_) {
                      if (_draftPoints.isNotEmpty) {
                        notifier.commitStroke(List<Offset>.from(_draftPoints));
                        setState(() => _draftPoints.clear());
                      }
                    },
                    child: CustomPaint(
                      size: size,
                      painter: _WhiteboardPainter(
                        strokes: wb.strokes,
                        draftPoints: _draftPoints,
                        draftTool: wb.tool,
                        draftColorValue: wb.colorValue,
                        draftWidth: wb.strokeWidth,
                      ),
                    ),
                  );
                },
              ),
            ),
          ),
        ),
      ],
    );
  }

  static Offset _normalize(Offset local, Size size) {
    if (size.width <= 0 || size.height <= 0) return Offset.zero;
    return Offset(
      (local.dx / size.width).clamp(0.0, 1.0),
      (local.dy / size.height).clamp(0.0, 1.0),
    );
  }
}

class _ToolBtn extends StatelessWidget {
  const _ToolBtn({
    required this.icon,
    required this.tooltip,
    required this.active,
    required this.onTap,
  });

  final IconData icon;
  final String tooltip;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(8),
        child: Container(
          padding: const EdgeInsets.all(6),
          decoration: BoxDecoration(
            color: active
                ? StudyHubColors.studySlate.withValues(alpha: 0.16)
                : Colors.transparent,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(
              color: active ? StudyHubColors.studySlate : Colors.transparent,
            ),
          ),
          child: Icon(
            icon,
            size: 18,
            color: active ? StudyHubColors.studySlate : StudyHubColors.ink,
          ),
        ),
      ),
    );
  }
}

class _WhiteboardPainter extends CustomPainter {
  _WhiteboardPainter({
    required this.strokes,
    required this.draftPoints,
    required this.draftTool,
    required this.draftColorValue,
    required this.draftWidth,
  });

  final List<WhiteboardStroke> strokes;
  final List<Offset> draftPoints;
  final WhiteboardTool draftTool;
  final int draftColorValue;
  final double draftWidth;

  @override
  void paint(Canvas canvas, Size size) {
    // Subtle architectural dot grid
    final dotPaint = Paint()..color = const Color(0xFFE5DCCB);
    const step = 24.0;
    for (double y = step; y < size.height; y += step) {
      for (double x = step; x < size.width; x += step) {
        canvas.drawCircle(Offset(x, y), 1.0, dotPaint);
      }
    }

    for (final s in strokes) {
      _drawStroke(canvas, size, s.points, s.tool, s.colorValue, s.width);
    }
    if (draftPoints.isNotEmpty) {
      _drawStroke(
        canvas,
        size,
        draftPoints,
        draftTool,
        draftColorValue,
        draftTool == WhiteboardTool.highlighter
            ? draftWidth * 3.2
            : (draftTool == WhiteboardTool.eraser ? draftWidth * 4.0 : draftWidth),
      );
    }
  }

  void _drawStroke(
    Canvas canvas,
    Size size,
    List<Offset> normalized,
    WhiteboardTool tool,
    int colorValue,
    double width,
  ) {
    if (normalized.isEmpty) return;
    final paint = Paint()
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..style = PaintingStyle.stroke
      ..strokeWidth = width
      ..color = tool == WhiteboardTool.eraser
          ? StudyHubColors.cardElevated
          : (tool == WhiteboardTool.highlighter
              ? Color(colorValue).withValues(alpha: 0.34)
              : Color(colorValue));

    if (normalized.length == 1) {
      final p = Offset(normalized.first.dx * size.width, normalized.first.dy * size.height);
      canvas.drawCircle(p, width / 2, paint..style = PaintingStyle.fill);
      return;
    }

    final path = Path()
      ..moveTo(normalized.first.dx * size.width, normalized.first.dy * size.height);
    for (var i = 1; i < normalized.length; i++) {
      path.lineTo(normalized[i].dx * size.width, normalized[i].dy * size.height);
    }
    canvas.drawPath(path, paint);
  }

  @override
  bool shouldRepaint(covariant _WhiteboardPainter oldDelegate) {
    return oldDelegate.strokes != strokes ||
        oldDelegate.draftPoints.length != draftPoints.length ||
        oldDelegate.draftTool != draftTool;
  }
}

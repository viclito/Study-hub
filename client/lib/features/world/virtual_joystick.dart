import 'dart:math';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';

/// Handcrafted warm-parchment analog joystick for moving around the 2D hall.
/// Emits normalized (dx, dy) vectors in [-1.0, 1.0] with magnitude <= 1.0.
class VirtualJoystick extends StatefulWidget {
  const VirtualJoystick({
    super.key,
    required this.onChanged,
    this.size = 104,
  });

  final ValueChanged<Offset> onChanged;
  final double size;

  @override
  State<VirtualJoystick> createState() => _VirtualJoystickState();
}

class _VirtualJoystickState extends State<VirtualJoystick> {
  Offset _knobOffset = Offset.zero;
  bool _isDragging = false;

  double get _maxRadius => (widget.size / 2) - 22;

  void _updateFromLocal(Offset localPos) {
    final center = Offset(widget.size / 2, widget.size / 2);
    final raw = localPos - center;
    final dist = raw.distance;
    final maxR = max(1.0, _maxRadius);
    final clamped = dist > maxR ? (raw / dist) * maxR : raw;

    setState(() {
      _knobOffset = clamped;
      _isDragging = true;
    });
    widget.onChanged(Offset(clamped.dx / maxR, clamped.dy / maxR));
  }

  void _reset() {
    setState(() {
      _knobOffset = Offset.zero;
      _isDragging = false;
    });
    widget.onChanged(Offset.zero);
  }

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'Movement joystick',
      child: GestureDetector(
        onPanStart: (details) => _updateFromLocal(details.localPosition),
        onPanUpdate: (details) => _updateFromLocal(details.localPosition),
        onPanEnd: (_) => _reset(),
        onPanCancel: _reset,
        child: SizedBox(
          width: widget.size,
          height: widget.size,
          child: Stack(
            alignment: Alignment.center,
            children: [
              // Outer parchment ring
              Container(
                width: widget.size,
                height: widget.size,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: StudyHubColors.cardElevated.withValues(alpha: 0.88),
                  border: Border.all(
                    color: _isDragging
                        ? StudyHubColors.studySlate
                        : StudyHubColors.border,
                    width: 1.8,
                  ),
                ),
              ),
              // Subtle directional compass ticks
              for (final alignment in const [
                Alignment.topCenter,
                Alignment.bottomCenter,
                Alignment.centerLeft,
                Alignment.centerRight,
              ])
                Align(
                  alignment: alignment,
                  child: Padding(
                    padding: const EdgeInsets.all(8),
                    child: Container(
                      width: 5,
                      height: 5,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: StudyHubColors.border.withValues(alpha: 0.9),
                      ),
                    ),
                  ),
                ),
              // Draggable thumb knob
              Transform.translate(
                offset: _knobOffset,
                child: Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: _isDragging
                        ? StudyHubColors.studySlate
                        : StudyHubColors.card,
                    border: Border.all(
                      color: _isDragging
                          ? StudyHubColors.ink
                          : StudyHubColors.studySlate,
                      width: 1.8,
                    ),
                  ),
                  child: Icon(
                    Icons.open_with_rounded,
                    size: 16,
                    color: _isDragging
                        ? StudyHubColors.cardElevated
                        : StudyHubColors.studySlate,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

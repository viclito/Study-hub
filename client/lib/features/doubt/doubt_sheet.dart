import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/doubt/doubt_controller.dart';
import 'package:studyhub_client/features/doubt/doubt_models.dart';
import 'package:studyhub_client/features/doubt/whiteboard_canvas.dart';
import 'package:studyhub_client/features/doubt/whiteboard_controller.dart';
import 'package:studyhub_client/features/focus/zone_type.dart';
import 'package:studyhub_client/features/voice/voice_control_bar.dart';

class DoubtSheet extends ConsumerStatefulWidget {
  const DoubtSheet({super.key, this.initialBoothId});

  final String? initialBoothId;

  @override
  ConsumerState<DoubtSheet> createState() => _DoubtSheetState();
}

class _DoubtSheetState extends ConsumerState<DoubtSheet> {
  final _subjectCtrl = TextEditingController(text: 'Math');
  final _titleCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _chatCtrl = TextEditingController();
  bool _showAskForm = false;
  late String _selectedBooth;

  @override
  void initState() {
    super.initState();
    _selectedBooth = widget.initialBoothId ?? 'doubt-booth-1';
    Future.microtask(() {
      ref.read(doubtControllerProvider.notifier).refreshQueue();
      final active = ref.read(doubtControllerProvider).activeTicket;
      if (active != null) {
        ref.read(whiteboardControllerProvider.notifier).openRoom('doubt:${active.id}');
      }
    });
  }

  @override
  void dispose() {
    _subjectCtrl.dispose();
    _titleCtrl.dispose();
    _descCtrl.dispose();
    _chatCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final doubtState = ref.watch(doubtControllerProvider);
    final active = doubtState.activeTicket;

    return Dialog(
      backgroundColor: StudyHubColors.paper,
      insetPadding: const EdgeInsets.all(20),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: StudyHubColors.border, width: 1.5),
      ),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 980, maxHeight: 680),
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: active != null
              ? _buildWorkspace(context, doubtState, active)
              : _buildQueue(context, doubtState),
        ),
      ),
    );
  }

  Widget _buildQueue(BuildContext context, DoubtState state) {
    final notifier = ref.read(doubtControllerProvider.notifier);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            const Icon(Icons.help_outline_rounded, color: StudyHubColors.terracotta),
            const SizedBox(width: 10),
            Text(
              'Doubt Clearing Center',
              style: Theme.of(context)
                  .textTheme
                  .titleLarge
                  ?.copyWith(fontWeight: FontWeight.w700),
            ),
            const Spacer(),
            ElevatedButton.icon(
              onPressed: () => setState(() => _showAskForm = !_showAskForm),
              icon: Icon(_showAskForm ? Icons.close : Icons.add_rounded, size: 18),
              label: Text(_showAskForm ? 'Cancel' : 'Ask a Doubt'),
            ),
            const SizedBox(width: 8),
            IconButton(
              onPressed: () => Navigator.pop(context),
              icon: const Icon(Icons.close_rounded),
            ),
          ],
        ),
        const SizedBox(height: 12),
        if (state.errorMessage != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Text(
              state.errorMessage!,
              style: const TextStyle(color: StudyHubColors.danger, fontSize: 13),
            ),
          ),
        if (_showAskForm) _buildAskForm(notifier),
        Expanded(
          child: state.tickets.isEmpty
              ? Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(
                        Icons.lightbulb_outline_rounded,
                        size: 42,
                        color: StudyHubColors.inkMuted,
                      ),
                      const SizedBox(height: 10),
                      Text(
                        'No learners waiting with doubts right now.',
                        style: Theme.of(context)
                            .textTheme
                            .bodyLarge
                            ?.copyWith(color: StudyHubColors.inkMuted),
                      ),
                    ],
                  ),
                )
              : ListView.separated(
                  itemCount: state.tickets.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                  itemBuilder: (context, index) {
                    final ticket = state.tickets[index];
                    final isMine = ticket.authorId == notifier.currentUserId;
                    final isParticipant =
                        isMine || ticket.helperId == notifier.currentUserId;

                    return Card(
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Wrap(
                                    spacing: 8,
                                    children: [
                                      _Badge(ticket.subject, StudyHubColors.studySlate),
                                      _Badge(ticket.boothId, StudyHubColors.inkMuted),
                                      _Badge(
                                        ticket.status.label,
                                        ticket.status == DoubtStatus.waiting
                                            ? StudyHubColors.terracotta
                                            : StudyHubColors.sage,
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 8),
                                  Text(
                                    ticket.title,
                                    style: const TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    ticket.description,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 13,
                                      color: StudyHubColors.inkMuted,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: 12),
                            if (isParticipant)
                              ElevatedButton(
                                onPressed: () async {
                                  await notifier.openTicketWorkspace(ticket);
                                  await ref
                                      .read(whiteboardControllerProvider.notifier)
                                      .openRoom('doubt:${ticket.id}');
                                },
                                child: const Text('Open Booth'),
                              )
                            else if (ticket.status == DoubtStatus.waiting)
                              ElevatedButton(
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: StudyHubColors.sage,
                                ),
                                onPressed: () async {
                                  await notifier.claimAndOpen(ticket);
                                  await ref
                                      .read(whiteboardControllerProvider.notifier)
                                      .openRoom('doubt:${ticket.id}');
                                },
                                child: const Text('Help Solve'),
                              ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }

  Widget _buildAskForm(DoubtController notifier) {
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: StudyHubColors.card,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: StudyHubColors.border, width: 1.5),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _subjectCtrl,
                  decoration: const InputDecoration(labelText: 'Subject', isDense: true),
                ),
              ),
              const SizedBox(width: 10),
              DropdownButton<String>(
                value: _selectedBooth,
                items: const [
                  DropdownMenuItem(value: 'doubt-booth-1', child: Text('Booth 1')),
                  DropdownMenuItem(value: 'doubt-booth-2', child: Text('Booth 2')),
                  DropdownMenuItem(value: 'doubt-booth-3', child: Text('Booth 3')),
                ],
                onChanged: (v) {
                  if (v != null) setState(() => _selectedBooth = v);
                },
              ),
            ],
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _titleCtrl,
            decoration: const InputDecoration(
              labelText: 'Question Summary',
              hintText: 'e.g. Dynamic programming recurrence for Knapsack',
              isDense: true,
            ),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _descCtrl,
            maxLines: 2,
            decoration: const InputDecoration(
              labelText: 'Details / What you tried',
              isDense: true,
            ),
          ),
          const SizedBox(height: 10),
          Align(
            alignment: Alignment.centerRight,
            child: ElevatedButton(
              onPressed: () async {
                if (_titleCtrl.text.trim().isEmpty) return;
                final created = await notifier.createTicket(
                  boothId: _selectedBooth,
                  subject: _subjectCtrl.text,
                  title: _titleCtrl.text,
                  description: _descCtrl.text.trim().isEmpty
                      ? _titleCtrl.text
                      : _descCtrl.text,
                );
                if (created != null) {
                  await ref
                      .read(whiteboardControllerProvider.notifier)
                      .openRoom('doubt:${created.id}');
                  _titleCtrl.clear();
                  _descCtrl.clear();
                  if (mounted) setState(() => _showAskForm = false);
                }
              },
              child: const Text('Post & Wait at Booth'),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildWorkspace(
    BuildContext context,
    DoubtState state,
    DoubtTicket ticket,
  ) {
    final notifier = ref.read(doubtControllerProvider.notifier);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Booth Header
        Row(
          children: [
            IconButton(
              tooltip: 'Back to queue',
              onPressed: notifier.closeWorkspace,
              icon: const Icon(Icons.arrow_back_rounded),
            ),
            const SizedBox(width: 4),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    ticket.title,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                  ),
                  Text(
                    '${ticket.subject} · ${ticket.boothId} · ${ticket.status.label}',
                    style: const TextStyle(
                      fontSize: 12,
                      color: StudyHubColors.inkMuted,
                    ),
                  ),
                ],
              ),
            ),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(backgroundColor: StudyHubColors.sage),
              onPressed: notifier.resolveActiveTicket,
              icon: const Icon(Icons.check_circle_outline_rounded, size: 18),
              label: const Text('Mark Solved'),
            ),
            const SizedBox(width: 6),
            IconButton(
              onPressed: () => Navigator.pop(context),
              icon: const Icon(Icons.close_rounded),
            ),
          ],
        ),
        const SizedBox(height: 10),
        VoiceControlBar(
          zone: ZoneType.doubtCenter,
          roomName: 'doubt:${ticket.id}',
        ),
        const SizedBox(height: 10),
        Expanded(
          child: LayoutBuilder(
            builder: (context, constraints) {
              final isWide = constraints.maxWidth >= 700;
              if (isWide) {
                return Row(
                  children: [
                    const Expanded(flex: 3, child: WhiteboardCanvas()),
                    const SizedBox(width: 14),
                    Expanded(flex: 2, child: _buildChatPanel(state, ticket, notifier)),
                  ],
                );
              }
              return DefaultTabController(
                length: 2,
                child: Column(
                  children: [
                    const TabBar(
                      labelColor: StudyHubColors.studySlate,
                      tabs: [
                        Tab(text: 'Whiteboard'),
                        Tab(text: 'Text Chat'),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Expanded(
                      child: TabBarView(
                        children: [
                          const WhiteboardCanvas(),
                          _buildChatPanel(state, ticket, notifier),
                        ],
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _buildChatPanel(
    DoubtState state,
    DoubtTicket ticket,
    DoubtController notifier,
  ) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: StudyHubColors.card,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: StudyHubColors.border, width: 1.5),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: StudyHubColors.cardElevated,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: StudyHubColors.border),
            ),
            child: Text(
              ticket.description,
              style: const TextStyle(fontSize: 12.5, color: StudyHubColors.ink),
            ),
          ),
          const SizedBox(height: 10),
          Expanded(
            child: ListView.builder(
              itemCount: state.messages.length,
              itemBuilder: (context, i) {
                final m = state.messages[i];
                final isSelf = m.senderId == notifier.currentUserId;
                return Align(
                  alignment: isSelf ? Alignment.centerRight : Alignment.centerLeft,
                  child: Container(
                    margin: const EdgeInsets.symmetric(vertical: 3),
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                    decoration: BoxDecoration(
                      color: isSelf
                          ? StudyHubColors.studySlate
                          : StudyHubColors.cardElevated,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(
                        color: isSelf
                            ? StudyHubColors.studySlate
                            : StudyHubColors.border,
                      ),
                    ),
                    child: Text(
                      m.body,
                      style: TextStyle(
                        fontSize: 13,
                        color: isSelf ? Colors.white : StudyHubColors.ink,
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _chatCtrl,
                  onSubmitted: (_) => _send(notifier),
                  decoration: const InputDecoration(
                    hintText: 'Explain step or ask follow-up...',
                    isDense: true,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              IconButton(
                onPressed: () => _send(notifier),
                icon: const Icon(Icons.send_rounded, color: StudyHubColors.studySlate),
              ),
            ],
          ),
        ],
      ),
    );
  }

  void _send(DoubtController notifier) {
    final text = _chatCtrl.text;
    if (text.trim().isEmpty) return;
    notifier.sendMessage(text);
    _chatCtrl.clear();
  }
}

class _Badge extends StatelessWidget {
  const _Badge(this.text, this.color);

  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        text,
        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: color),
      ),
    );
  }
}

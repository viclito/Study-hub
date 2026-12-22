import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/auth/auth_controller.dart';

class AuthScreen extends ConsumerStatefulWidget {
  const AuthScreen({super.key});

  @override
  ConsumerState<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends ConsumerState<AuthScreen> {
  final _nameController = TextEditingController(text: 'Study Learner');

  @override
  void dispose() {
    _nameController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authControllerProvider);
    final isLoading = authState.isLoading;

    return Scaffold(
      backgroundColor: StudyHubColors.paper,
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 440),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(28),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Container(
                          width: 44,
                          height: 44,
                          decoration: BoxDecoration(
                            color: StudyHubColors.card,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: StudyHubColors.border,
                              width: 1.5,
                            ),
                          ),
                          child: const Icon(
                            Icons.menu_book_rounded,
                            color: StudyHubColors.studySlate,
                          ),
                        ),
                        const SizedBox(width: 14),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'StudyHub',
                              style: Theme.of(context)
                                  .textTheme
                                  .headlineSmall
                                  ?.copyWith(fontWeight: FontWeight.w700),
                            ),
                            Text(
                              '2D Virtual Study Center',
                              style: Theme.of(context)
                                  .textTheme
                                  .bodyMedium
                                  ?.copyWith(color: StudyHubColors.inkMuted),
                            ),
                          ],
                        ),
                      ],
                    ),
                    const SizedBox(height: 22),
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: StudyHubColors.card,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: StudyHubColors.border),
                      ),
                      child: const Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          _ZoneChip('Exam Hall', StudyHubColors.danger),
                          _ZoneChip('Study Center', StudyHubColors.studySlate),
                          _ZoneChip('Doubt Center', StudyHubColors.terracotta),
                          _ZoneChip('Meeting Room', StudyHubColors.sage),
                          _ZoneChip('Resting Lounge', StudyHubColors.mustard),
                        ],
                      ),
                    ),
                    const SizedBox(height: 22),
                    if (authState.hasError) ...[
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: StudyHubColors.danger.withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: StudyHubColors.danger),
                        ),
                        child: Text(
                          'Sign-in notice: ${authState.error}',
                          style: const TextStyle(
                            color: StudyHubColors.danger,
                            fontSize: 13,
                          ),
                        ),
                      ),
                      const SizedBox(height: 14),
                    ],
                    ElevatedButton.icon(
                      onPressed: isLoading
                          ? null
                          : () => ref
                              .read(authControllerProvider.notifier)
                              .signInWithGoogle(),
                      icon: isLoading
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : const Icon(Icons.login_rounded),
                      label: const Text('Continue with Google'),
                    ),
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        const Expanded(child: Divider(color: StudyHubColors.border)),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 10),
                          child: Text(
                            'or preview 2D hall locally',
                            style: Theme.of(context)
                                .textTheme
                                .bodySmall
                                ?.copyWith(color: StudyHubColors.inkMuted),
                          ),
                        ),
                        const Expanded(child: Divider(color: StudyHubColors.border)),
                      ],
                    ),
                    const SizedBox(height: 14),
                    TextField(
                      controller: _nameController,
                      decoration: const InputDecoration(
                        labelText: 'Display Name',
                        isDense: true,
                      ),
                    ),
                    const SizedBox(height: 10),
                    OutlinedButton(
                      style: OutlinedButton.styleFrom(
                        foregroundColor: StudyHubColors.ink,
                        side: const BorderSide(
                          color: StudyHubColors.border,
                          width: 1.5,
                        ),
                        padding: const EdgeInsets.symmetric(vertical: 13),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      onPressed: isLoading
                          ? null
                          : () => ref
                              .read(authControllerProvider.notifier)
                              .enterLocalPreview(
                                displayName: _nameController.text.trim().isEmpty
                                    ? 'Guest Learner'
                                    : _nameController.text.trim(),
                              ),
                      child: const Text('Enter 2D Space (Local Preview)'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ZoneChip extends StatelessWidget {
  const _ZoneChip(this.label, this.dotColor);

  final String label;
  final Color dotColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: StudyHubColors.cardElevated,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: StudyHubColors.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 8,
            height: 8,
            decoration: BoxDecoration(color: dotColor, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
        ],
      ),
    );
  }
}

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:studyhub_client/core/theme/study_hub_theme.dart';
import 'package:studyhub_client/features/auth/auth_controller.dart';
import 'package:studyhub_client/features/auth/auth_screen.dart';
import 'package:studyhub_client/features/world/world_screen.dart';

void main() {
  runApp(const ProviderScope(child: StudyHubApp()));
}

class StudyHubApp extends ConsumerStatefulWidget {
  const StudyHubApp({super.key});

  @override
  ConsumerState<StudyHubApp> createState() => _StudyHubAppState();
}

class _StudyHubAppState extends ConsumerState<StudyHubApp> {
  @override
  void initState() {
    super.initState();
    Future.microtask(() {
      ref.read(authControllerProvider.notifier).restoreSession();
    });
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(authControllerProvider).valueOrNull;
    return MaterialApp(
      title: 'StudyHub — 2D Virtual Study Center',
      debugShowCheckedModeBanner: false,
      theme: StudyHubTheme.light(),
      home: session == null ? const AuthScreen() : const WorldScreen(),
    );
  }
}

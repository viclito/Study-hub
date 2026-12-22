import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:studyhub_client/core/network/api_client.dart';
import 'package:studyhub_client/core/network/world_socket_client.dart';
import 'package:studyhub_client/features/auth/auth_controller.dart';
import 'package:studyhub_client/features/doubt/doubt_models.dart';

class DoubtState {
  const DoubtState({
    this.tickets = const [],
    this.activeTicket,
    this.messages = const [],
    this.isLoading = false,
    this.errorMessage,
  });

  final List<DoubtTicket> tickets;
  final DoubtTicket? activeTicket;
  final List<DoubtMessage> messages;
  final bool isLoading;
  final String? errorMessage;

  List<DoubtTicket> get waitingTickets =>
      tickets.where((t) => t.status == DoubtStatus.waiting).toList();

  DoubtState copyWith({
    List<DoubtTicket>? tickets,
    DoubtTicket? activeTicket,
    bool clearActiveTicket = false,
    List<DoubtMessage>? messages,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
  }) {
    return DoubtState(
      tickets: tickets ?? this.tickets,
      activeTicket:
          clearActiveTicket ? null : (activeTicket ?? this.activeTicket),
      messages: messages ?? this.messages,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

final doubtControllerProvider =
    StateNotifierProvider<DoubtController, DoubtState>((ref) {
  final auth = ref.watch(authControllerProvider).valueOrNull;
  final controller = DoubtController(
    apiClient: ref.read(apiClientProvider),
    socketClient: ref.read(worldSocketProvider),
    currentUserId: auth?.user.id ?? 'local-preview',
    isOnline: auth != null && !auth.isOfflinePreview,
  );
  ref.read(worldSocketProvider).onDoubtTicketUpdate = controller.onTicketBroadcast;
  ref.read(worldSocketProvider).onDoubtMessageReceived = controller.onMessageBroadcast;
  return controller;
});

class DoubtController extends StateNotifier<DoubtState> {
  DoubtController({
    required ApiClient apiClient,
    required WorldSocketClient socketClient,
    required this.currentUserId,
    required this.isOnline,
  })  : _api = apiClient,
        _socket = socketClient,
        super(const DoubtState());

  final ApiClient _api;
  final WorldSocketClient _socket;
  final String currentUserId;
  final bool isOnline;

  Future<void> refreshQueue() async {
    if (!isOnline) return;
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final res = await _api.dio.get<List<dynamic>>('/api/doubts');
      final list = (res.data ?? const [])
          .map((e) => DoubtTicket.fromJson(e as Map<String, dynamic>))
          .toList();
      state = state.copyWith(tickets: list, isLoading: false);
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Failed to load doubt queue',
      );
    }
  }

  Future<DoubtTicket?> createTicket({
    required String boothId,
    required String subject,
    required String title,
    required String description,
  }) async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      late final DoubtTicket created;
      if (isOnline) {
        final res = await _api.dio.post<Map<String, dynamic>>(
          '/api/doubts',
          data: {
            'boothId': boothId,
            'subject': subject.trim(),
            'title': title.trim(),
            'description': description.trim(),
          },
        );
        created = DoubtTicket.fromJson(res.data!);
      } else {
        created = DoubtTicket(
          id: 'local-${DateTime.now().microsecondsSinceEpoch}',
          authorId: currentUserId,
          boothId: boothId,
          subject: subject.trim(),
          title: title.trim(),
          description: description.trim(),
          status: DoubtStatus.waiting,
          createdAt: DateTime.now(),
        );
      }
      onTicketBroadcast(created);
      await openTicketWorkspace(created);
      return created;
    } catch (_) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Could not create doubt ticket',
      );
      return null;
    } finally {
      state = state.copyWith(isLoading: false);
    }
  }

  Future<void> claimAndOpen(DoubtTicket ticket) async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      late final DoubtTicket updated;
      if (isOnline) {
        final res = await _api.dio.post<Map<String, dynamic>>(
          '/api/doubts/${ticket.id}/claim',
        );
        updated = DoubtTicket.fromJson(res.data!);
      } else {
        updated = ticket.copyWith(
          helperId: currentUserId,
          status: DoubtStatus.claimed,
        );
      }
      onTicketBroadcast(updated);
      await openTicketWorkspace(updated);
    } catch (_) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Ticket could not be claimed (already taken or yours)',
      );
    } finally {
      state = state.copyWith(isLoading: false);
    }
  }

  Future<void> openTicketWorkspace(DoubtTicket ticket) async {
    state = state.copyWith(activeTicket: ticket, messages: const []);
    _socket.subscribeDoubtChat(ticket.id);
    if (!isOnline) return;
    try {
      final res = await _api.dio.get<List<dynamic>>(
        '/api/doubts/${ticket.id}/messages',
      );
      final msgs = (res.data ?? const [])
          .map((e) => DoubtMessage.fromJson(e as Map<String, dynamic>))
          .toList();
      state = state.copyWith(messages: msgs);
    } catch (_) {}
  }

  Future<void> sendMessage(String body) async {
    final ticket = state.activeTicket;
    final trimmed = body.trim();
    if (ticket == null || trimmed.isEmpty) return;

    if (isOnline) {
      try {
        final res = await _api.dio.post<Map<String, dynamic>>(
          '/api/doubts/${ticket.id}/messages',
          data: {'body': trimmed},
        );
        onMessageBroadcast(DoubtMessage.fromJson(res.data!));
      } catch (_) {}
    } else {
      onMessageBroadcast(
        DoubtMessage(
          id: 'msg-${DateTime.now().microsecondsSinceEpoch}',
          ticketId: ticket.id,
          senderId: currentUserId,
          body: trimmed,
          createdAt: DateTime.now(),
        ),
      );
    }
  }

  Future<void> resolveActiveTicket() async {
    final ticket = state.activeTicket;
    if (ticket == null) return;
    if (isOnline) {
      try {
        final res = await _api.dio.post<Map<String, dynamic>>(
          '/api/doubts/${ticket.id}/resolve',
        );
        onTicketBroadcast(DoubtTicket.fromJson(res.data!));
      } catch (_) {}
    } else {
      onTicketBroadcast(ticket.copyWith(status: DoubtStatus.resolved));
    }
    closeWorkspace();
  }

  void closeWorkspace() {
    _socket.unsubscribeSessionChannels();
    state = state.copyWith(clearActiveTicket: true, messages: const []);
  }

  void onTicketBroadcast(DoubtTicket ticket) {
    final updated = List<DoubtTicket>.from(state.tickets);
    final idx = updated.indexWhere((t) => t.id == ticket.id);
    if (ticket.status == DoubtStatus.resolved ||
        ticket.status == DoubtStatus.cancelled) {
      if (idx >= 0) updated.removeAt(idx);
    } else if (idx >= 0) {
      updated[idx] = ticket;
    } else {
      updated.add(ticket);
    }
    final active = state.activeTicket?.id == ticket.id ? ticket : state.activeTicket;
    state = state.copyWith(tickets: updated, activeTicket: active);
  }

  void onMessageBroadcast(DoubtMessage msg) {
    if (state.activeTicket?.id != msg.ticketId) return;
    if (state.messages.any((m) => m.id == msg.id)) return;
    state = state.copyWith(messages: [...state.messages, msg]);
  }
}

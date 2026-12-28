package com.studyhub.doubt;

import com.studyhub.auth.UserRepository;
import com.studyhub.presence.PresenceStore;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class DoubtService {

    private static final int HELPER_REWARD_POINTS = 10;

    private final DoubtTicketRepository ticketRepo;
    private final DoubtMessageRepository messageRepo;
    private final WhiteboardStrokeRepository strokeRepo;
    private final UserRepository userRepo;
    private final PresenceStore presenceStore;

    public DoubtService(
            DoubtTicketRepository ticketRepo,
            DoubtMessageRepository messageRepo,
            WhiteboardStrokeRepository strokeRepo,
            UserRepository userRepo,
            PresenceStore presenceStore
    ) {
        this.ticketRepo = ticketRepo;
        this.messageRepo = messageRepo;
        this.strokeRepo = strokeRepo;
        this.userRepo = userRepo;
        this.presenceStore = presenceStore;
    }

    @Transactional
    public DoubtTicketEntity createTicket(
            UUID authorId,
            String boothId,
            String subject,
            String title,
            String description,
            String attachmentUrl
    ) {
        return ticketRepo.save(new DoubtTicketEntity(
                UUID.randomUUID(),
                authorId,
                boothId,
                subject,
                title,
                description,
                attachmentUrl,
                Instant.now()
        ));
    }

    @Transactional(readOnly = true)
    public DoubtTicketEntity getTicket(UUID ticketId) {
        return ticketRepo.findById(ticketId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ticket not found"));
    }

    @Transactional(readOnly = true)
    public List<DoubtTicketEntity> listOpenTickets() {
        return ticketRepo.findByStatusInOrderByCreatedAtAsc(
                List.of(DoubtStatus.WAITING, DoubtStatus.CLAIMED));
    }

    @Transactional
    public DoubtTicketEntity claimTicket(UUID ticketId, UUID helperId) {
        DoubtTicketEntity ticket = ticketRepo.findById(ticketId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ticket not found"));
        if (ticket.getAuthorId().equals(helperId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot claim your own doubt ticket");
        }
        if (ticket.getStatus() != DoubtStatus.WAITING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ticket is no longer waiting");
        }
        if (!presenceStore.tryAcquireTicketLock(ticketId, helperId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ticket was just claimed by another helper");
        }
        ticket.setHelperId(helperId);
        ticket.setStatus(DoubtStatus.CLAIMED);
        ticket.setClaimedAt(Instant.now());
        return ticketRepo.save(ticket);
    }

    @Transactional
    public DoubtTicketEntity resolveTicket(UUID ticketId, UUID actorId) {
        DoubtTicketEntity ticket = ticketRepo.findById(ticketId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ticket not found"));
        boolean isParticipant = actorId.equals(ticket.getAuthorId()) || actorId.equals(ticket.getHelperId());
        if (!isParticipant) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only participants can resolve this doubt");
        }
        if (ticket.getStatus() == DoubtStatus.RESOLVED) {
            return ticket;
        }
        ticket.setStatus(DoubtStatus.RESOLVED);
        ticket.setResolvedAt(Instant.now());
        if (ticket.getHelperId() != null) {
            userRepo.findById(ticket.getHelperId()).ifPresent(helper -> {
                helper.addHelperPoints(HELPER_REWARD_POINTS);
                userRepo.save(helper);
            });
        }
        return ticketRepo.save(ticket);
    }

    @Transactional
    public DoubtMessageEntity postMessage(UUID ticketId, UUID senderId, String body) {
        DoubtTicketEntity ticket = ticketRepo.findById(ticketId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ticket not found"));
        if (ticket.getStatus() == DoubtStatus.RESOLVED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cannot post messages to a resolved doubt");
        }
        return messageRepo.save(new DoubtMessageEntity(
                UUID.randomUUID(), ticketId, senderId, body, Instant.now()));
    }

    @Transactional(readOnly = true)
    public List<DoubtMessageEntity> getMessages(UUID ticketId) {
        return messageRepo.findByTicketIdOrderByCreatedAtAsc(ticketId);
    }

    @Transactional
    public WhiteboardStrokeEntity appendStroke(String roomKey, UUID authorId, Map<String, Object> payload) {
        long seq = presenceStore.nextStrokeSequence(roomKey);
        return strokeRepo.save(new WhiteboardStrokeEntity(
                UUID.randomUUID(), roomKey, authorId, seq, payload, Instant.now()));
    }

    @Transactional(readOnly = true)
    public List<WhiteboardStrokeEntity> getStrokes(String roomKey) {
        return strokeRepo.findByRoomKeyOrderBySeqNumAsc(roomKey);
    }

    @Transactional
    public void clearStrokes(String roomKey) {
        strokeRepo.deleteByRoomKey(roomKey);
    }

    @Transactional(readOnly = true)
    public List<DoubtTicketView> listOpenTicketViews() {
        List<DoubtTicketEntity> tickets = listOpenTickets();
        java.util.Set<UUID> userIds = new java.util.HashSet<>();
        for (DoubtTicketEntity t : tickets) {
            userIds.add(t.getAuthorId());
            if (t.getHelperId() != null) userIds.add(t.getHelperId());
        }
        Map<UUID, String> names = new java.util.HashMap<>();
        if (!userIds.isEmpty()) {
            userRepo.findAllById(userIds).forEach(u -> names.put(u.getId(), u.getDisplayName()));
        }
        return tickets.stream().map(t -> toTicketView(t, names)).toList();
    }

    @Transactional(readOnly = true)
    public DoubtTicketView getTicketView(DoubtTicketEntity ticket) {
        Map<UUID, String> names = new java.util.HashMap<>();
        names.put(ticket.getAuthorId(), resolveName(ticket.getAuthorId()));
        if (ticket.getHelperId() != null) {
            names.put(ticket.getHelperId(), resolveName(ticket.getHelperId()));
        }
        return toTicketView(ticket, names);
    }

    private DoubtTicketView toTicketView(DoubtTicketEntity ticket, Map<UUID, String> names) {
        List<DoubtMessageView> messages = messageRepo.findByTicketIdOrderByCreatedAtAsc(ticket.getId()).stream()
                .map(m -> new DoubtMessageView(
                        m.getId(),
                        m.getSenderId(),
                        names.computeIfAbsent(m.getSenderId(), this::resolveName),
                        m.getBody(),
                        m.getCreatedAt()
                ))
                .toList();
        return new DoubtTicketView(
                ticket.getId(),
                ticket.getAuthorId(),
                names.getOrDefault(ticket.getAuthorId(), "Learner"),
                ticket.getHelperId(),
                ticket.getBoothId(),
                ticket.getSubject(),
                ticket.getTitle(),
                ticket.getDescription(),
                ticket.getStatus(),
                ticket.getCreatedAt(),
                messages
        );
    }

    private String resolveName(UUID userId) {
        return userRepo.findById(userId).map(u -> u.getDisplayName()).orElse("Learner");
    }

    public record DoubtMessageView(
            UUID id,
            UUID senderId,
            String senderName,
            String body,
            Instant createdAt
    ) {}

    public record DoubtTicketView(
            UUID id,
            UUID authorId,
            String authorName,
            UUID helperId,
            String boothId,
            String subject,
            String title,
            String description,
            DoubtStatus status,
            Instant createdAt,
            List<DoubtMessageView> messages
    ) {}
}

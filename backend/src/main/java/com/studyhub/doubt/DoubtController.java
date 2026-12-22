package com.studyhub.doubt;

import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.List;
import java.util.UUID;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/doubts")
public class DoubtController {

    private final DoubtService doubtService;
    private final SimpMessagingTemplate messaging;

    public DoubtController(DoubtService doubtService, SimpMessagingTemplate messaging) {
        this.doubtService = doubtService;
        this.messaging = messaging;
    }

    @GetMapping
    public List<DoubtTicketEntity> listOpen() {
        return doubtService.listOpenTickets();
    }

    @PostMapping
    public DoubtTicketEntity create(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody CreateDoubtRequest request
    ) {
        DoubtTicketEntity created = doubtService.createTicket(
                principal.userId(),
                request.boothId(),
                request.subject(),
                request.title(),
                request.description(),
                request.attachmentUrl()
        );
        messaging.convertAndSend("/topic/doubts", created);
        return created;
    }

    @PostMapping("/{ticketId}/claim")
    public DoubtTicketEntity claim(
            @PathVariable UUID ticketId,
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        DoubtTicketEntity claimed = doubtService.claimTicket(ticketId, principal.userId());
        messaging.convertAndSend("/topic/doubts", claimed);
        return claimed;
    }

    @PostMapping("/{ticketId}/resolve")
    public DoubtTicketEntity resolve(
            @PathVariable UUID ticketId,
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        DoubtTicketEntity resolved = doubtService.resolveTicket(ticketId, principal.userId());
        messaging.convertAndSend("/topic/doubts", resolved);
        return resolved;
    }

    @GetMapping("/{ticketId}/messages")
    public List<DoubtMessageEntity> messages(@PathVariable UUID ticketId) {
        return doubtService.getMessages(ticketId);
    }

    @PostMapping("/{ticketId}/messages")
    public DoubtMessageEntity postMessage(
            @PathVariable UUID ticketId,
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody PostMessageRequest request
    ) {
        DoubtMessageEntity msg = doubtService.postMessage(ticketId, principal.userId(), request.body());
        messaging.convertAndSend("/topic/doubts." + ticketId + ".chat", msg);
        return msg;
    }

    @GetMapping("/whiteboard/{roomKey}")
    public List<WhiteboardStrokeEntity> getWhiteboard(@PathVariable String roomKey) {
        return doubtService.getStrokes(roomKey);
    }

    public record CreateDoubtRequest(
            @NotBlank String boothId,
            @NotBlank String subject,
            @NotBlank String title,
            @NotBlank String description,
            String attachmentUrl
    ) {}

    public record PostMessageRequest(@NotBlank String body) {}
}

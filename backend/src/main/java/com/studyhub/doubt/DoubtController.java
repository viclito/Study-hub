package com.studyhub.doubt;

import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import com.studyhub.doubt.DoubtService.DoubtTicketView;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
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
    public List<DoubtTicketView> listOpen() {
        return doubtService.listOpenTicketViews();
    }

    @PostMapping
    public DoubtTicketView create(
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
        DoubtTicketView view = doubtService.getTicketView(created);
        messaging.convertAndSend("/topic/doubts", view);
        return view;
    }

    @PostMapping("/{ticketId}/claim")
    public DoubtTicketView claim(
            @PathVariable UUID ticketId,
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        DoubtTicketEntity claimed = doubtService.claimTicket(ticketId, principal.userId());
        DoubtTicketView view = doubtService.getTicketView(claimed);
        messaging.convertAndSend("/topic/doubts", view);
        return view;
    }

    @PostMapping("/{ticketId}/resolve")
    public DoubtTicketView resolve(
            @PathVariable UUID ticketId,
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        DoubtTicketEntity resolved = doubtService.resolveTicket(ticketId, principal.userId());
        DoubtTicketView view = doubtService.getTicketView(resolved);
        messaging.convertAndSend("/topic/doubts", view);
        return view;
    }

    @GetMapping("/{ticketId}/messages")
    public List<DoubtMessageEntity> messages(@PathVariable UUID ticketId) {
        return doubtService.getMessages(ticketId);
    }

    @PostMapping("/{ticketId}/messages")
    public DoubtTicketView postMessage(
            @PathVariable UUID ticketId,
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody PostMessageRequest request
    ) {
        doubtService.postMessage(ticketId, principal.userId(), request.body());
        DoubtTicketView view = doubtService.listOpenTicketViews().stream()
                .filter(t -> t.id().equals(ticketId))
                .findFirst()
                .orElse(null);
        if (view != null) {
            messaging.convertAndSend("/topic/doubts", view);
        }
        return view;
    }

    @GetMapping("/whiteboard/{roomKey}")
    public List<WhiteboardStrokeEntity> getWhiteboard(@PathVariable String roomKey) {
        return doubtService.getStrokes(roomKey);
    }

    @DeleteMapping("/whiteboard/{roomKey}")
    public Map<String, Object> clearWhiteboard(@PathVariable String roomKey) {
        doubtService.clearStrokes(roomKey);
        messaging.convertAndSend("/topic/whiteboard." + roomKey, Map.of("clear", true, "roomKey", roomKey));
        return Map.of("cleared", true);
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

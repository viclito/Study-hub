package com.studyhub.focus;

import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import com.studyhub.focus.FocusStateService.FocusAnalyticsSummary;
import com.studyhub.presence.PresenceStore;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/focus")
public class FocusController {

    private final FocusStateService focusService;
    private final PresenceStore presenceStore;

    public FocusController(FocusStateService focusService, PresenceStore presenceStore) {
        this.focusService = focusService;
        this.presenceStore = presenceStore;
    }

    @PostMapping("/start")
    public FocusSessionEntity start(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody StartFocusRequest request
    ) {
        return focusService.startSession(
                principal.userId(),
                request.goalTitle(),
                request.zone(),
                request.seatId()
        );
    }

    @PostMapping("/zone")
    public FocusSessionEntity changeZone(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody ZoneChangeRequest request
    ) {
        return focusService.transitionZone(principal.userId(), request.zone(), request.seatId());
    }

    @PostMapping("/heartbeat")
    public ResponseEntity<Void> heartbeat(@AuthenticationPrincipal AuthenticatedUser principal) {
        focusService.recordHeartbeat(principal.userId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/end")
    public FocusSessionEntity end(@AuthenticationPrincipal AuthenticatedUser principal) {
        return focusService.endSession(principal.userId());
    }

    @GetMapping("/active")
    public ResponseEntity<FocusSessionEntity> active(@AuthenticationPrincipal AuthenticatedUser principal) {
        return focusService.getActiveSession(principal.userId())
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping("/seats")
    public Map<String, UUID> occupiedSeats() {
        return presenceStore.getAllOccupiedSeats();
    }

    @GetMapping("/analytics")
    public FocusAnalyticsSummary analytics(@AuthenticationPrincipal AuthenticatedUser principal) {
        return focusService.getAnalytics(principal.userId());
    }

    public record StartFocusRequest(String goalTitle, @NotNull ZoneType zone, String seatId) {}

    public record ZoneChangeRequest(@NotNull ZoneType zone, String seatId) {}
}

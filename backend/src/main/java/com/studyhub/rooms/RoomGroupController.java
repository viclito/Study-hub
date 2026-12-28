package com.studyhub.rooms;

import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import com.studyhub.rooms.RoomGroupService.RoomGroupView;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/rooms")
public class RoomGroupController {

    private final RoomGroupService roomService;
    private final SimpMessagingTemplate messaging;

    public RoomGroupController(RoomGroupService roomService, SimpMessagingTemplate messaging) {
        this.roomService = roomService;
        this.messaging = messaging;
    }

    @GetMapping
    public List<RoomGroupView> list(
            @RequestParam(required = false) RoomGroupKind kind,
            @RequestParam(required = false) String hallId,
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return roomService.listOpenGroups(kind, hallId, principal == null ? null : principal.userId());
    }

    @PostMapping
    public RoomGroupView create(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody CreateRoomRequest request
    ) {
        RoomGroupView created = roomService.createGroup(
                principal.userId(),
                request.kind(),
                request.title(),
                request.areaId(),
                request.maxMembers(),
                request.hallId(),
                Boolean.TRUE.equals(request.officialRoom())
        );
        broadcastRoom(created);
        return created;
    }

    @PostMapping("/join-by-code")
    public RoomGroupView joinByCode(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody JoinByCodeRequest request
    ) {
        RoomGroupView updated = roomService.joinByCode(principal.userId(), request.codeOrTitle(), request.hallId());
        broadcastRoom(updated);
        return updated;
    }

    @PostMapping("/{groupId}/request")
    public RoomGroupView requestJoin(
            @PathVariable UUID groupId,
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        RoomGroupView updated = roomService.requestJoin(groupId, principal.userId());
        broadcastRoom(updated);
        return updated;
    }

    @PostMapping("/{groupId}/share")
    public RoomGroupView shareInvite(
            @PathVariable UUID groupId,
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody ShareInviteRequest request
    ) {
        RoomGroupView updated = roomService.shareInvite(groupId, principal.userId(), request.recipientName());
        broadcastRoom(updated);
        return updated;
    }

    @PostMapping("/{groupId}/requests/{targetUserId}/decide")
    public RoomGroupView decide(
            @PathVariable UUID groupId,
            @PathVariable UUID targetUserId,
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestBody DecideRequest request
    ) {
        RoomGroupView updated = roomService.decideRequest(
                groupId,
                principal.userId(),
                targetUserId,
                request.approve(),
                request.extendIfFull()
        );
        broadcastRoom(updated);
        return updated;
    }

    @PatchMapping("/{groupId}/capacity")
    public RoomGroupView extendCapacity(
            @PathVariable UUID groupId,
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestBody CapacityRequest request
    ) {
        RoomGroupView updated = roomService.extendCapacity(groupId, principal.userId(), request.maxMembers());
        broadcastRoom(updated);
        return updated;
    }

    @PatchMapping("/{groupId}/voice")
    public RoomGroupView updateVoiceControls(
            @PathVariable UUID groupId,
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestBody VoiceControlRequest request
    ) {
        RoomGroupView updated = roomService.updateVoiceControls(
                groupId,
                principal.userId(),
                request.muteAll(),
                request.toggleSpeakerName()
        );
        broadcastRoom(updated);
        return updated;
    }

    @PostMapping("/{groupId}/messages")
    public RoomGroupView postMessage(
            @PathVariable UUID groupId,
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody RoomMessageRequest request
    ) {
        RoomGroupView updated = roomService.postMessage(groupId, principal.userId(), request.body());
        broadcastRoom(updated);
        return updated;
    }

    @PostMapping("/{groupId}/leave")
    public RoomGroupView leave(
            @PathVariable UUID groupId,
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        RoomGroupView updated = roomService.leaveGroup(groupId, principal.userId());
        broadcastRoom(updated);
        return updated;
    }

    @PostMapping("/{groupId}/close")
    public RoomGroupView close(
            @PathVariable UUID groupId,
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        RoomGroupView closed = roomService.closeGroup(groupId, principal.userId());
        broadcastRoom(closed);
        return closed;
    }

    private void broadcastRoom(RoomGroupView view) {
        messaging.convertAndSend("/topic/rooms." + view.roomKind().name(), view);
    }

    public record CreateRoomRequest(
            @NotNull RoomGroupKind kind,
            String title,
            String areaId,
            int maxMembers,
            String hallId,
            Boolean officialRoom
    ) {}

    public record JoinByCodeRequest(@NotBlank String codeOrTitle, String hallId) {}

    public record ShareInviteRequest(@NotBlank String recipientName) {}

    public record DecideRequest(boolean approve, boolean extendIfFull) {}

    public record CapacityRequest(int maxMembers) {}

    public record VoiceControlRequest(Boolean muteAll, String toggleSpeakerName) {}

    public record RoomMessageRequest(@NotBlank String body) {}
}

package com.studyhub.rooms;

import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import com.studyhub.rooms.RoomGroupService.RoomGroupView;
import jakarta.validation.Valid;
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
    public List<RoomGroupView> list(@RequestParam RoomGroupKind kind) {
        return roomService.listOpenGroups(kind);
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
                request.maxMembers()
        );
        messaging.convertAndSend("/topic/rooms." + created.roomKind().name(), created);
        return created;
    }

    @PostMapping("/{groupId}/request")
    public RoomGroupView requestJoin(
            @PathVariable UUID groupId,
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        RoomGroupView updated = roomService.requestJoin(groupId, principal.userId());
        messaging.convertAndSend("/topic/rooms." + updated.roomKind().name(), updated);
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
        messaging.convertAndSend("/topic/rooms." + updated.roomKind().name(), updated);
        return updated;
    }

    @PatchMapping("/{groupId}/capacity")
    public RoomGroupView extendCapacity(
            @PathVariable UUID groupId,
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestBody CapacityRequest request
    ) {
        RoomGroupView updated = roomService.extendCapacity(groupId, principal.userId(), request.maxMembers());
        messaging.convertAndSend("/topic/rooms." + updated.roomKind().name(), updated);
        return updated;
    }

    @PostMapping("/{groupId}/close")
    public RoomGroupView close(
            @PathVariable UUID groupId,
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        RoomGroupView closed = roomService.closeGroup(groupId, principal.userId());
        messaging.convertAndSend("/topic/rooms." + closed.roomKind().name(), closed);
        return closed;
    }

    public record CreateRoomRequest(
            @NotNull RoomGroupKind kind,
            String title,
            String areaId,
            int maxMembers
    ) {}

    public record DecideRequest(boolean approve, boolean extendIfFull) {}

    public record CapacityRequest(int maxMembers) {}
}

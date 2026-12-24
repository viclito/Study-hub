package com.studyhub.doubt;

import com.studyhub.auth.UserEntity;
import com.studyhub.auth.UserRepository;
import com.studyhub.auth.UserRole;
import com.studyhub.focus.ZoneType;
import com.studyhub.hall.StudyHallEntity;
import com.studyhub.hall.StudyHallRepository;
import com.studyhub.push.FirebasePushService;
import java.security.Principal;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

@Controller
public class WorldWebSocketController {

    private final SimpMessagingTemplate messaging;
    private final DoubtService doubtService;
    private final UserRepository userRepository;
    private final StudyHallRepository hallRepository;
    private final FirebasePushService firebasePushService;

    public WorldWebSocketController(
            SimpMessagingTemplate messaging,
            DoubtService doubtService,
            UserRepository userRepository,
            StudyHallRepository hallRepository,
            FirebasePushService firebasePushService
    ) {
        this.messaging = messaging;
        this.doubtService = doubtService;
        this.userRepository = userRepository;
        this.hallRepository = hallRepository;
        this.firebasePushService = firebasePushService;
    }

    /**
     * Broadcasts avatar position/facing/state updates to all connected clients at up to 10 Hz.
     */
    @MessageMapping("/world.move")
    public void handleMove(@Payload AvatarMovePayload payload, Principal principal) {
        UUID userId = UUID.fromString(principal.getName());
        var broadcast = new AvatarStateBroadcast(
                userId,
                payload.displayName(),
                payload.x(),
                payload.y(),
                payload.yaw() == null ? 0.0 : payload.yaw(),
                payload.zone(),
                payload.seatId(),
                payload.state(),
                payload.avatarConfig(),
                payload.hallId()
        );
        messaging.convertAndSend("/topic/world.avatars", broadcast);
    }

    /**
     * Broadcasts a lecturer notification to every student currently inside that specific lobby.
     */
    @MessageMapping("/lobby.{hallId}.notify")
    public void handleLobbyNotify(
            @DestinationVariable String hallId,
            @Payload LobbyNotifyPayload payload,
            Principal principal
    ) {
        UUID senderId = UUID.fromString(principal.getName());
        UserEntity sender = requireLobbyLecturer(senderId, hallId);
        if (sender == null) return;
        String cleanMsg = payload.message() == null ? "" : payload.message().trim();
        if (cleanMsg.isEmpty()) return;
        String senderName = (payload.senderName() != null && !payload.senderName().isBlank())
                ? payload.senderName().trim()
                : sender.getDisplayName();

        LobbyAlertEvent event = new LobbyAlertEvent(
                UUID.randomUUID().toString(),
                hallId,
                "ANNOUNCEMENT",
                senderId.toString(),
                senderName,
                null,
                null,
                cleanMsg,
                Instant.now().toEpochMilli()
        );
        messaging.convertAndSend("/topic/lobby." + hallId + ".alerts", event);
    }

    /**
     * Pinpoints a specific student inside the lecturer's lobby and calls them to come speak.
     */
    @MessageMapping("/lobby.{hallId}.call")
    public void handleLobbyCallStudent(
            @DestinationVariable String hallId,
            @Payload LobbyCallPayload payload,
            Principal principal
    ) {
        UUID senderId = UUID.fromString(principal.getName());
        UserEntity sender = requireLobbyLecturer(senderId, hallId);
        if (sender == null) return;
        if ((payload.targetUserId() == null || payload.targetUserId().isBlank())
                && (payload.targetName() == null || payload.targetName().isBlank())) {
            return;
        }
        String senderName = (payload.senderName() != null && !payload.senderName().isBlank())
                ? payload.senderName().trim()
                : sender.getDisplayName();
        String msg = (payload.message() != null && !payload.message().isBlank())
                ? payload.message().trim()
                : "Please come to the lobby and speak.";

        LobbyAlertEvent event = new LobbyAlertEvent(
                UUID.randomUUID().toString(),
                hallId,
                "CALL_STUDENT",
                senderId.toString(),
                senderName,
                payload.targetUserId(),
                payload.targetName(),
                msg,
                Instant.now().toEpochMilli()
        );
        messaging.convertAndSend("/topic/lobby." + hallId + ".alerts", event);
        if (payload.targetUserId() != null && !payload.targetUserId().isBlank()) {
            try {
                UUID targetUuid = UUID.fromString(payload.targetUserId().trim());
                firebasePushService.sendToUser(
                        targetUuid,
                        "CALL_STUDENT",
                        "Lecturer " + senderName + " is calling you",
                        msg,
                        true,
                        Map.of("hallId", hallId, "senderName", senderName)
                );
            } catch (IllegalArgumentException ignored) {
                // Non-UUID target ID
            }
        }
    }

    /**
     * Persists and fans out real-time whiteboard strokes for doubt booths or meeting rooms.
     */
    @MessageMapping("/whiteboard.{roomKey}")
    public void handleWhiteboardStroke(
            @DestinationVariable String roomKey,
            @Payload Map<String, Object> strokePayload,
            Principal principal
    ) {
        UUID authorId = UUID.fromString(principal.getName());
        WhiteboardStrokeEntity saved = doubtService.appendStroke(roomKey, authorId, strokePayload);
        messaging.convertAndSend("/topic/whiteboard." + roomKey, saved);
    }

    private UserEntity requireLobbyLecturer(UUID senderId, String hallId) {
        UserEntity user = userRepository.findById(senderId).orElse(null);
        if (user == null || user.getRole() != UserRole.STAFF) {
            return null;
        }
        try {
            UUID hallUuid = UUID.fromString(hallId);
            Optional<StudyHallEntity> maybeHall = hallRepository.findById(hallUuid);
            if (maybeHall.isPresent() && !senderId.equals(maybeHall.get().getCreatedBy())) {
                return null;
            }
        } catch (IllegalArgumentException ignored) {
            // Non-UUID local/client lobby id — still require STAFF role checked above
        }
        return user;
    }

    public record AvatarMovePayload(
            String displayName,
            double x,
            double y,
            Double yaw,
            ZoneType zone,
            String seatId,
            String state,
            Map<String, Object> avatarConfig,
            String hallId
    ) {}

    public record AvatarStateBroadcast(
            UUID userId,
            String displayName,
            double x,
            double y,
            double yaw,
            ZoneType zone,
            String seatId,
            String state,
            Map<String, Object> avatarConfig,
            String hallId
    ) {}

    public record LobbyNotifyPayload(
            String senderName,
            String message
    ) {}

    public record LobbyCallPayload(
            String senderName,
            String targetUserId,
            String targetName,
            String message
    ) {}

    public record LobbyAlertEvent(
            String id,
            String hallId,
            String type,
            String senderId,
            String senderName,
            String targetUserId,
            String targetName,
            String message,
            long timestamp
    ) {}
}

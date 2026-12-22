package com.studyhub.doubt;

import com.studyhub.focus.ZoneType;
import java.security.Principal;
import java.util.Map;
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

    public WorldWebSocketController(SimpMessagingTemplate messaging, DoubtService doubtService) {
        this.messaging = messaging;
        this.doubtService = doubtService;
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
                payload.avatarConfig()
        );
        messaging.convertAndSend("/topic/world.avatars", broadcast);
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

    public record AvatarMovePayload(
            String displayName,
            double x,
            double y,
            Double yaw,
            ZoneType zone,
            String seatId,
            String state,
            Map<String, Object> avatarConfig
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
            Map<String, Object> avatarConfig
    ) {}
}

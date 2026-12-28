package com.studyhub.voice;

import com.studyhub.auth.UserEntity;
import com.studyhub.auth.UserRepository;
import java.security.Principal;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

/**
 * Lightweight STOMP signaling controller for peer-to-peer WebRTC audio/video/screen
 * across Co-Study groups, Private Meetings, Doubt Booths, Lecturer Room, and Friend Calls.
 */
@Controller
public class RtcWebSocketController {

    private final SimpMessagingTemplate messaging;
    private final UserRepository userRepository;

    public RtcWebSocketController(SimpMessagingTemplate messaging, UserRepository userRepository) {
        this.messaging = messaging;
        this.userRepository = userRepository;
    }

    @MessageMapping("/rtc.room.{roomKey}.presence")
    public void handlePresence(
            @DestinationVariable String roomKey,
            @Payload RtcPresencePayload payload,
            Principal principal
    ) {
        if (roomKey == null || roomKey.isBlank() || payload == null || payload.type() == null) {
            return;
        }
        UUID userId = UUID.fromString(principal.getName());
        String displayName = (payload.displayName() != null && !payload.displayName().isBlank())
                ? payload.displayName().trim()
                : userRepository.findById(userId).map(UserEntity::getDisplayName).orElse("Learner");

        var event = new RtcPresenceEvent(
                payload.type().trim().toUpperCase(),
                roomKey,
                userId.toString(),
                displayName,
                Boolean.TRUE.equals(payload.micOn()),
                Boolean.TRUE.equals(payload.camOn()),
                Boolean.TRUE.equals(payload.screenOn()),
                Instant.now().toEpochMilli()
        );
        messaging.convertAndSend("/topic/rtc.room." + roomKey, event);
    }

    @MessageMapping("/rtc.signal")
    public void handleSignal(@Payload RtcSignalPayload payload, Principal principal) {
        if (payload == null
                || payload.targetUserId() == null
                || payload.targetUserId().isBlank()
                || payload.roomKey() == null
                || payload.roomKey().isBlank()
                || payload.type() == null) {
            return;
        }
        String fromUserId = principal.getName();
        String fromName = (payload.fromName() != null && !payload.fromName().isBlank())
                ? payload.fromName().trim()
                : "Learner";

        var forwarded = new RtcSignalEvent(
                payload.type().trim().toUpperCase(),
                payload.roomKey(),
                fromUserId,
                fromName,
                payload.targetUserId().trim(),
                payload.sdp(),
                payload.candidate(),
                Instant.now().toEpochMilli()
        );
        messaging.convertAndSend("/topic/user." + payload.targetUserId().trim() + ".rtc", forwarded);
    }

    public record RtcPresencePayload(
            String type,
            String displayName,
            Boolean micOn,
            Boolean camOn,
            Boolean screenOn
    ) {}

    public record RtcPresenceEvent(
            String type,
            String roomKey,
            String userId,
            String displayName,
            boolean micOn,
            boolean camOn,
            boolean screenOn,
            long timestamp
    ) {}

    public record RtcSignalPayload(
            String type,
            String roomKey,
            String targetUserId,
            String fromName,
            Map<String, Object> sdp,
            Map<String, Object> candidate
    ) {}

    public record RtcSignalEvent(
            String type,
            String roomKey,
            String fromUserId,
            String fromName,
            String targetUserId,
            Map<String, Object> sdp,
            Map<String, Object> candidate,
            long timestamp
    ) {}
}

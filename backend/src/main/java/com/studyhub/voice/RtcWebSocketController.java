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

    private static final java.util.Set<String> PRESENCE_TYPES =
            java.util.Set.of("JOIN", "LEAVE", "MEDIA_STATE");
    private static final java.util.Set<String> SIGNAL_TYPES =
            java.util.Set.of("OFFER", "ANSWER", "ICE");
    private static final java.util.regex.Pattern ROOM_KEY_PATTERN =
            java.util.regex.Pattern.compile("^[A-Za-z0-9._:-]{1,120}$");

    @MessageMapping("/rtc.room.{roomKey}.presence")
    public void handlePresence(
            @DestinationVariable String roomKey,
            @Payload RtcPresencePayload payload,
            Principal principal
    ) {
        if (principal == null || roomKey == null || !ROOM_KEY_PATTERN.matcher(roomKey).matches()
                || payload == null || payload.type() == null) {
            return;
        }
        String type = payload.type().trim().toUpperCase();
        if (!PRESENCE_TYPES.contains(type)) return;

        UUID userId;
        try {
            userId = UUID.fromString(principal.getName());
        } catch (IllegalArgumentException ex) {
            return;
        }
        String displayName = userRepository.findById(userId)
                .map(UserEntity::getDisplayName)
                .filter(n -> n != null && !n.isBlank())
                .orElse("Learner");

        var event = new RtcPresenceEvent(
                type,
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
        if (principal == null
                || payload == null
                || payload.targetUserId() == null
                || payload.roomKey() == null
                || !ROOM_KEY_PATTERN.matcher(payload.roomKey()).matches()
                || payload.type() == null) {
            return;
        }
        String type = payload.type().trim().toUpperCase();
        if (!SIGNAL_TYPES.contains(type)) return;

        UUID fromUserUuid;
        UUID targetUuid;
        try {
            fromUserUuid = UUID.fromString(principal.getName());
            targetUuid = UUID.fromString(payload.targetUserId().trim());
        } catch (IllegalArgumentException ex) {
            return;
        }
        if (fromUserUuid.equals(targetUuid)) return;

        String fromName = userRepository.findById(fromUserUuid)
                .map(UserEntity::getDisplayName)
                .filter(n -> n != null && !n.isBlank())
                .orElse("Learner");

        var forwarded = new RtcSignalEvent(
                type,
                payload.roomKey(),
                fromUserUuid.toString(),
                fromName,
                targetUuid.toString(),
                payload.sdp(),
                payload.candidate(),
                Instant.now().toEpochMilli()
        );
        messaging.convertAndSend("/topic/user." + targetUuid + ".rtc", forwarded);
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

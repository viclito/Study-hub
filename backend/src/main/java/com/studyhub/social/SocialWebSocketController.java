package com.studyhub.social;

import com.studyhub.auth.UserEntity;
import com.studyhub.auth.UserRepository;
import com.studyhub.push.FirebasePushService;
import java.security.Principal;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Controller;

@Controller
public class SocialWebSocketController {

    private final FriendshipRepository friendshipRepository;
    private final UserRepository userRepository;
    private final SocialService socialService;
    private final FirebasePushService firebasePushService;

    public SocialWebSocketController(
            FriendshipRepository friendshipRepository,
            UserRepository userRepository,
            SocialService socialService,
            FirebasePushService firebasePushService
    ) {
        this.friendshipRepository = friendshipRepository;
        this.userRepository = userRepository;
        this.socialService = socialService;
        this.firebasePushService = firebasePushService;
    }

    public record FriendCallPayload(
            String callId,
            UUID targetUserId,
            String callerName,
            String lobbyId,
            String lobbyName,
            String message
    ) {}

    public record FriendCallRingEvent(
            String callId,
            UUID callerId,
            String callerName,
            String lobbyId,
            String lobbyName,
            String message,
            long timestamp
    ) {}

    public record FriendCallResponsePayload(
            String callId,
            UUID targetUserId,
            String responderName,
            String status // ACCEPTED | DECLINED | CANCELLED | MISSED
    ) {}

    public record FriendCallResponseEvent(
            String callId,
            UUID responderId,
            String responderName,
            String status,
            long timestamp
    ) {}

    private static final java.util.Set<String> CALL_STATUSES =
            java.util.Set.of("ACCEPTED", "DECLINED", "CANCELLED", "MISSED");

    @MessageMapping("/social.call")
    public void handleFriendCall(@Payload FriendCallPayload payload, Principal principal) {
        if (principal == null || payload == null || payload.targetUserId() == null) return;
        UUID callerId = UUID.fromString(principal.getName());
        String callId = (payload.callId() != null && !payload.callId().isBlank())
                ? payload.callId().trim()
                : UUID.randomUUID().toString();
        UserEntity caller = userRepository.findById(callerId).orElse(null);
        String callerName = (caller != null && caller.getDisplayName() != null && !caller.getDisplayName().isBlank())
                ? caller.getDisplayName()
                : "Your friend";

        if (!friendshipRepository.areFriends(callerId, payload.targetUserId())
                || !userRepository.existsById(payload.targetUserId())) {
            socialService.pushToUser(
                    callerId,
                    "CALL_RESPONSE",
                    new FriendCallResponseEvent(
                            callId,
                            payload.targetUserId(),
                            "User",
                            "DECLINED",
                            Instant.now().toEpochMilli()
                    )
            );
            return;
        }
        String msg = (payload.message() != null && !payload.message().isBlank())
                ? payload.message().trim()
                : "Come join me in bervic Study Center!";

        socialService.pushToUser(
                payload.targetUserId(),
                "CALL_RING",
                new FriendCallRingEvent(
                        callId,
                        callerId,
                        callerName,
                        payload.lobbyId(),
                        payload.lobbyName(),
                        msg,
                        Instant.now().toEpochMilli()
                )
        );
        firebasePushService.sendToUser(
                payload.targetUserId(),
                "CALL_RING",
                callerName + " is calling you!",
                payload.lobbyName() != null && !payload.lobbyName().isBlank()
                        ? "Tap to join " + payload.lobbyName()
                        : msg,
                true,
                Map.of(
                        "callId", callId,
                        "callerId", callerId.toString(),
                        "callerName", callerName,
                        "lobbyId", payload.lobbyId() == null ? "" : payload.lobbyId(),
                        "lobbyName", payload.lobbyName() == null ? "" : payload.lobbyName()
                )
        );
    }

    @MessageMapping("/social.call.respond")
    public void handleFriendCallRespond(@Payload FriendCallResponsePayload payload, Principal principal) {
        if (principal == null || payload == null || payload.targetUserId() == null || payload.callId() == null) return;
        UUID responderId = UUID.fromString(principal.getName());
        if (!friendshipRepository.areFriends(responderId, payload.targetUserId())) {
            return;
        }
        String status = payload.status() == null ? "DECLINED" : payload.status().trim().toUpperCase();
        if (!CALL_STATUSES.contains(status)) {
            return;
        }
        UserEntity responder = userRepository.findById(responderId).orElse(null);
        String responderName = (responder != null && responder.getDisplayName() != null && !responder.getDisplayName().isBlank())
                ? responder.getDisplayName()
                : "Friend";

        socialService.pushToUser(
                payload.targetUserId(),
                "CALL_RESPONSE",
                new FriendCallResponseEvent(
                        payload.callId().trim(),
                        responderId,
                        responderName,
                        status,
                        Instant.now().toEpochMilli()
                )
        );
        if ("CANCELLED".equals(status) || "MISSED".equals(status) || "DECLINED".equals(status)) {
            firebasePushService.sendToUser(
                    payload.targetUserId(),
                    "CALL_CANCELLED",
                    "Call ended",
                    responderName + " ended the call",
                    true,
                    Map.of("callId", payload.callId().trim())
            );
        }
    }
}

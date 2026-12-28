package com.studyhub.social;

import com.studyhub.auth.UserEntity;
import com.studyhub.auth.UserRepository;
import com.studyhub.push.FirebasePushService;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SocialService {

    private final UserRepository userRepository;
    private final FriendRequestRepository requestRepository;
    private final FriendshipRepository friendshipRepository;
    private final DirectMessageRepository messageRepository;
    private final SimpMessagingTemplate messaging;
    private final FirebasePushService firebasePushService;

    public SocialService(
            UserRepository userRepository,
            FriendRequestRepository requestRepository,
            FriendshipRepository friendshipRepository,
            DirectMessageRepository messageRepository,
            SimpMessagingTemplate messaging,
            FirebasePushService firebasePushService
    ) {
        this.userRepository = userRepository;
        this.requestRepository = requestRepository;
        this.friendshipRepository = friendshipRepository;
        this.messageRepository = messageRepository;
        this.messaging = messaging;
        this.firebasePushService = firebasePushService;
    }

    public record UserSearchDto(
            UUID userId,
            String displayName,
            String username,
            String email,
            String avatarUrl,
            String relationStatus, // NONE | FRIEND | PENDING_SENT | PENDING_RECEIVED
            UUID requestId
    ) {}

    public record FriendDto(
            UUID userId,
            String displayName,
            String username,
            String email,
            String avatarUrl,
            String lastMessage,
            Long lastMessageAt,
            long unreadCount
    ) {}

    public record FriendRequestDto(
            UUID requestId,
            UUID senderId,
            String senderName,
            String senderUsername,
            UUID receiverId,
            String receiverName,
            String receiverUsername,
            String status,
            long createdAt
    ) {}

    public record RequestsBundleDto(
            List<FriendRequestDto> incoming,
            List<FriendRequestDto> outgoing
    ) {}

    public record DirectMessageDto(
            UUID id,
            UUID senderId,
            UUID receiverId,
            String body,
            long createdAt,
            Long readAt
    ) {
        static DirectMessageDto from(DirectMessageEntity m) {
            return new DirectMessageDto(
                    m.getId(),
                    m.getSenderId(),
                    m.getReceiverId(),
                    m.getBody(),
                    m.getCreatedAt().toEpochMilli(),
                    m.getReadAt() == null ? null : m.getReadAt().toEpochMilli()
            );
        }
    }

    public record UnreadSummaryDto(
            long unreadMessages,
            long pendingRequests
    ) {}

    public record SocialEvent(
            String type, // FRIEND_REQUEST | FRIEND_UPDATED | DIRECT_MESSAGE | CALL_RING | CALL_RESPONSE
            Object payload,
            long timestamp
    ) {}

    public List<UserSearchDto> searchUsers(UUID meId, String query) {
        String clean = query == null ? "" : query.trim();
        if (clean.length() < 2) return List.of();

        List<UserEntity> found = userRepository.searchUsers(meId, clean, PageRequest.of(0, 15));
        List<FriendRequestEntity> incoming = requestRepository.findByReceiverIdAndStatusOrderByCreatedAtDesc(meId, "PENDING");
        List<FriendRequestEntity> outgoing = requestRepository.findBySenderIdAndStatusOrderByCreatedAtDesc(meId, "PENDING");

        Map<UUID, UUID> incomingMap = new HashMap<>();
        for (FriendRequestEntity r : incoming) incomingMap.put(r.getSenderId(), r.getId());
        Map<UUID, UUID> outgoingMap = new HashMap<>();
        for (FriendRequestEntity r : outgoing) outgoingMap.put(r.getReceiverId(), r.getId());

        List<UserSearchDto> out = new ArrayList<>();
        for (UserEntity u : found) {
            if (u.getEmail() != null && u.getEmail().endsWith("@studyhub.local")) continue;
            String rel = "NONE";
            UUID reqId = null;
            if (friendshipRepository.areFriends(meId, u.getId())) {
                rel = "FRIEND";
            } else if (incomingMap.containsKey(u.getId())) {
                rel = "PENDING_RECEIVED";
                reqId = incomingMap.get(u.getId());
            } else if (outgoingMap.containsKey(u.getId())) {
                rel = "PENDING_SENT";
                reqId = outgoingMap.get(u.getId());
            }
            out.add(new UserSearchDto(
                    u.getId(),
                    u.getDisplayName(),
                    u.getUsername(),
                    maskEmail(u.getEmail()),
                    u.getAvatarUrl(),
                    rel,
                    reqId
            ));
        }
        return out;
    }

    public List<FriendDto> listFriends(UUID meId) {
        List<FriendshipEntity> edges = friendshipRepository.findAllForUser(meId);
        List<FriendDto> out = new ArrayList<>();
        for (FriendshipEntity edge : edges) {
            UUID friendId = edge.otherUser(meId);
            Optional<UserEntity> maybeUser = userRepository.findById(friendId);
            if (maybeUser.isEmpty()) continue;
            UserEntity u = maybeUser.get();
            List<DirectMessageEntity> latest = messageRepository.findConversation(meId, friendId, PageRequest.of(0, 1));
            DirectMessageEntity last = latest.isEmpty() ? null : latest.get(0);
            long unread = messageRepository.countBySenderIdAndReceiverIdAndReadAtIsNull(friendId, meId);
            out.add(new FriendDto(
                    u.getId(),
                    u.getDisplayName(),
                    u.getUsername(),
                    maskEmail(u.getEmail()),
                    u.getAvatarUrl(),
                    last == null ? null : last.getBody(),
                    last == null ? null : last.getCreatedAt().toEpochMilli(),
                    unread
            ));
        }
        out.sort(Comparator.comparing(
                (FriendDto f) -> f.lastMessageAt() == null ? 0L : f.lastMessageAt()
        ).reversed().thenComparing(FriendDto::displayName, String.CASE_INSENSITIVE_ORDER));
        return out;
    }

    public RequestsBundleDto listRequests(UUID meId) {
        List<FriendRequestDto> incoming = requestRepository
                .findByReceiverIdAndStatusOrderByCreatedAtDesc(meId, "PENDING")
                .stream()
                .map(this::toRequestDto)
                .toList();
        List<FriendRequestDto> outgoing = requestRepository
                .findBySenderIdAndStatusOrderByCreatedAtDesc(meId, "PENDING")
                .stream()
                .map(this::toRequestDto)
                .toList();
        return new RequestsBundleDto(incoming, outgoing);
    }

    @Transactional
    public FriendRequestDto sendRequest(UUID senderId, UUID receiverId) {
        if (senderId.equals(receiverId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You cannot add yourself as a friend.");
        }
        userRepository.findById(receiverId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found."));

        if (friendshipRepository.areFriends(senderId, receiverId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "You are already friends.");
        }

        // If the other user already sent us a pending request, accept it immediately!
        Optional<FriendRequestEntity> reverse = requestRepository.findBySenderIdAndReceiverId(receiverId, senderId);
        if (reverse.isPresent() && "PENDING".equals(reverse.get().getStatus())) {
            return respondToRequest(senderId, reverse.get().getId(), true);
        }

        FriendRequestEntity req = requestRepository.findBySenderIdAndReceiverId(senderId, receiverId)
                .map(existing -> {
                    existing.setStatus("PENDING");
                    return requestRepository.save(existing);
                })
                .orElseGet(() -> requestRepository.save(new FriendRequestEntity(UUID.randomUUID(), senderId, receiverId)));

        FriendRequestDto dto = toRequestDto(req);
        pushToUser(receiverId, "FRIEND_REQUEST", dto);
        firebasePushService.sendToUser(
                receiverId,
                "FRIEND_REQUEST",
                "New Friend Request",
                dto.senderName() + " wants to connect on bervic Study Center.",
                false,
                Map.of("senderId", senderId.toString(), "requestId", dto.requestId().toString())
        );
        return dto;
    }

    @Transactional
    public FriendRequestDto respondToRequest(UUID actorId, UUID requestId, boolean accept) {
        FriendRequestEntity req = requestRepository.findById(requestId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Friend request not found."));
        if (!actorId.equals(req.getReceiverId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the recipient can respond to this request.");
        }
        if (!"PENDING".equals(req.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This friend request is no longer pending.");
        }
        req.setStatus(accept ? "ACCEPTED" : "DECLINED");
        req = requestRepository.save(req);

        if (accept) {
            FriendshipEntity edge = new FriendshipEntity(req.getSenderId(), req.getReceiverId());
            if (!friendshipRepository.existsById(new FriendshipId(req.getSenderId(), req.getReceiverId()))) {
                friendshipRepository.save(edge);
            }
        }

        FriendRequestDto dto = toRequestDto(req);
        pushToUser(req.getSenderId(), "FRIEND_UPDATED", dto);
        pushToUser(req.getReceiverId(), "FRIEND_UPDATED", dto);
        return dto;
    }

    @Transactional
    public void removeFriend(UUID meId, UUID friendId) {
        FriendshipId id = new FriendshipId(meId, friendId);
        if (friendshipRepository.existsById(id)) {
            friendshipRepository.deleteById(id);
        }
        requestRepository.findBySenderIdAndReceiverId(meId, friendId).ifPresent(r -> {
            if ("ACCEPTED".equals(r.getStatus())) {
                r.setStatus("DECLINED");
                requestRepository.save(r);
            }
        });
        requestRepository.findBySenderIdAndReceiverId(friendId, meId).ifPresent(r -> {
            if ("ACCEPTED".equals(r.getStatus())) {
                r.setStatus("DECLINED");
                requestRepository.save(r);
            }
        });
        Map<String, String> payload = Map.of("friendId", friendId.toString(), "actorId", meId.toString());
        pushToUser(meId, "FRIEND_UPDATED", payload);
        pushToUser(friendId, "FRIEND_UPDATED", payload);
    }

    @Transactional
    public List<DirectMessageDto> getMessages(UUID meId, UUID friendId) {
        requireFriends(meId, friendId);
        messageRepository.markConversationRead(friendId, meId, Instant.now());
        List<DirectMessageEntity> list = new ArrayList<>(
                messageRepository.findConversation(meId, friendId, PageRequest.of(0, 100))
        );
        Collections.reverse(list);
        return list.stream().map(DirectMessageDto::from).toList();
    }

    @Transactional
    public DirectMessageDto sendMessage(UUID senderId, UUID receiverId, String rawBody) {
        requireFriends(senderId, receiverId);
        String body = rawBody == null ? "" : rawBody.trim();
        if (body.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message cannot be empty.");
        }
        if (body.length() > 1500) {
            body = body.substring(0, 1500);
        }
        DirectMessageEntity saved = messageRepository.save(
                new DirectMessageEntity(UUID.randomUUID(), senderId, receiverId, body)
        );
        DirectMessageDto dto = DirectMessageDto.from(saved);
        pushToUser(receiverId, "DIRECT_MESSAGE", dto);
        pushToUser(senderId, "DIRECT_MESSAGE", dto);
        String senderName = userRepository.findById(senderId)
                .map(UserEntity::getDisplayName)
                .orElse("Friend");
        firebasePushService.sendToUser(
                receiverId,
                "DIRECT_MESSAGE",
                senderName,
                body.length() > 140 ? body.substring(0, 140) + "..." : body,
                false,
                Map.of("senderId", senderId.toString(), "messageId", saved.getId().toString())
        );
        return dto;
    }

    public UnreadSummaryDto getUnreadSummary(UUID meId) {
        return new UnreadSummaryDto(
                messageRepository.countByReceiverIdAndReadAtIsNull(meId),
                requestRepository.countByReceiverIdAndStatus(meId, "PENDING")
        );
    }

    public void pushToUser(UUID userId, String type, Object payload) {
        messaging.convertAndSend(
                "/topic/user." + userId + ".social",
                new SocialEvent(type, payload, Instant.now().toEpochMilli())
        );
    }

    private void requireFriends(UUID a, UUID b) {
        if (!friendshipRepository.areFriends(a, b)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You must be friends to message or call.");
        }
    }

    private FriendRequestDto toRequestDto(FriendRequestEntity r) {
        UserEntity sender = userRepository.findById(r.getSenderId()).orElse(null);
        UserEntity receiver = userRepository.findById(r.getReceiverId()).orElse(null);
        return new FriendRequestDto(
                r.getId(),
                r.getSenderId(),
                sender == null ? "Learner" : sender.getDisplayName(),
                sender == null ? null : sender.getUsername(),
                r.getReceiverId(),
                receiver == null ? "Learner" : receiver.getDisplayName(),
                receiver == null ? null : receiver.getUsername(),
                r.getStatus(),
                r.getCreatedAt().toEpochMilli()
        );
    }

    private String maskEmail(String email) {
        if (email == null) return "";
        int at = email.indexOf('@');
        if (at <= 1) return email;
        return email.substring(0, 2) + "***" + email.substring(at);
    }
}

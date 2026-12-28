package com.studyhub.rooms;

import com.studyhub.auth.UserEntity;
import com.studyhub.auth.UserRepository;
import com.studyhub.hall.StudyHallEntity;
import com.studyhub.hall.StudyHallRepository;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class RoomGroupService {

    private static final int MIN_CAPACITY = 2;
    private static final int MAX_CAPACITY = 30;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final RoomGroupRepository groupRepo;
    private final RoomGroupMemberRepository memberRepo;
    private final RoomGroupMessageRepository messageRepo;
    private final UserRepository userRepo;
    private final StudyHallRepository hallRepo;

    public RoomGroupService(
            RoomGroupRepository groupRepo,
            RoomGroupMemberRepository memberRepo,
            RoomGroupMessageRepository messageRepo,
            UserRepository userRepo,
            StudyHallRepository hallRepo
    ) {
        this.groupRepo = groupRepo;
        this.memberRepo = memberRepo;
        this.messageRepo = messageRepo;
        this.userRepo = userRepo;
        this.hallRepo = hallRepo;
    }

    @Transactional
    public RoomGroupView createGroup(
            UUID hostId,
            RoomGroupKind kind,
            String title,
            String areaId,
            int maxMembers
    ) {
        return createGroup(hostId, kind, title, areaId, maxMembers, "global", false);
    }

    @Transactional
    public RoomGroupView createGroup(
            UUID hostId,
            RoomGroupKind kind,
            String title,
            String areaId,
            int maxMembers,
            String hallId,
            boolean officialRoom
    ) {
        int clampedCap = Math.max(MIN_CAPACITY, Math.min(MAX_CAPACITY, maxMembers));
        Instant now = Instant.now();
        String safeTitle = (title == null || title.isBlank())
                ? (kind == RoomGroupKind.MEETING ? "Group Meeting" : "Co-Study Group")
                : title.trim();
        String safeArea = (areaId == null || areaId.isBlank())
                ? (kind == RoomGroupKind.MEETING ? "meeting-main" : "costudy-table-1")
                : areaId.trim();

        RoomGroupEntity group = new RoomGroupEntity(
                UUID.randomUUID(), kind, safeTitle, hostId, safeArea, clampedCap, now);
        group.setHallId(hallId);
        // Only STAFF users can create official staff-badged rooms
        boolean allowOfficial = officialRoom && userRepo.findById(hostId)
                .map(u -> u.getRole() == com.studyhub.auth.UserRole.STAFF)
                .orElse(false);
        group.setOfficialRoom(allowOfficial);
        if (kind == RoomGroupKind.MEETING) {
            group.setInviteCode(generateUniqueMeetingCode());
        }
        group = groupRepo.save(group);
        memberRepo.save(new RoomGroupMemberEntity(
                UUID.randomUUID(), group.getId(), hostId, "HOST", MembershipState.APPROVED, now));
        return toView(group);
    }

    @Transactional(readOnly = true)
    public List<RoomGroupView> listOpenGroups(RoomGroupKind kind) {
        return listOpenGroups(kind, null, null);
    }

    @Transactional(readOnly = true)
    public List<RoomGroupView> listOpenGroups(RoomGroupKind kind, String hallId, UUID viewerId) {
        List<RoomGroupEntity> open = (kind == null)
                ? groupRepo.findByStatusOrderByCreatedAtDesc("OPEN")
                : groupRepo.findByRoomKindAndStatusOrderByCreatedAtDesc(kind, "OPEN");

        String viewerName = viewerId == null ? "" : resolveDisplayName(viewerId).toLowerCase();
        String normalizedHall = (hallId == null || hallId.isBlank()) ? null : hallId.trim();

        return open.stream()
                .filter(g -> {
                    if (normalizedHall == null) return true;
                    if (normalizedHall.equals(g.getHallId()) || "global".equals(g.getHallId())) {
                        return true;
                    }
                    if (viewerId == null) return false;
                    if (g.getHostId().equals(viewerId)) return true;
                    if (memberRepo.findByGroupIdAndUserId(g.getId(), viewerId).isPresent()) return true;
                    return g.getSharedWith().stream().anyMatch(n -> n.equalsIgnoreCase(viewerName));
                })
                .map(this::toView)
                .toList();
    }

    @Transactional
    public RoomGroupView joinByCode(UUID userId, String codeOrTitle, String hallId) {
        if (codeOrTitle == null || codeOrTitle.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invite code is required");
        }
        String query = codeOrTitle.trim();
        Optional<RoomGroupEntity> byCode = groupRepo.findByInviteCodeIgnoreCaseAndStatus(query, "OPEN");
        RoomGroupEntity target = byCode.orElse(null);
        if (target == null) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "No active invite code matched. Ask the host to share their exact code with you."
            );
        }
        return requestJoin(target.getId(), userId);
    }

    @Transactional
    public RoomGroupView requestJoin(UUID groupId, UUID userId) {
        RoomGroupEntity group = requireOpenGroup(groupId);
        var existing = memberRepo.findByGroupIdAndUserId(groupId, userId);
        if (existing.isPresent()) {
            RoomGroupMemberEntity m = existing.get();
            if (m.getState() == MembershipState.REJECTED) {
                m.setState(MembershipState.PENDING);
                m.setDecidedAt(null);
                memberRepo.save(m);
            }
            return toView(group);
        }

        // All non-host joiners must wait for host approval before entering
        memberRepo.save(new RoomGroupMemberEntity(
                UUID.randomUUID(), groupId, userId, "MEMBER", MembershipState.PENDING, Instant.now()));
        return toView(group);
    }

    @Transactional
    public RoomGroupView shareInvite(UUID groupId, UUID actorId, String recipientName) {
        RoomGroupEntity group = requireOpenGroup(groupId);
        if (!canManageGroup(group, actorId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the host can share invites");
        }
        if (recipientName == null || recipientName.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Recipient name is required");
        }
        String clean = recipientName.trim();
        List<String> next = new ArrayList<>(group.getSharedWith());
        boolean exists = next.stream().anyMatch(n -> n.equalsIgnoreCase(clean));
        if (!exists) {
            next.add(clean);
            group.setSharedWith(next);
            group = groupRepo.save(group);
        }
        return toView(group);
    }

    @Transactional
    public RoomGroupView decideRequest(
            UUID groupId,
            UUID actorId,
            UUID targetUserId,
            boolean approve,
            boolean extendIfFull
    ) {
        RoomGroupEntity group = requireOpenGroup(groupId);
        if (!canManageGroup(group, actorId)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only the group creator/host can approve or decline requests"
            );
        }

        if (targetUserId.equals(group.getHostId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot approve or decline the host");
        }
        RoomGroupMemberEntity member = memberRepo.findByGroupIdAndUserId(groupId, targetUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Join request not found"));
        if (member.getState() != MembershipState.PENDING) {
            return toView(group);
        }

        if (approve) {
            long approvedCount = memberRepo.countByGroupIdAndState(groupId, MembershipState.APPROVED);
            if (approvedCount >= group.getMaxMembers()) {
                if (extendIfFull && group.getRoomKind() == RoomGroupKind.CO_STUDY) {
                    group.setMaxMembers(Math.min(MAX_CAPACITY, (int) approvedCount + 1));
                    groupRepo.save(group);
                } else {
                    throw new ResponseStatusException(
                            HttpStatus.CONFLICT,
                            "Room is at capacity; extend capacity to allow extra members"
                    );
                }
            }
            member.setState(MembershipState.APPROVED);
        } else {
            member.setState(MembershipState.REJECTED);
        }
        member.setDecidedAt(Instant.now());
        memberRepo.save(member);
        return toView(group);
    }

    @Transactional
    public RoomGroupView extendCapacity(UUID groupId, UUID actorId, int newMaxMembers) {
        RoomGroupEntity group = requireOpenGroup(groupId);
        if (!canManageGroup(group, actorId)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only the group host can change capacity"
            );
        }
        long approved = memberRepo.countByGroupIdAndState(groupId, MembershipState.APPROVED);
        int bounded = Math.max((int) Math.max(MIN_CAPACITY, approved), Math.min(MAX_CAPACITY, newMaxMembers));
        group.setMaxMembers(bounded);
        return toView(groupRepo.save(group));
    }

    @Transactional
    public RoomGroupView updateVoiceControls(
            UUID groupId,
            UUID actorId,
            Boolean muteAll,
            String toggleSpeakerName
    ) {
        RoomGroupEntity group = requireOpenGroup(groupId);
        if (!canManageGroup(group, actorId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the host can manage speaker controls");
        }
        if (muteAll != null) {
            group.setMuteAll(muteAll);
            if (Boolean.TRUE.equals(muteAll)) {
                group.setAllowedSpeakers(new ArrayList<>());
            } else {
                List<String> names = memberRepo.findByGroupIdOrderByRequestedAtAsc(groupId).stream()
                        .filter(m -> m.getState() == MembershipState.APPROVED)
                        .map(m -> resolveDisplayName(m.getUserId()))
                        .toList();
                group.setAllowedSpeakers(names);
            }
        }
        if (toggleSpeakerName != null && !toggleSpeakerName.isBlank()) {
            String target = toggleSpeakerName.trim();
            List<String> cur = new ArrayList<>(group.getAllowedSpeakers());
            boolean exists = cur.stream().anyMatch(n -> n.equalsIgnoreCase(target));
            if (exists) {
                cur.removeIf(n -> n.equalsIgnoreCase(target));
            } else {
                cur.add(target);
            }
            group.setAllowedSpeakers(cur);
        }
        return toView(groupRepo.save(group));
    }

    @Transactional
    public RoomGroupView postMessage(UUID groupId, UUID senderId, String body) {
        RoomGroupEntity group = requireOpenGroup(groupId);
        String clean = body == null ? "" : body.trim();
        if (clean.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message body is required");
        }
        boolean allowed = canManageGroup(group, senderId) || memberRepo.findByGroupIdAndUserId(groupId, senderId)
                .map(m -> m.getState() == MembershipState.APPROVED)
                .orElse(false);
        if (!allowed) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only approved participants can message");
        }
        String senderName = resolveDisplayName(senderId);
        messageRepo.save(new RoomGroupMessageEntity(
                UUID.randomUUID(), groupId, senderId, senderName, clean, Instant.now()));
        return toView(group);
    }

    @Transactional
    public RoomGroupView leaveGroup(UUID groupId, UUID userId) {
        RoomGroupEntity group = groupRepo.findById(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Room group not found"));
        if (!"OPEN".equals(group.getStatus())) {
            return toView(group);
        }
        if (group.getHostId().equals(userId)) {
            group.setStatus("CLOSED");
            group.setClosedAt(Instant.now());
            return toView(groupRepo.save(group));
        }
        String leavingName = resolveDisplayName(userId);
        memberRepo.findByGroupIdAndUserId(groupId, userId).ifPresent(memberRepo::delete);
        List<String> nextSpeakers = group.getAllowedSpeakers().stream()
                .filter(n -> !n.equalsIgnoreCase(leavingName))
                .toList();
        if (nextSpeakers.size() != group.getAllowedSpeakers().size()) {
            group.setAllowedSpeakers(nextSpeakers);
            group = groupRepo.save(group);
        }
        return toView(group);
    }

    @Transactional
    public RoomGroupView closeGroup(UUID groupId, UUID actorId) {
        RoomGroupEntity group = requireOpenGroup(groupId);
        if (!canManageGroup(group, actorId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the group host can close this room");
        }
        group.setStatus("CLOSED");
        group.setClosedAt(Instant.now());
        return toView(groupRepo.save(group));
    }

    private boolean canManageGroup(RoomGroupEntity group, UUID actorId) {
        if (group.getHostId().equals(actorId)) return true;
        if (group.getHallId() != null && !group.getHallId().isBlank()) {
            try {
                UUID hallUuid = UUID.fromString(group.getHallId());
                Optional<StudyHallEntity> hall = hallRepo.findById(hallUuid);
                if (hall.isPresent() && actorId.equals(hall.get().getCreatedBy())) {
                    return true;
                }
            } catch (IllegalArgumentException ignored) {
                // Non-UUID hall id
            }
        }
        return false;
    }

    private String generateUniqueMeetingCode() {
        for (int i = 0; i < 16; i++) {
            int num = 100 + RANDOM.nextInt(900);
            String candidate = "MTG-" + num;
            if (!groupRepo.existsByInviteCodeIgnoreCase(candidate)) {
                return candidate;
            }
        }
        return "MTG-" + (1000 + RANDOM.nextInt(9000));
    }

    private String resolveDisplayName(UUID userId) {
        return userRepo.findById(userId)
                .map(UserEntity::getDisplayName)
                .filter(n -> n != null && !n.isBlank())
                .orElse("Learner");
    }

    private RoomGroupEntity requireOpenGroup(UUID groupId) {
        RoomGroupEntity group = groupRepo.findById(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Room group not found"));
        if (!"OPEN".equals(group.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Room group is closed");
        }
        return group;
    }

    private RoomGroupView toView(RoomGroupEntity group) {
        List<RoomGroupMemberEntity> rawMembers = memberRepo.findByGroupIdOrderByRequestedAtAsc(group.getId());
        Map<UUID, String> names = new HashMap<>();
        List<UUID> userIds = new ArrayList<>();
        userIds.add(group.getHostId());
        for (RoomGroupMemberEntity m : rawMembers) {
            userIds.add(m.getUserId());
        }
        userRepo.findAllById(userIds).forEach(u -> names.put(u.getId(), u.getDisplayName()));

        List<MemberView> members = rawMembers.stream()
                .map(m -> new MemberView(
                        m.getId(),
                        m.getGroupId(),
                        m.getUserId(),
                        names.getOrDefault(m.getUserId(), "Learner"),
                        m.getRole(),
                        m.getState(),
                        m.getRequestedAt(),
                        m.getDecidedAt()
                ))
                .toList();

        List<MessageView> messages = messageRepo.findTop100ByGroupIdOrderByCreatedAtAsc(group.getId()).stream()
                .map(msg -> new MessageView(
                        msg.getId(),
                        msg.getSenderId(),
                        msg.getSenderName(),
                        msg.getBody(),
                        msg.getCreatedAt()
                ))
                .toList();

        long approved = members.stream().filter(m -> m.state() == MembershipState.APPROVED).count();
        long pending = members.stream().filter(m -> m.state() == MembershipState.PENDING).count();

        return new RoomGroupView(
                group.getId(),
                group.getRoomKind(),
                group.getTitle(),
                group.getHostId(),
                names.getOrDefault(group.getHostId(), "Learner"),
                group.getAreaId(),
                group.getHallId(),
                group.getInviteCode(),
                group.isOfficialRoom(),
                group.isMuteAll(),
                group.getAllowedSpeakers(),
                group.getSharedWith(),
                group.getMaxMembers(),
                approved,
                pending,
                group.getStatus(),
                members,
                messages
        );
    }

    public record MemberView(
            UUID id,
            UUID groupId,
            UUID userId,
            String displayName,
            String role,
            MembershipState state,
            Instant requestedAt,
            Instant decidedAt
    ) {}

    public record MessageView(
            UUID id,
            UUID senderId,
            String senderName,
            String body,
            Instant createdAt
    ) {}

    public record RoomGroupView(
            UUID id,
            RoomGroupKind roomKind,
            String title,
            UUID hostId,
            String hostName,
            String areaId,
            String hallId,
            String inviteCode,
            boolean officialRoom,
            boolean muteAll,
            List<String> allowedSpeakers,
            List<String> sharedWith,
            int maxMembers,
            long approvedCount,
            long pendingCount,
            String status,
            List<MemberView> members,
            List<MessageView> messages
    ) {}
}

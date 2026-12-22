package com.studyhub.rooms;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class RoomGroupService {

    private static final int MIN_CAPACITY = 2;
    private static final int MAX_CAPACITY = 30;

    private final RoomGroupRepository groupRepo;
    private final RoomGroupMemberRepository memberRepo;

    public RoomGroupService(
            RoomGroupRepository groupRepo,
            RoomGroupMemberRepository memberRepo
    ) {
        this.groupRepo = groupRepo;
        this.memberRepo = memberRepo;
    }

    @Transactional
    public RoomGroupView createGroup(
            UUID hostId,
            RoomGroupKind kind,
            String title,
            String areaId,
            int maxMembers
    ) {
        int clampedCap = Math.max(MIN_CAPACITY, Math.min(MAX_CAPACITY, maxMembers));
        Instant now = Instant.now();
        String safeTitle = (title == null || title.isBlank())
                ? (kind == RoomGroupKind.MEETING ? "Group Meeting" : "Co-Study Group")
                : title.trim();
        String safeArea = (areaId == null || areaId.isBlank())
                ? (kind == RoomGroupKind.MEETING ? "meeting-main" : "costudy-booth-1")
                : areaId.trim();

        RoomGroupEntity group = groupRepo.save(new RoomGroupEntity(
                UUID.randomUUID(), kind, safeTitle, hostId, safeArea, clampedCap, now));
        memberRepo.save(new RoomGroupMemberEntity(
                UUID.randomUUID(), group.getId(), hostId, "HOST", MembershipState.APPROVED, now));
        return toView(group);
    }

    @Transactional(readOnly = true)
    public List<RoomGroupView> listOpenGroups(RoomGroupKind kind) {
        return groupRepo.findByRoomKindAndStatusOrderByCreatedAtDesc(kind, "OPEN")
                .stream()
                .map(this::toView)
                .toList();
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
    public RoomGroupView decideRequest(
            UUID groupId,
            UUID actorId,
            UUID targetUserId,
            boolean approve,
            boolean extendIfFull
    ) {
        RoomGroupEntity group = requireOpenGroup(groupId);
        if (!group.getHostId().equals(actorId)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only the group creator/host can approve or decline requests"
            );
        }

        RoomGroupMemberEntity member = memberRepo.findByGroupIdAndUserId(groupId, targetUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Join request not found"));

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
        if (!group.getHostId().equals(actorId)) {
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
    public RoomGroupView closeGroup(UUID groupId, UUID actorId) {
        RoomGroupEntity group = requireOpenGroup(groupId);
        if (!group.getHostId().equals(actorId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the group host can close this room");
        }
        group.setStatus("CLOSED");
        group.setClosedAt(Instant.now());
        return toView(groupRepo.save(group));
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
        List<RoomGroupMemberEntity> members = memberRepo.findByGroupIdOrderByRequestedAtAsc(group.getId());
        long approved = members.stream().filter(m -> m.getState() == MembershipState.APPROVED).count();
        long pending = members.stream().filter(m -> m.getState() == MembershipState.PENDING).count();
        return new RoomGroupView(
                group.getId(),
                group.getRoomKind(),
                group.getTitle(),
                group.getHostId(),
                group.getAreaId(),
                group.getMaxMembers(),
                approved,
                pending,
                group.getStatus(),
                members
        );
    }

    public record RoomGroupView(
            UUID id,
            RoomGroupKind roomKind,
            String title,
            UUID hostId,
            String areaId,
            int maxMembers,
            long approvedCount,
            long pendingCount,
            String status,
            List<RoomGroupMemberEntity> members
    ) {}
}

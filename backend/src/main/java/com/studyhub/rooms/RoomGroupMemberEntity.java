package com.studyhub.rooms;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "room_group_members")
public class RoomGroupMemberEntity {

    @Id
    private UUID id;

    @Column(name = "group_id", nullable = false)
    private UUID groupId;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(nullable = false, length = 16)
    private String role;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private MembershipState state;

    @Column(name = "requested_at", nullable = false)
    private Instant requestedAt;

    @Column(name = "decided_at")
    private Instant decidedAt;

    protected RoomGroupMemberEntity() {}

    public RoomGroupMemberEntity(
            UUID id,
            UUID groupId,
            UUID userId,
            String role,
            MembershipState state,
            Instant requestedAt
    ) {
        this.id = id;
        this.groupId = groupId;
        this.userId = userId;
        this.role = role;
        this.state = state;
        this.requestedAt = requestedAt;
        this.decidedAt = state == MembershipState.APPROVED ? requestedAt : null;
    }

    public UUID getId() { return id; }
    public UUID getGroupId() { return groupId; }
    public UUID getUserId() { return userId; }
    public String getRole() { return role; }
    public MembershipState getState() { return state; }
    public void setState(MembershipState state) { this.state = state; }
    public Instant getRequestedAt() { return requestedAt; }
    public Instant getDecidedAt() { return decidedAt; }
    public void setDecidedAt(Instant decidedAt) { this.decidedAt = decidedAt; }
}

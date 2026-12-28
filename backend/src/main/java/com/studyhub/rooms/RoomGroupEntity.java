package com.studyhub.rooms;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "room_groups")
public class RoomGroupEntity {

    @Id
    private UUID id;

    @Enumerated(EnumType.STRING)
    @Column(name = "room_kind", nullable = false, length = 24)
    private RoomGroupKind roomKind;

    @Column(nullable = false, length = 160)
    private String title;

    @Column(name = "host_id", nullable = false)
    private UUID hostId;

    @Column(name = "area_id", nullable = false, length = 64)
    private String areaId;

    @Column(name = "hall_id", nullable = false, length = 64)
    private String hallId = "global";

    @Column(name = "invite_code", unique = true, length = 24)
    private String inviteCode;

    @Column(name = "max_members", nullable = false)
    private int maxMembers;

    @Column(name = "official_room", nullable = false)
    private boolean officialRoom;

    @Column(name = "mute_all", nullable = false)
    private boolean muteAll;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "allowed_speakers", nullable = false)
    private List<String> allowedSpeakers = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "shared_with", nullable = false)
    private List<String> sharedWith = new ArrayList<>();

    @Column(nullable = false, length = 24)
    private String status;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "closed_at")
    private Instant closedAt;

    protected RoomGroupEntity() {}

    public RoomGroupEntity(
            UUID id,
            RoomGroupKind roomKind,
            String title,
            UUID hostId,
            String areaId,
            int maxMembers,
            Instant createdAt
    ) {
        this.id = id;
        this.roomKind = roomKind;
        this.title = title;
        this.hostId = hostId;
        this.areaId = areaId;
        this.maxMembers = maxMembers;
        this.status = "OPEN";
        this.createdAt = createdAt;
    }

    public UUID getId() { return id; }
    public RoomGroupKind getRoomKind() { return roomKind; }
    public String getTitle() { return title; }
    public UUID getHostId() { return hostId; }
    public String getAreaId() { return areaId; }
    public String getHallId() { return hallId; }
    public void setHallId(String hallId) { this.hallId = (hallId == null || hallId.isBlank()) ? "global" : hallId.trim(); }
    public String getInviteCode() { return inviteCode; }
    public void setInviteCode(String inviteCode) { this.inviteCode = inviteCode; }
    public int getMaxMembers() { return maxMembers; }
    public void setMaxMembers(int maxMembers) { this.maxMembers = maxMembers; }
    public boolean isOfficialRoom() { return officialRoom; }
    public void setOfficialRoom(boolean officialRoom) { this.officialRoom = officialRoom; }
    public boolean isMuteAll() { return muteAll; }
    public void setMuteAll(boolean muteAll) { this.muteAll = muteAll; }
    public List<String> getAllowedSpeakers() { return allowedSpeakers; }
    public void setAllowedSpeakers(List<String> allowedSpeakers) {
        this.allowedSpeakers = allowedSpeakers == null ? new ArrayList<>() : new ArrayList<>(allowedSpeakers);
    }
    public List<String> getSharedWith() { return sharedWith; }
    public void setSharedWith(List<String> sharedWith) {
        this.sharedWith = sharedWith == null ? new ArrayList<>() : new ArrayList<>(sharedWith);
    }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getClosedAt() { return closedAt; }
    public void setClosedAt(Instant closedAt) { this.closedAt = closedAt; }
}

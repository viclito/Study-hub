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

    @Column(name = "max_members", nullable = false)
    private int maxMembers;

    @Column(name = "official_room", nullable = false)
    private boolean officialRoom;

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
    public int getMaxMembers() { return maxMembers; }
    public void setMaxMembers(int maxMembers) { this.maxMembers = maxMembers; }
    public boolean isOfficialRoom() { return officialRoom; }
    public void setOfficialRoom(boolean officialRoom) { this.officialRoom = officialRoom; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getClosedAt() { return closedAt; }
    public void setClosedAt(Instant closedAt) { this.closedAt = closedAt; }
}

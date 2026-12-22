package com.studyhub.focus;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "focus_segments")
public class FocusSegmentEntity {

    @Id
    private UUID id;

    @Column(name = "session_id", nullable = false)
    private UUID sessionId;

    @Enumerated(EnumType.STRING)
    @Column(name = "zone_type", nullable = false, length = 32)
    private ZoneType zoneType;

    @Column(name = "seat_id", length = 64)
    private String seatId;

    @Column(name = "is_break", nullable = false)
    private boolean breakSegment;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    protected FocusSegmentEntity() {}

    public FocusSegmentEntity(UUID id, UUID sessionId, ZoneType zoneType, String seatId, Instant startedAt) {
        this.id = id;
        this.sessionId = sessionId;
        this.zoneType = zoneType;
        this.seatId = seatId;
        this.breakSegment = zoneType.isBreakZone();
        this.startedAt = startedAt;
    }

    public UUID getId() { return id; }
    public UUID getSessionId() { return sessionId; }
    public ZoneType getZoneType() { return zoneType; }
    public String getSeatId() { return seatId; }
    public boolean isBreakSegment() { return breakSegment; }
    public Instant getStartedAt() { return startedAt; }
    public Instant getEndedAt() { return endedAt; }
    public void setEndedAt(Instant endedAt) { this.endedAt = endedAt; }
}

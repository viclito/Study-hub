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
@Table(name = "focus_sessions")
public class FocusSessionEntity {

    @Id
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "goal_title", nullable = false, length = 200)
    private String goalTitle;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private SessionStatus status;

    @Enumerated(EnumType.STRING)
    @Column(name = "current_zone", nullable = false, length = 32)
    private ZoneType currentZone;

    @Column(name = "current_seat_id", length = 64)
    private String currentSeatId;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "last_transition_at", nullable = false)
    private Instant lastTransitionAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    @Column(name = "total_focus_seconds", nullable = false)
    private long totalFocusSeconds;

    @Column(name = "total_break_seconds", nullable = false)
    private long totalBreakSeconds;

    protected FocusSessionEntity() {}

    public FocusSessionEntity(UUID id, UUID userId, String goalTitle, ZoneType zone, String seatId, Instant now) {
        this.id = id;
        this.userId = userId;
        this.goalTitle = goalTitle;
        this.currentZone = zone;
        this.currentSeatId = seatId;
        this.status = zone.isBreakZone() ? SessionStatus.PAUSED : SessionStatus.ACTIVE;
        this.startedAt = now;
        this.lastTransitionAt = now;
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public String getGoalTitle() { return goalTitle; }
    public void setGoalTitle(String goalTitle) { this.goalTitle = goalTitle; }
    public SessionStatus getStatus() { return status; }
    public void setStatus(SessionStatus status) { this.status = status; }
    public ZoneType getCurrentZone() { return currentZone; }
    public void setCurrentZone(ZoneType currentZone) { this.currentZone = currentZone; }
    public String getCurrentSeatId() { return currentSeatId; }
    public void setCurrentSeatId(String currentSeatId) { this.currentSeatId = currentSeatId; }
    public Instant getStartedAt() { return startedAt; }
    public Instant getLastTransitionAt() { return lastTransitionAt; }
    public void setLastTransitionAt(Instant lastTransitionAt) { this.lastTransitionAt = lastTransitionAt; }
    public Instant getEndedAt() { return endedAt; }
    public void setEndedAt(Instant endedAt) { this.endedAt = endedAt; }
    public long getTotalFocusSeconds() { return totalFocusSeconds; }
    public void addFocusSeconds(long delta) { this.totalFocusSeconds += Math.max(0, delta); }
    public long getTotalBreakSeconds() { return totalBreakSeconds; }
    public void addBreakSeconds(long delta) { this.totalBreakSeconds += Math.max(0, delta); }
}

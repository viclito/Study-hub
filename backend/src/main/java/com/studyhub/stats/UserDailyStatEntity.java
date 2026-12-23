package com.studyhub.stats;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "user_daily_stats")
public class UserDailyStatEntity {

    @Id
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "stat_date", nullable = false)
    private LocalDate statDate;

    @Column(name = "focus_seconds", nullable = false)
    private int focusSeconds;

    @Column(name = "break_seconds", nullable = false)
    private int breakSeconds;

    @Column(name = "zone_seconds_json", nullable = false, columnDefinition = "TEXT")
    private String zoneSecondsJson;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public UserDailyStatEntity() {}

    public UserDailyStatEntity(
            UUID id,
            UUID userId,
            LocalDate statDate,
            int focusSeconds,
            int breakSeconds,
            String zoneSecondsJson,
            Instant updatedAt
    ) {
        this.id = id;
        this.userId = userId;
        this.statDate = statDate;
        this.focusSeconds = focusSeconds;
        this.breakSeconds = breakSeconds;
        this.zoneSecondsJson = zoneSecondsJson;
        this.updatedAt = updatedAt;
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public LocalDate getStatDate() { return statDate; }
    public int getFocusSeconds() { return focusSeconds; }
    public int getBreakSeconds() { return breakSeconds; }
    public String getZoneSecondsJson() { return zoneSecondsJson; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setFocusSeconds(int focusSeconds) { this.focusSeconds = focusSeconds; }
    public void setBreakSeconds(int breakSeconds) { this.breakSeconds = breakSeconds; }
    public void setZoneSecondsJson(String zoneSecondsJson) { this.zoneSecondsJson = zoneSecondsJson; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}

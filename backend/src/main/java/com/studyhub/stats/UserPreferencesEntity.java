package com.studyhub.stats;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "user_preferences")
public class UserPreferencesEntity {

    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "checkin_minutes", nullable = false)
    private int checkInMinutes = 30;

    @Column(name = "checkin_alert_mode", nullable = false, length = 20)
    private String checkInAlertMode = "alarm";

    @Column(name = "checkin_sound_id", nullable = false, length = 40)
    private String checkInSoundId = "focus_pulse";

    @Column(name = "plan_date", length = 12)
    private String planDate;

    @Column(name = "plan_start_time", nullable = false, length = 8)
    private String planStartTime = "06:00";

    @Column(name = "plan_goal_hours", nullable = false)
    private double planGoalHours = 6.0;

    @Column(name = "plan_wake_mode", nullable = false, length = 20)
    private String planWakeMode = "alarm";

    @Column(name = "plan_busy_blocks_json", nullable = false, columnDefinition = "TEXT")
    private String planBusyBlocksJson = "[]";

    @Column(name = "plan_skipped", nullable = false)
    private boolean planSkipped = false;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public UserPreferencesEntity() {}

    public UserPreferencesEntity(UUID userId) {
        this.userId = userId;
        this.updatedAt = Instant.now();
    }

    public UUID getUserId() { return userId; }
    public int getCheckInMinutes() { return checkInMinutes; }
    public String getCheckInAlertMode() { return checkInAlertMode; }
    public String getCheckInSoundId() { return checkInSoundId; }
    public String getPlanDate() { return planDate; }
    public String getPlanStartTime() { return planStartTime; }
    public double getPlanGoalHours() { return planGoalHours; }
    public String getPlanWakeMode() { return planWakeMode; }
    public String getPlanBusyBlocksJson() { return planBusyBlocksJson; }
    public boolean isPlanSkipped() { return planSkipped; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setCheckInMinutes(int checkInMinutes) { this.checkInMinutes = checkInMinutes; }
    public void setCheckInAlertMode(String checkInAlertMode) { this.checkInAlertMode = checkInAlertMode; }
    public void setCheckInSoundId(String checkInSoundId) { this.checkInSoundId = checkInSoundId; }
    public void setPlanDate(String planDate) { this.planDate = planDate; }
    public void setPlanStartTime(String planStartTime) { this.planStartTime = planStartTime; }
    public void setPlanGoalHours(double planGoalHours) { this.planGoalHours = planGoalHours; }
    public void setPlanWakeMode(String planWakeMode) { this.planWakeMode = planWakeMode; }
    public void setPlanBusyBlocksJson(String planBusyBlocksJson) { this.planBusyBlocksJson = planBusyBlocksJson; }
    public void setPlanSkipped(boolean planSkipped) { this.planSkipped = planSkipped; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}

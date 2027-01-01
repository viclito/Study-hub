package com.studyhub.stats;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
        name = "user_daily_plan_history",
        uniqueConstraints = @UniqueConstraint(name = "uq_user_daily_plan_history", columnNames = {"user_id", "plan_date"})
)
public class UserDailyPlanHistoryEntity {

    @Id
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "plan_date", nullable = false, length = 12)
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

    public UserDailyPlanHistoryEntity() {}

    public UserDailyPlanHistoryEntity(UUID id, UUID userId, String planDate) {
        this.id = id;
        this.userId = userId;
        this.planDate = planDate;
        this.updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public String getPlanDate() { return planDate; }
    public String getPlanStartTime() { return planStartTime; }
    public double getPlanGoalHours() { return planGoalHours; }
    public String getPlanWakeMode() { return planWakeMode; }
    public String getPlanBusyBlocksJson() { return planBusyBlocksJson; }
    public boolean isPlanSkipped() { return planSkipped; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setPlanStartTime(String planStartTime) { this.planStartTime = planStartTime; }
    public void setPlanGoalHours(double planGoalHours) { this.planGoalHours = planGoalHours; }
    public void setPlanWakeMode(String planWakeMode) { this.planWakeMode = planWakeMode; }
    public void setPlanBusyBlocksJson(String planBusyBlocksJson) { this.planBusyBlocksJson = planBusyBlocksJson; }
    public void setPlanSkipped(boolean planSkipped) { this.planSkipped = planSkipped; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}

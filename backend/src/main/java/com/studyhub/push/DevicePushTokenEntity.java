package com.studyhub.push;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "device_push_tokens")
public class DevicePushTokenEntity {

    @Id
    @Column(nullable = false, columnDefinition = "TEXT")
    private String token;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(nullable = false, length = 16)
    private String platform = "android";

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected DevicePushTokenEntity() {}

    public DevicePushTokenEntity(String token, UUID userId, String platform) {
        this.token = token;
        this.userId = userId;
        this.platform = (platform == null || platform.isBlank()) ? "android" : platform;
    }

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    public String getToken() { return token; }
    public UUID getUserId() { return userId; }
    public void setUserId(UUID userId) { this.userId = userId; }
    public String getPlatform() { return platform; }
    public void setPlatform(String platform) { this.platform = platform; }
    public Instant getUpdatedAt() { return updatedAt; }
}

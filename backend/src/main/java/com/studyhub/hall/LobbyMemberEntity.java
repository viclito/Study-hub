package com.studyhub.hall;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "lobby_members")
@IdClass(LobbyMemberEntity.Key.class)
public class LobbyMemberEntity {

    public static class Key implements Serializable {
        private UUID hallId;
        private UUID userId;

        public Key() {}

        public Key(UUID hallId, UUID userId) {
            this.hallId = hallId;
            this.userId = userId;
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof Key key)) return false;
            return Objects.equals(hallId, key.hallId) && Objects.equals(userId, key.userId);
        }

        @Override
        public int hashCode() {
            return Objects.hash(hallId, userId);
        }
    }

    @Id
    @Column(name = "hall_id", nullable = false)
    private UUID hallId;

    @Id
    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "display_name", nullable = false, length = 120)
    private String displayName;

    @Column(name = "last_zone", nullable = false, length = 32)
    private String lastZone = "LOBBY";

    @Column(name = "batch_group", nullable = false, length = 64)
    private String batchGroup = "General";

    @Column(name = "first_joined_at", nullable = false)
    private Instant firstJoinedAt;

    @Column(name = "last_seen_at", nullable = false)
    private Instant lastSeenAt;

    protected LobbyMemberEntity() {}

    public LobbyMemberEntity(UUID hallId, UUID userId, String displayName, String lastZone) {
        this.hallId = hallId;
        this.userId = userId;
        this.displayName = displayName;
        this.lastZone = (lastZone == null || lastZone.isBlank()) ? "LOBBY" : lastZone;
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (firstJoinedAt == null) firstJoinedAt = now;
        lastSeenAt = now;
    }

    public UUID getHallId() { return hallId; }
    public UUID getUserId() { return userId; }
    public String getDisplayName() { return displayName; }
    public void setDisplayName(String displayName) { this.displayName = displayName; }
    public String getLastZone() { return lastZone; }
    public void setLastZone(String lastZone) { this.lastZone = lastZone; }
    public String getBatchGroup() { return batchGroup; }
    public void setBatchGroup(String batchGroup) {
        this.batchGroup = (batchGroup == null || batchGroup.isBlank()) ? "General" : batchGroup.trim();
    }
    public Instant getFirstJoinedAt() { return firstJoinedAt; }
    public Instant getLastSeenAt() { return lastSeenAt; }
    public void setLastSeenAt(Instant lastSeenAt) { this.lastSeenAt = lastSeenAt; }
}

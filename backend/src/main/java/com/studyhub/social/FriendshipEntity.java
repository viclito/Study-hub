package com.studyhub.social;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "friendships")
@IdClass(FriendshipId.class)
public class FriendshipEntity {

    @Id
    @Column(name = "user_low_id", nullable = false)
    private UUID userLowId;

    @Id
    @Column(name = "user_high_id", nullable = false)
    private UUID userHighId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected FriendshipEntity() {}

    public FriendshipEntity(UUID a, UUID b) {
        if (compareUnsigned(a, b) <= 0) {
            this.userLowId = a;
            this.userHighId = b;
        } else {
            this.userLowId = b;
            this.userHighId = a;
        }
    }

    public static int compareUnsigned(UUID a, UUID b) {
        int hi = Long.compareUnsigned(a.getMostSignificantBits(), b.getMostSignificantBits());
        return hi != 0 ? hi : Long.compareUnsigned(a.getLeastSignificantBits(), b.getLeastSignificantBits());
    }

    @PrePersist
    void onCreate() {
        createdAt = Instant.now();
    }

    public UUID getUserLowId() { return userLowId; }
    public UUID getUserHighId() { return userHighId; }
    public Instant getCreatedAt() { return createdAt; }

    public UUID otherUser(UUID me) {
        return userLowId.equals(me) ? userHighId : userLowId;
    }
}

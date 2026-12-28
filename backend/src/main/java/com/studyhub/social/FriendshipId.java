package com.studyhub.social;

import java.io.Serializable;
import java.util.Objects;
import java.util.UUID;

public class FriendshipId implements Serializable {
    private UUID userLowId;
    private UUID userHighId;

    public FriendshipId() {}

    public FriendshipId(UUID a, UUID b) {
        if (FriendshipEntity.compareUnsigned(a, b) <= 0) {
            this.userLowId = a;
            this.userHighId = b;
        } else {
            this.userLowId = b;
            this.userHighId = a;
        }
    }

    public UUID getUserLowId() { return userLowId; }
    public UUID getUserHighId() { return userHighId; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof FriendshipId that)) return false;
        return Objects.equals(userLowId, that.userLowId) && Objects.equals(userHighId, that.userHighId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(userLowId, userHighId);
    }
}

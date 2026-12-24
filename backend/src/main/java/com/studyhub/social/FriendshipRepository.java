package com.studyhub.social;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FriendshipRepository extends JpaRepository<FriendshipEntity, FriendshipId> {
    @Query("SELECT f FROM FriendshipEntity f WHERE f.userLowId = :uid OR f.userHighId = :uid ORDER BY f.createdAt DESC")
    List<FriendshipEntity> findAllForUser(@Param("uid") UUID userId);

    default boolean areFriends(UUID a, UUID b) {
        if (a == null || b == null || a.equals(b)) return false;
        return existsById(new FriendshipId(a, b));
    }
}

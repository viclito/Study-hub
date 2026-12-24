package com.studyhub.social;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FriendRequestRepository extends JpaRepository<FriendRequestEntity, UUID> {
    Optional<FriendRequestEntity> findBySenderIdAndReceiverId(UUID senderId, UUID receiverId);
    List<FriendRequestEntity> findByReceiverIdAndStatusOrderByCreatedAtDesc(UUID receiverId, String status);
    List<FriendRequestEntity> findBySenderIdAndStatusOrderByCreatedAtDesc(UUID senderId, String status);
    long countByReceiverIdAndStatus(UUID receiverId, String status);

    @Modifying
    @Query("DELETE FROM FriendRequestEntity r WHERE r.status <> 'PENDING' AND r.updatedAt < :cutoff")
    int deleteResolvedOlderThan(@Param("cutoff") Instant cutoff);
}

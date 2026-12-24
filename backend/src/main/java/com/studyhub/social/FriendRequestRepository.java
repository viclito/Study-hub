package com.studyhub.social;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FriendRequestRepository extends JpaRepository<FriendRequestEntity, UUID> {
    Optional<FriendRequestEntity> findBySenderIdAndReceiverId(UUID senderId, UUID receiverId);
    List<FriendRequestEntity> findByReceiverIdAndStatusOrderByCreatedAtDesc(UUID receiverId, String status);
    List<FriendRequestEntity> findBySenderIdAndStatusOrderByCreatedAtDesc(UUID senderId, String status);
    long countByReceiverIdAndStatus(UUID receiverId, String status);
}

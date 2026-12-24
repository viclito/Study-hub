package com.studyhub.social;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DirectMessageRepository extends JpaRepository<DirectMessageEntity, UUID> {
    @Query("""
        SELECT m FROM DirectMessageEntity m
        WHERE (m.senderId = :a AND m.receiverId = :b)
           OR (m.senderId = :b AND m.receiverId = :a)
        ORDER BY m.createdAt DESC
        """)
    List<DirectMessageEntity> findConversation(
            @Param("a") UUID a,
            @Param("b") UUID b,
            Pageable pageable
    );

    long countBySenderIdAndReceiverIdAndReadAtIsNull(UUID senderId, UUID receiverId);
    long countByReceiverIdAndReadAtIsNull(UUID receiverId);

    @Modifying
    @Query("""
        UPDATE DirectMessageEntity m
        SET m.readAt = :now
        WHERE m.senderId = :senderId AND m.receiverId = :receiverId AND m.readAt IS NULL
        """)
    int markConversationRead(
            @Param("senderId") UUID senderId,
            @Param("receiverId") UUID receiverId,
            @Param("now") Instant now
    );

    @Modifying
    @Query("DELETE FROM DirectMessageEntity m WHERE m.createdAt < :cutoff")
    int deleteOlderThan(@Param("cutoff") Instant cutoff);
}

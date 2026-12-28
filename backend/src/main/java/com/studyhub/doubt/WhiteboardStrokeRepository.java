package com.studyhub.doubt;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WhiteboardStrokeRepository extends JpaRepository<WhiteboardStrokeEntity, UUID> {
    List<WhiteboardStrokeEntity> findByRoomKeyOrderBySeqNumAsc(String roomKey);

    @Modifying
    @Query("DELETE FROM WhiteboardStrokeEntity s WHERE s.roomKey = :roomKey")
    void deleteByRoomKey(@Param("roomKey") String roomKey);

    @Modifying
    @Query("DELETE FROM WhiteboardStrokeEntity s WHERE s.createdAt < :cutoff")
    int deleteOlderThan(@Param("cutoff") Instant cutoff);
}

package com.studyhub.doubt;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WhiteboardStrokeRepository extends JpaRepository<WhiteboardStrokeEntity, UUID> {
    List<WhiteboardStrokeEntity> findByRoomKeyOrderBySeqNumAsc(String roomKey);
}

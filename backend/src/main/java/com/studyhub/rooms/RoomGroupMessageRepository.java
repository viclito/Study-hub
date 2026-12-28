package com.studyhub.rooms;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RoomGroupMessageRepository extends JpaRepository<RoomGroupMessageEntity, UUID> {
    List<RoomGroupMessageEntity> findTop100ByGroupIdOrderByCreatedAtAsc(UUID groupId);
}

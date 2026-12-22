package com.studyhub.rooms;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RoomGroupRepository extends JpaRepository<RoomGroupEntity, UUID> {
    List<RoomGroupEntity> findByRoomKindAndStatusOrderByCreatedAtDesc(RoomGroupKind roomKind, String status);
}

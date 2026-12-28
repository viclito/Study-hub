package com.studyhub.rooms;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RoomGroupRepository extends JpaRepository<RoomGroupEntity, UUID> {
    List<RoomGroupEntity> findByRoomKindAndStatusOrderByCreatedAtDesc(RoomGroupKind roomKind, String status);

    List<RoomGroupEntity> findByStatusOrderByCreatedAtDesc(String status);

    Optional<RoomGroupEntity> findByInviteCodeIgnoreCaseAndStatus(String inviteCode, String status);

    boolean existsByInviteCodeIgnoreCase(String inviteCode);
}

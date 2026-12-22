package com.studyhub.rooms;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RoomGroupMemberRepository extends JpaRepository<RoomGroupMemberEntity, UUID> {
    List<RoomGroupMemberEntity> findByGroupIdOrderByRequestedAtAsc(UUID groupId);
    Optional<RoomGroupMemberEntity> findByGroupIdAndUserId(UUID groupId, UUID userId);
    long countByGroupIdAndState(UUID groupId, MembershipState state);
}

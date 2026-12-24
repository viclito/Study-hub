package com.studyhub.hall;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LobbyInvitationRepository extends JpaRepository<LobbyInvitationEntity, UUID> {
    List<LobbyInvitationEntity> findByStudentIdAndStatusOrderByCreatedAtDesc(UUID studentId, String status);
    List<LobbyInvitationEntity> findByHallIdAndStudentIdAndStatus(UUID hallId, UUID studentId, String status);
}

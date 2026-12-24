package com.studyhub.hall;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StudyHallRepository extends JpaRepository<StudyHallEntity, UUID> {
    List<StudyHallEntity> findByStatusOrderByCreatedAtDesc(String status);
    long countByCreatedByAndStatus(UUID createdBy, String status);
    Optional<StudyHallEntity> findByInviteCodeIgnoreCaseAndStatus(String inviteCode, String status);
    boolean existsByInviteCodeIgnoreCase(String inviteCode);
}

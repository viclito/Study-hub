package com.studyhub.stats;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserExamResultRepository extends JpaRepository<UserExamResultEntity, UUID> {
    List<UserExamResultEntity> findByUserIdOrderByCreatedAtMsDesc(UUID userId);

    Optional<UserExamResultEntity> findByUserIdAndClientId(UUID userId, String clientId);
}

package com.studyhub.focus;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FocusSessionRepository extends JpaRepository<FocusSessionEntity, UUID> {
    Optional<FocusSessionEntity> findFirstByUserIdAndStatusIn(UUID userId, Collection<SessionStatus> statuses);
    List<FocusSessionEntity> findAllByStatusIn(Collection<SessionStatus> statuses);
    List<FocusSessionEntity> findTop20ByUserIdOrderByStartedAtDesc(UUID userId);
}

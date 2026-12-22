package com.studyhub.focus;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FocusSegmentRepository extends JpaRepository<FocusSegmentEntity, UUID> {
    Optional<FocusSegmentEntity> findFirstBySessionIdAndEndedAtIsNullOrderByStartedAtDesc(UUID sessionId);
    List<FocusSegmentEntity> findBySessionIdOrderByStartedAtAsc(UUID sessionId);
}

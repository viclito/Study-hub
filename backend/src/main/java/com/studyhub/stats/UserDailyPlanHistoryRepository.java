package com.studyhub.stats;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserDailyPlanHistoryRepository extends JpaRepository<UserDailyPlanHistoryEntity, UUID> {
    Optional<UserDailyPlanHistoryEntity> findByUserIdAndPlanDate(UUID userId, String planDate);
    List<UserDailyPlanHistoryEntity> findByUserIdOrderByPlanDateDesc(UUID userId);
}

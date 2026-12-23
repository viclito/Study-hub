package com.studyhub.stats;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserDailyStatRepository extends JpaRepository<UserDailyStatEntity, UUID> {
    List<UserDailyStatEntity> findByUserIdAndStatDateGreaterThanEqualOrderByStatDateDesc(
            UUID userId, LocalDate fromDate);

    Optional<UserDailyStatEntity> findByUserIdAndStatDate(UUID userId, LocalDate statDate);
}

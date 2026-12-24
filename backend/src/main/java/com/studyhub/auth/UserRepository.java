package com.studyhub.auth;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<UserEntity, UUID> {
    Optional<UserEntity> findByGoogleSub(String googleSub);
    Optional<UserEntity> findByEmail(String email);
    Optional<UserEntity> findByEmailIgnoreCase(String email);
    Optional<UserEntity> findByUsernameIgnoreCase(String username);

    @Query("""
        SELECT u FROM UserEntity u
        WHERE u.id <> :excludeId
          AND (
            LOWER(u.displayName) LIKE LOWER(CONCAT('%', :q, '%'))
            OR LOWER(COALESCE(u.username, '')) LIKE LOWER(CONCAT('%', :q, '%'))
            OR LOWER(u.email) LIKE LOWER(CONCAT('%', :q, '%'))
          )
        ORDER BY u.displayName ASC
        """)
    List<UserEntity> searchUsers(
            @Param("excludeId") UUID excludeId,
            @Param("q") String query,
            Pageable pageable
    );
}

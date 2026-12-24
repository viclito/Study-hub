package com.studyhub.push;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DevicePushTokenRepository extends JpaRepository<DevicePushTokenEntity, String> {
    List<DevicePushTokenEntity> findByUserId(UUID userId);
    void deleteByTokenAndUserId(String token, UUID userId);
}

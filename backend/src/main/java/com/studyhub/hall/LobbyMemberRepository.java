package com.studyhub.hall;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LobbyMemberRepository extends JpaRepository<LobbyMemberEntity, LobbyMemberEntity.Key> {
    List<LobbyMemberEntity> findByHallIdOrderByLastSeenAtDesc(UUID hallId);
    List<LobbyMemberEntity> findByHallIdAndBatchGroupIgnoreCaseOrderByLastSeenAtDesc(UUID hallId, String batchGroup);
}

package com.studyhub.doubt;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DoubtMessageRepository extends JpaRepository<DoubtMessageEntity, UUID> {
    List<DoubtMessageEntity> findByTicketIdOrderByCreatedAtAsc(UUID ticketId);
}

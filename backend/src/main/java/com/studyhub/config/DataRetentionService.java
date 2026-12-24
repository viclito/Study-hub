package com.studyhub.config;

import com.studyhub.doubt.WhiteboardStrokeRepository;
import com.studyhub.social.DirectMessageRepository;
import com.studyhub.social.FriendRequestRepository;
import java.time.Duration;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Keeps Neon PostgreSQL storage compact by automatically deleting ephemeral
 * chats, whiteboard strokes, and resolved friend requests older than 7 days.
 * Never deletes accounts, friendships, study stats, exam results, or daily plans.
 */
@Service
public class DataRetentionService {

    private static final Logger log = LoggerFactory.getLogger(DataRetentionService.class);

    private final DirectMessageRepository messageRepository;
    private final FriendRequestRepository friendRequestRepository;
    private final WhiteboardStrokeRepository whiteboardStrokeRepository;
    private final long retentionDays;

    public DataRetentionService(
            DirectMessageRepository messageRepository,
            FriendRequestRepository friendRequestRepository,
            WhiteboardStrokeRepository whiteboardStrokeRepository,
            @Value("${app.retention.days:7}") long retentionDays
    ) {
        this.messageRepository = messageRepository;
        this.friendRequestRepository = friendRequestRepository;
        this.whiteboardStrokeRepository = whiteboardStrokeRepository;
        this.retentionDays = Math.max(1, retentionDays);
    }

    @Scheduled(initialDelay = 60_000, fixedRate = 21_600_000) // 1 min after boot, then every 6 hours
    @Transactional
    public void purgeExpiredEphemeralData() {
        Instant cutoff = Instant.now().minus(Duration.ofDays(retentionDays));
        int deletedMessages = messageRepository.deleteOlderThan(cutoff);
        int deletedRequests = friendRequestRepository.deleteResolvedOlderThan(cutoff);
        int deletedStrokes = whiteboardStrokeRepository.deleteOlderThan(cutoff);

        if (deletedMessages > 0 || deletedRequests > 0 || deletedStrokes > 0) {
            log.info(
                    "Retention cleanup (>{}d): deleted {} direct messages, {} resolved friend requests, {} whiteboard strokes",
                    retentionDays,
                    deletedMessages,
                    deletedRequests,
                    deletedStrokes
            );
        }
    }
}

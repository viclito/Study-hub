package com.studyhub.focus;

import com.studyhub.config.AppProperties;
import com.studyhub.presence.PresenceStore;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class FocusStateService {

    private static final List<SessionStatus> OPEN_STATUSES =
            List.of(SessionStatus.ACTIVE, SessionStatus.PAUSED);

    private final FocusSessionRepository sessionRepo;
    private final FocusSegmentRepository segmentRepo;
    private final PresenceStore presenceStore;
    private final long heartbeatTimeoutSeconds;
    private final Clock clock;

    @Autowired
    public FocusStateService(
            FocusSessionRepository sessionRepo,
            FocusSegmentRepository segmentRepo,
            PresenceStore presenceStore,
            AppProperties properties
    ) {
        this(sessionRepo, segmentRepo, presenceStore, properties.focus().heartbeatTimeoutSeconds(), Clock.systemUTC());
    }

    public FocusStateService(
            FocusSessionRepository sessionRepo,
            FocusSegmentRepository segmentRepo,
            PresenceStore presenceStore,
            long heartbeatTimeoutSeconds,
            Clock clock
    ) {
        this.sessionRepo = sessionRepo;
        this.segmentRepo = segmentRepo;
        this.presenceStore = presenceStore;
        this.heartbeatTimeoutSeconds = heartbeatTimeoutSeconds;
        this.clock = clock;
    }

    @Transactional
    public FocusSessionEntity startSession(UUID userId, String goalTitle, ZoneType zone, String seatId) {
        Instant now = clock.instant();
        Optional<FocusSessionEntity> existing =
                sessionRepo.findFirstByUserIdAndStatusIn(userId, OPEN_STATUSES);
        if (existing.isPresent()) {
            return transitionZone(userId, zone, seatId);
        }

        String normalizedSeat = normalizeSeat(seatId);
        if (normalizedSeat != null && !presenceStore.tryClaimSeat(normalizedSeat, userId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat is already occupied");
        }

        String goal = (goalTitle == null || goalTitle.isBlank()) ? "Focus Session" : goalTitle.trim();
        FocusSessionEntity session = sessionRepo.save(
                new FocusSessionEntity(UUID.randomUUID(), userId, goal, zone, normalizedSeat, now));
        segmentRepo.save(new FocusSegmentEntity(UUID.randomUUID(), session.getId(), zone, normalizedSeat, now));
        presenceStore.recordHeartbeat(userId, now);
        return session;
    }

    @Transactional
    public FocusSessionEntity transitionZone(UUID userId, ZoneType targetZone, String seatId) {
        Instant now = clock.instant();
        FocusSessionEntity session = sessionRepo.findFirstByUserIdAndStatusIn(userId, OPEN_STATUSES)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No active focus session"));

        String normalizedSeat = normalizeSeat(seatId);
        if (normalizedSeat != null && !presenceStore.tryClaimSeat(normalizedSeat, userId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat is already occupied");
        }
        if (normalizedSeat == null) {
            presenceStore.releaseAllSeatsForUser(userId);
        }

        closeCurrentSegment(session, now);

        session.setCurrentZone(targetZone);
        session.setCurrentSeatId(normalizedSeat);
        session.setStatus(targetZone.isFocusZone() ? SessionStatus.ACTIVE : SessionStatus.PAUSED);
        session.setLastTransitionAt(now);
        FocusSessionEntity saved = sessionRepo.save(session);

        segmentRepo.save(new FocusSegmentEntity(UUID.randomUUID(), saved.getId(), targetZone, normalizedSeat, now));
        presenceStore.recordHeartbeat(userId, now);
        return saved;
    }

    public void recordHeartbeat(UUID userId) {
        presenceStore.recordHeartbeat(userId, clock.instant());
    }

    @Transactional
    public FocusSessionEntity endSession(UUID userId) {
        return endSessionAt(userId, clock.instant());
    }

    @Transactional
    public FocusSessionEntity endSessionAt(UUID userId, Instant endAt) {
        FocusSessionEntity session = sessionRepo.findFirstByUserIdAndStatusIn(userId, OPEN_STATUSES)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No active focus session"));

        closeCurrentSegment(session, endAt);
        session.setStatus(SessionStatus.COMPLETED);
        session.setEndedAt(endAt);
        session.setLastTransitionAt(endAt);
        session.setCurrentSeatId(null);

        presenceStore.releaseAllSeatsForUser(userId);
        presenceStore.clearHeartbeat(userId);
        return sessionRepo.save(session);
    }

    @Transactional(readOnly = true)
    public Optional<FocusSessionEntity> getActiveSession(UUID userId) {
        return sessionRepo.findFirstByUserIdAndStatusIn(userId, OPEN_STATUSES);
    }

    @Transactional(readOnly = true)
    public FocusAnalyticsSummary getAnalytics(UUID userId) {
        List<FocusSessionEntity> sessions = sessionRepo.findTop20ByUserIdOrderByStartedAtDesc(userId);
        long totalFocus = 0;
        long totalBreak = 0;
        Map<ZoneType, Long> byZone = new EnumMap<>(ZoneType.class);

        for (FocusSessionEntity session : sessions) {
            totalFocus += session.getTotalFocusSeconds();
            totalBreak += session.getTotalBreakSeconds();
            for (FocusSegmentEntity seg : segmentRepo.findBySessionIdOrderByStartedAtAsc(session.getId())) {
                if (seg.getEndedAt() != null) {
                    long secs = Math.max(0, Duration.between(seg.getStartedAt(), seg.getEndedAt()).getSeconds());
                    byZone.merge(seg.getZoneType(), secs, Long::sum);
                }
            }
        }
        return new FocusAnalyticsSummary(totalFocus, totalBreak, byZone, sessions);
    }

    @Scheduled(fixedDelay = 30_000)
    @Transactional
    public void reapStaleSessions() {
        Instant now = clock.instant();
        Instant cutoff = now.minusSeconds(heartbeatTimeoutSeconds);
        for (FocusSessionEntity session : sessionRepo.findAllByStatusIn(OPEN_STATUSES)) {
            Instant lastSeen = presenceStore.getLastHeartbeat(session.getUserId())
                    .orElse(session.getLastTransitionAt());
            if (lastSeen.isBefore(cutoff)) {
                endSessionAt(session.getUserId(), lastSeen);
            }
        }
    }

    private void closeCurrentSegment(FocusSessionEntity session, Instant endAt) {
        Instant effectiveEnd = endAt.isBefore(session.getLastTransitionAt())
                ? session.getLastTransitionAt()
                : endAt;
        long elapsedSeconds = Math.max(0, Duration.between(session.getLastTransitionAt(), effectiveEnd).getSeconds());

        ZoneType previousZone = session.getCurrentZone();
        if (previousZone.isFocusZone()) {
            session.addFocusSeconds(elapsedSeconds);
        } else if (previousZone.isBreakZone()) {
            session.addBreakSeconds(elapsedSeconds);
        }

        segmentRepo.findFirstBySessionIdAndEndedAtIsNullOrderByStartedAtDesc(session.getId())
                .ifPresent(seg -> {
                    seg.setEndedAt(effectiveEnd);
                    segmentRepo.save(seg);
                });
    }

    private static String normalizeSeat(String seatId) {
        return (seatId == null || seatId.isBlank()) ? null : seatId.trim();
    }

    public record FocusAnalyticsSummary(
            long totalFocusSeconds,
            long totalBreakSeconds,
            Map<ZoneType, Long> secondsByZone,
            List<FocusSessionEntity> recentSessions
    ) {}
}

package com.studyhub.focus;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.studyhub.presence.InMemoryPresenceStore;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.server.ResponseStatusException;

@DataJpaTest
@ActiveProfiles("test")
class FocusStateServiceTest {

    @Autowired
    private FocusSessionRepository sessionRepo;

    @Autowired
    private FocusSegmentRepository segmentRepo;

    private InMemoryPresenceStore presenceStore;
    private AtomicReference<Instant> currentInstant;
    private FocusStateService service;

    @BeforeEach
    void setUp() {
        presenceStore = new InMemoryPresenceStore();
        currentInstant = new AtomicReference<>(Instant.parse("2026-11-29T10:00:00Z"));
        Clock mutableClock = new Clock() {
            @Override
            public java.time.ZoneId getZone() { return ZoneOffset.UTC; }
            @Override
            public Clock withZone(java.time.ZoneId zone) { return this; }
            @Override
            public Instant instant() { return currentInstant.get(); }
        };
        service = new FocusStateService(sessionRepo, segmentRepo, presenceStore, 60, mutableClock);
    }

    @Test
    void examHallToLoungePausesFocusAndTracksBreakSeparately() {
        UUID userId = UUID.randomUUID();

        FocusSessionEntity started = service.startSession(userId, "Mock Exam", ZoneType.EXAM_HALL, "exam-desk-1");
        assertThat(started.getStatus()).isEqualTo(SessionStatus.ACTIVE);
        assertThat(presenceStore.getSeatOccupant("exam-desk-1")).contains(userId);

        // Focus 25 minutes in Exam Hall, then walk to Resting Lounge
        currentInstant.set(Instant.parse("2026-11-29T10:25:00Z"));
        FocusSessionEntity paused = service.transitionZone(userId, ZoneType.LOUNGE, "lounge-beanbag-2");
        assertThat(paused.getStatus()).isEqualTo(SessionStatus.PAUSED);
        assertThat(paused.getTotalFocusSeconds()).isEqualTo(1500);
        assertThat(paused.getTotalBreakSeconds()).isZero();
        assertThat(presenceStore.getSeatOccupant("exam-desk-1")).isEmpty();
        assertThat(presenceStore.getSeatOccupant("lounge-beanbag-2")).contains(userId);

        // Rest 5 minutes in Lounge, then return to Study Center and end 10 minutes later
        currentInstant.set(Instant.parse("2026-11-29T10:30:00Z"));
        FocusSessionEntity resumed = service.transitionZone(userId, ZoneType.STUDY_CENTER, "study-cubicle-4");
        assertThat(resumed.getStatus()).isEqualTo(SessionStatus.ACTIVE);
        assertThat(resumed.getTotalBreakSeconds()).isEqualTo(300);

        currentInstant.set(Instant.parse("2026-11-29T10:40:00Z"));
        FocusSessionEntity ended = service.endSession(userId);
        assertThat(ended.getStatus()).isEqualTo(SessionStatus.COMPLETED);
        assertThat(ended.getTotalFocusSeconds()).isEqualTo(2100);
        assertThat(ended.getTotalBreakSeconds()).isEqualTo(300);
        assertThat(presenceStore.getAllOccupiedSeats()).isEmpty();
    }

    @Test
    void preventsSecondUserFromClaimingOccupiedDesk() {
        UUID userA = UUID.randomUUID();
        UUID userB = UUID.randomUUID();

        service.startSession(userA, "DSA", ZoneType.STUDY_CENTER, "study-desk-7");

        assertThatThrownBy(() -> service.startSession(userB, "OS", ZoneType.STUDY_CENTER, "study-desk-7"))
                .isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void reapsStaleSessionAtLastVerifiedHeartbeat() {
        UUID userId = UUID.randomUUID();
        service.startSession(userId, "Physics", ZoneType.EXAM_HALL, "exam-desk-3");

        currentInstant.set(Instant.parse("2026-11-29T10:02:00Z"));
        service.recordHeartbeat(userId);

        // Jump past 60s timeout without new heartbeat
        currentInstant.set(Instant.parse("2026-11-29T10:04:00Z"));
        service.reapStaleSessions();

        FocusSessionEntity closed = sessionRepo.findAll().getFirst();
        assertThat(closed.getStatus()).isEqualTo(SessionStatus.COMPLETED);
        assertThat(closed.getTotalFocusSeconds()).isEqualTo(120);
        assertThat(presenceStore.getSeatOccupant("exam-desk-3")).isEmpty();
    }

    @Test
    void restRoomPausesSessionAndCountsNeitherFocusNorBreakTime() {
        UUID userId = UUID.randomUUID();

        service.startSession(userId, "Deep Study", ZoneType.STUDY_CENTER, "study-cubicle-1");
        currentInstant.set(Instant.parse("2026-11-29T10:20:00Z"));

        // Enter Rest Room for a long total rest -> timer completely paused
        FocusSessionEntity resting = service.transitionZone(userId, ZoneType.REST_ROOM, "rest-lounger-1");
        assertThat(resting.getStatus()).isEqualTo(SessionStatus.PAUSED);
        assertThat(resting.getTotalFocusSeconds()).isEqualTo(1200);
        assertThat(resting.getTotalBreakSeconds()).isZero();

        // Spend 45 minutes in Rest Room -> focus & break remain unchanged
        currentInstant.set(Instant.parse("2026-11-29T11:05:00Z"));
        FocusSessionEntity resumed = service.transitionZone(userId, ZoneType.STUDY_CENTER, "study-cubicle-1");
        assertThat(resumed.getStatus()).isEqualTo(SessionStatus.ACTIVE);
        assertThat(resumed.getTotalFocusSeconds()).isEqualTo(1200);
        assertThat(resumed.getTotalBreakSeconds()).isZero();

        FocusSessionEntity ended = service.endSession(userId);
        assertThat(ended.getTotalFocusSeconds()).isEqualTo(1200);
        assertThat(ended.getTotalBreakSeconds()).isZero();
    }
}

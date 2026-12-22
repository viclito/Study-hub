package com.studyhub.presence;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Abstraction for ephemeral spatial locks, heartbeats, and whiteboard sequence counters.
 */
public interface PresenceStore {

    boolean tryClaimSeat(String seatId, UUID userId);

    void releaseSeat(String seatId, UUID userId);

    void releaseAllSeatsForUser(UUID userId);

    Optional<UUID> getSeatOccupant(String seatId);

    Map<String, UUID> getAllOccupiedSeats();

    boolean tryAcquireTicketLock(UUID ticketId, UUID helperId);

    void recordHeartbeat(UUID userId, Instant timestamp);

    Optional<Instant> getLastHeartbeat(UUID userId);

    void clearHeartbeat(UUID userId);

    long nextStrokeSequence(String roomKey);
}

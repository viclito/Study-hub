package com.studyhub.presence;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.presence.mode", havingValue = "memory")
public class InMemoryPresenceStore implements PresenceStore {

    private final ConcurrentHashMap<String, UUID> seats = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<UUID, UUID> ticketLocks = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<UUID, Instant> heartbeats = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, AtomicLong> sequences = new ConcurrentHashMap<>();

    @Override
    public synchronized boolean tryClaimSeat(String seatId, UUID userId) {
        UUID existing = seats.get(seatId);
        if (existing != null && !existing.equals(userId)) {
            return false;
        }
        releaseAllSeatsForUser(userId);
        seats.put(seatId, userId);
        return true;
    }

    @Override
    public void releaseSeat(String seatId, UUID userId) {
        seats.remove(seatId, userId);
    }

    @Override
    public void releaseAllSeatsForUser(UUID userId) {
        seats.entrySet().removeIf(entry -> entry.getValue().equals(userId));
    }

    @Override
    public Optional<UUID> getSeatOccupant(String seatId) {
        return Optional.ofNullable(seats.get(seatId));
    }

    @Override
    public Map<String, UUID> getAllOccupiedSeats() {
        return Map.copyOf(seats);
    }

    @Override
    public boolean tryAcquireTicketLock(UUID ticketId, UUID helperId) {
        return ticketLocks.putIfAbsent(ticketId, helperId) == null;
    }

    @Override
    public void recordHeartbeat(UUID userId, Instant timestamp) {
        heartbeats.put(userId, timestamp);
    }

    @Override
    public Optional<Instant> getLastHeartbeat(UUID userId) {
        return Optional.ofNullable(heartbeats.get(userId));
    }

    @Override
    public void clearHeartbeat(UUID userId) {
        heartbeats.remove(userId);
    }

    @Override
    public long nextStrokeSequence(String roomKey) {
        return sequences.computeIfAbsent(roomKey, k -> new AtomicLong(0)).incrementAndGet();
    }
}

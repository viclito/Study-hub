package com.studyhub.presence;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.presence.mode", havingValue = "redis", matchIfMissing = true)
public class RedisPresenceStore implements PresenceStore {

    private static final String SEAT_HASH_KEY = "studyhub:seats";
    private static final String HB_PREFIX = "studyhub:hb:";
    private static final String TICKET_LOCK_PREFIX = "studyhub:ticket:lock:";
    private static final String WB_SEQ_PREFIX = "studyhub:wb:seq:";
    private static final Duration LOCK_TTL = Duration.ofSeconds(30);
    private static final Duration HB_TTL = Duration.ofMinutes(5);

    private final StringRedisTemplate redis;

    public RedisPresenceStore(StringRedisTemplate redis) {
        this.redis = redis;
    }

    @Override
    public boolean tryClaimSeat(String seatId, UUID userId) {
        String me = userId.toString();
        Boolean inserted = redis.opsForHash().putIfAbsent(SEAT_HASH_KEY, seatId, me);
        boolean acquired = Boolean.TRUE.equals(inserted);
        if (!acquired) {
            Object occupant = redis.opsForHash().get(SEAT_HASH_KEY, seatId);
            if (!me.equals(occupant)) {
                return false;
            }
        }
        // Only release OTHER seats after securing the target seat so a failed claim never drops the user's previous seat
        Map<Object, Object> all = redis.opsForHash().entries(SEAT_HASH_KEY);
        for (Map.Entry<Object, Object> entry : all.entrySet()) {
            if (me.equals(entry.getValue()) && !seatId.equals(entry.getKey().toString())) {
                redis.opsForHash().delete(SEAT_HASH_KEY, entry.getKey());
            }
        }
        return true;
    }

    @Override
    public void releaseSeat(String seatId, UUID userId) {
        Object occupant = redis.opsForHash().get(SEAT_HASH_KEY, seatId);
        if (userId.toString().equals(occupant)) {
            redis.opsForHash().delete(SEAT_HASH_KEY, seatId);
        }
    }

    @Override
    public void releaseAllSeatsForUser(UUID userId) {
        String target = userId.toString();
        Map<Object, Object> all = redis.opsForHash().entries(SEAT_HASH_KEY);
        for (Map.Entry<Object, Object> entry : all.entrySet()) {
            if (target.equals(entry.getValue())) {
                redis.opsForHash().delete(SEAT_HASH_KEY, entry.getKey());
            }
        }
    }

    @Override
    public Optional<UUID> getSeatOccupant(String seatId) {
        Object val = redis.opsForHash().get(SEAT_HASH_KEY, seatId);
        return val == null ? Optional.empty() : Optional.of(UUID.fromString(val.toString()));
    }

    @Override
    public Map<String, UUID> getAllOccupiedSeats() {
        Map<Object, Object> raw = redis.opsForHash().entries(SEAT_HASH_KEY);
        Map<String, UUID> result = new HashMap<>(raw.size());
        for (Map.Entry<Object, Object> e : raw.entrySet()) {
            result.put(e.getKey().toString(), UUID.fromString(e.getValue().toString()));
        }
        return result;
    }

    @Override
    public boolean tryAcquireTicketLock(UUID ticketId, UUID helperId) {
        Boolean ok = redis.opsForValue()
                .setIfAbsent(TICKET_LOCK_PREFIX + ticketId, helperId.toString(), LOCK_TTL);
        return Boolean.TRUE.equals(ok);
    }

    @Override
    public void recordHeartbeat(UUID userId, Instant timestamp) {
        redis.opsForValue().set(HB_PREFIX + userId, String.valueOf(timestamp.toEpochMilli()), HB_TTL);
    }

    @Override
    public Optional<Instant> getLastHeartbeat(UUID userId) {
        String raw = redis.opsForValue().get(HB_PREFIX + userId);
        return raw == null ? Optional.empty() : Optional.of(Instant.ofEpochMilli(Long.parseLong(raw)));
    }

    @Override
    public void clearHeartbeat(UUID userId) {
        redis.delete(HB_PREFIX + userId);
    }

    @Override
    public long nextStrokeSequence(String roomKey) {
        Long seq = redis.opsForValue().increment(WB_SEQ_PREFIX + roomKey);
        return seq == null ? 1L : seq;
    }
}

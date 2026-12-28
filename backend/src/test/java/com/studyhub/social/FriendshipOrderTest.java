package com.studyhub.social;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.UUID;
import org.junit.jupiter.api.Test;

class FriendshipOrderTest {

    @Test
    void ordersUuidsUnsignedMatchingPostgres() {
        // 0x7fff... < 0x8000... in PostgreSQL unsigned UUID comparison,
        // whereas Java's signed UUID.compareTo() wrongly treats 0x8000... as negative (< 0x7fff...).
        UUID smaller = UUID.fromString("7fffffff-ffff-ffff-ffff-ffffffffffff");
        UUID larger = UUID.fromString("80000000-0000-0000-0000-000000000000");

        FriendshipEntity forward = new FriendshipEntity(smaller, larger);
        FriendshipEntity reversed = new FriendshipEntity(larger, smaller);
        FriendshipId idForward = new FriendshipId(smaller, larger);
        FriendshipId idReversed = new FriendshipId(larger, smaller);

        assertEquals(smaller, forward.getUserLowId());
        assertEquals(larger, forward.getUserHighId());
        assertEquals(smaller, reversed.getUserLowId());
        assertEquals(larger, reversed.getUserHighId());
        assertEquals(idForward, idReversed);
        assertEquals(smaller, idForward.getUserLowId());
        assertEquals(larger, idForward.getUserHighId());
    }
}

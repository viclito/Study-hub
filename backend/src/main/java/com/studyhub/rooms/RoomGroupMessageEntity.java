package com.studyhub.rooms;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "room_group_messages")
public class RoomGroupMessageEntity {

    @Id
    private UUID id;

    @Column(name = "group_id", nullable = false)
    private UUID groupId;

    @Column(name = "sender_id", nullable = false)
    private UUID senderId;

    @Column(name = "sender_name", nullable = false, length = 120)
    private String senderName;

    @Column(nullable = false)
    private String body;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected RoomGroupMessageEntity() {}

    public RoomGroupMessageEntity(
            UUID id,
            UUID groupId,
            UUID senderId,
            String senderName,
            String body,
            Instant createdAt
    ) {
        this.id = id;
        this.groupId = groupId;
        this.senderId = senderId;
        this.senderName = senderName;
        this.body = body;
        this.createdAt = createdAt;
    }

    public UUID getId() { return id; }
    public UUID getGroupId() { return groupId; }
    public UUID getSenderId() { return senderId; }
    public String getSenderName() { return senderName; }
    public String getBody() { return body; }
    public Instant getCreatedAt() { return createdAt; }
}

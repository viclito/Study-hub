package com.studyhub.doubt;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "whiteboard_strokes")
public class WhiteboardStrokeEntity {

    @Id
    private UUID id;

    @Column(name = "room_key", nullable = false, length = 128)
    private String roomKey;

    @Column(name = "author_id", nullable = false)
    private UUID authorId;

    @Column(name = "seq_num", nullable = false)
    private long seqNum;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "stroke_payload", nullable = false)
    private Map<String, Object> strokePayload;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected WhiteboardStrokeEntity() {}

    public WhiteboardStrokeEntity(
            UUID id,
            String roomKey,
            UUID authorId,
            long seqNum,
            Map<String, Object> strokePayload,
            Instant createdAt
    ) {
        this.id = id;
        this.roomKey = roomKey;
        this.authorId = authorId;
        this.seqNum = seqNum;
        this.strokePayload = strokePayload;
        this.createdAt = createdAt;
    }

    public UUID getId() { return id; }
    public String getRoomKey() { return roomKey; }
    public UUID getAuthorId() { return authorId; }
    public long getSeqNum() { return seqNum; }
    public Map<String, Object> getStrokePayload() { return strokePayload; }
    public Instant getCreatedAt() { return createdAt; }
}

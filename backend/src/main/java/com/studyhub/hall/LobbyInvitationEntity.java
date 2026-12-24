package com.studyhub.hall;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "lobby_invitations")
public class LobbyInvitationEntity {

    @Id
    private UUID id;

    @Column(name = "hall_id", nullable = false)
    private UUID hallId;

    @Column(name = "student_id", nullable = false)
    private UUID studentId;

    @Column(name = "lecturer_id", nullable = false)
    private UUID lecturerId;

    @Column(name = "batch_group", nullable = false, length = 64)
    private String batchGroup = "General";

    @Column(nullable = false, length = 280)
    private String message = "";

    @Column(nullable = false, length = 16)
    private String status = "PENDING";

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected LobbyInvitationEntity() {}

    public LobbyInvitationEntity(
            UUID hallId,
            UUID studentId,
            UUID lecturerId,
            String batchGroup,
            String message
    ) {
        this.hallId = hallId;
        this.studentId = studentId;
        this.lecturerId = lecturerId;
        this.batchGroup = (batchGroup == null || batchGroup.isBlank()) ? "General" : batchGroup.trim();
        this.message = (message == null) ? "" : message.trim();
        this.status = "PENDING";
    }

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (createdAt == null) createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getHallId() { return hallId; }
    public UUID getStudentId() { return studentId; }
    public UUID getLecturerId() { return lecturerId; }
    public String getBatchGroup() { return batchGroup; }
    public String getMessage() { return message; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
}

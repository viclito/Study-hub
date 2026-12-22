package com.studyhub.doubt;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "doubt_tickets")
public class DoubtTicketEntity {

    @Id
    private UUID id;

    @Column(name = "author_id", nullable = false)
    private UUID authorId;

    @Column(name = "helper_id")
    private UUID helperId;

    @Column(name = "booth_id", nullable = false, length = 64)
    private String boothId;

    @Column(nullable = false, length = 80)
    private String subject;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false)
    private String description;

    @Column(name = "attachment_url")
    private String attachmentUrl;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private DoubtStatus status;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "claimed_at")
    private Instant claimedAt;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    protected DoubtTicketEntity() {}

    public DoubtTicketEntity(
            UUID id,
            UUID authorId,
            String boothId,
            String subject,
            String title,
            String description,
            String attachmentUrl,
            Instant createdAt
    ) {
        this.id = id;
        this.authorId = authorId;
        this.boothId = boothId;
        this.subject = subject;
        this.title = title;
        this.description = description;
        this.attachmentUrl = attachmentUrl;
        this.status = DoubtStatus.WAITING;
        this.createdAt = createdAt;
    }

    public UUID getId() { return id; }
    public UUID getAuthorId() { return authorId; }
    public UUID getHelperId() { return helperId; }
    public void setHelperId(UUID helperId) { this.helperId = helperId; }
    public String getBoothId() { return boothId; }
    public String getSubject() { return subject; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public String getAttachmentUrl() { return attachmentUrl; }
    public DoubtStatus getStatus() { return status; }
    public void setStatus(DoubtStatus status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getClaimedAt() { return claimedAt; }
    public void setClaimedAt(Instant claimedAt) { this.claimedAt = claimedAt; }
    public Instant getResolvedAt() { return resolvedAt; }
    public void setResolvedAt(Instant resolvedAt) { this.resolvedAt = resolvedAt; }
}

package com.studyhub.hall;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "study_halls")
public class StudyHallEntity {

    @Id
    private UUID id;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(name = "created_by")
    private UUID createdBy;

    @Column(name = "max_capacity", nullable = false)
    private int maxCapacity = 50;

    @Column(name = "subject_tag", nullable = false, length = 48)
    private String subjectTag = "General";

    @Column(name = "assigned_students", nullable = false)
    private int assignedStudents;

    @Column(name = "exam_mode", nullable = false)
    private boolean examMode;

    @Column(nullable = false, length = 280)
    private String announcement = "";

    @Column(name = "allow_student_groups", nullable = false)
    private boolean allowStudentGroups = true;

    @Column(name = "voice_enabled", nullable = false)
    private boolean voiceEnabled = true;

    @Column(name = "is_private", nullable = false)
    private boolean isPrivate = false;

    @Column(name = "invite_code", unique = true, length = 24)
    private String inviteCode;

    @Column(nullable = false, length = 24)
    private String status = "ACTIVE";

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected StudyHallEntity() {}

    public StudyHallEntity(UUID id, String name, UUID createdBy, int maxCapacity) {
        this.id = id;
        this.name = name;
        this.createdBy = createdBy;
        this.maxCapacity = maxCapacity;
        this.status = "ACTIVE";
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (id == null) id = UUID.randomUUID();
        createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public UUID getCreatedBy() { return createdBy; }
    public int getMaxCapacity() { return maxCapacity; }
    public void setMaxCapacity(int maxCapacity) { this.maxCapacity = maxCapacity; }
    public String getSubjectTag() { return subjectTag; }
    public void setSubjectTag(String subjectTag) { this.subjectTag = subjectTag; }
    public int getAssignedStudents() { return assignedStudents; }
    public void setAssignedStudents(int assignedStudents) { this.assignedStudents = assignedStudents; }
    public boolean isExamMode() { return examMode; }
    public void setExamMode(boolean examMode) { this.examMode = examMode; }
    public String getAnnouncement() { return announcement; }
    public void setAnnouncement(String announcement) { this.announcement = announcement; }
    public boolean isAllowStudentGroups() { return allowStudentGroups; }
    public void setAllowStudentGroups(boolean allowStudentGroups) { this.allowStudentGroups = allowStudentGroups; }
    public boolean isVoiceEnabled() { return voiceEnabled; }
    public void setVoiceEnabled(boolean voiceEnabled) { this.voiceEnabled = voiceEnabled; }
    public boolean isPrivate() { return isPrivate; }
    public void setPrivate(boolean isPrivate) { this.isPrivate = isPrivate; }
    public String getInviteCode() { return inviteCode; }
    public void setInviteCode(String inviteCode) { this.inviteCode = inviteCode; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
}

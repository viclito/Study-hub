package com.studyhub.stats;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "user_exam_results")
public class UserExamResultEntity {

    @Id
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "client_id", nullable = false, length = 80)
    private String clientId;

    @Column(name = "exam_name", nullable = false, length = 160)
    private String examName;

    @Column(name = "marks_obtained", nullable = false)
    private double marksObtained;

    @Column(name = "total_marks", nullable = false)
    private double totalMarks;

    @Column(name = "duration_seconds", nullable = false)
    private int durationSeconds;

    @Column(name = "exam_date", nullable = false)
    private LocalDate examDate;

    @Column(name = "created_at_ms", nullable = false)
    private long createdAtMs;

    @Column(name = "subjects_json", nullable = false)
    private String subjectsJson = "[]";

    public UserExamResultEntity() {}

    public UserExamResultEntity(
            UUID id,
            UUID userId,
            String clientId,
            String examName,
            double marksObtained,
            double totalMarks,
            int durationSeconds,
            LocalDate examDate,
            long createdAtMs
    ) {
        this.id = id;
        this.userId = userId;
        this.clientId = clientId;
        this.examName = examName;
        this.marksObtained = marksObtained;
        this.totalMarks = totalMarks;
        this.durationSeconds = durationSeconds;
        this.examDate = examDate;
        this.createdAtMs = createdAtMs;
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public String getClientId() { return clientId; }
    public String getExamName() { return examName; }
    public double getMarksObtained() { return marksObtained; }
    public double getTotalMarks() { return totalMarks; }
    public int getDurationSeconds() { return durationSeconds; }
    public LocalDate getExamDate() { return examDate; }
    public long getCreatedAtMs() { return createdAtMs; }
    public String getSubjectsJson() { return subjectsJson == null ? "[]" : subjectsJson; }

    public void setExamName(String examName) { this.examName = examName; }
    public void setMarksObtained(double marksObtained) { this.marksObtained = marksObtained; }
    public void setTotalMarks(double totalMarks) { this.totalMarks = totalMarks; }
    public void setDurationSeconds(int durationSeconds) { this.durationSeconds = durationSeconds; }
    public void setExamDate(LocalDate examDate) { this.examDate = examDate; }
    public void setCreatedAtMs(long createdAtMs) { this.createdAtMs = createdAtMs; }
    public void setSubjectsJson(String subjectsJson) { this.subjectsJson = (subjectsJson == null || subjectsJson.isBlank()) ? "[]" : subjectsJson; }
}

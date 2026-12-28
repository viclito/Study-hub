package com.studyhub.stats;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/stats")
public class StatsController {

    private final UserDailyStatRepository dailyRepo;
    private final UserExamResultRepository examRepo;
    private final ObjectMapper objectMapper;

    public StatsController(
            UserDailyStatRepository dailyRepo,
            UserExamResultRepository examRepo,
            ObjectMapper objectMapper
    ) {
        this.dailyRepo = dailyRepo;
        this.examRepo = examRepo;
        this.objectMapper = objectMapper;
    }

    @GetMapping
    public UserStatsResponse getStats(@AuthenticationPrincipal AuthenticatedUser principal) {
        LocalDate from = LocalDate.now().minusDays(90);
        List<DailyStatDto> daily = dailyRepo
                .findByUserIdAndStatDateGreaterThanEqualOrderByStatDateDesc(principal.userId(), from)
                .stream()
                .map(e -> new DailyStatDto(
                        e.getStatDate().toString(),
                        e.getFocusSeconds(),
                        e.getBreakSeconds(),
                        parseZoneMap(e.getZoneSecondsJson())
                ))
                .toList();

        List<ExamResultDto> exams = examRepo
                .findByUserIdOrderByCreatedAtMsDesc(principal.userId())
                .stream()
                .map(e -> new ExamResultDto(
                        e.getClientId(),
                        e.getExamName(),
                        e.getMarksObtained(),
                        e.getTotalMarks(),
                        e.getDurationSeconds(),
                        e.getExamDate().toString(),
                        e.getCreatedAtMs(),
                        parseSubjects(e.getSubjectsJson())
                ))
                .toList();

        return new UserStatsResponse(daily, exams);
    }

    @PutMapping("/daily")
    public DailyStatDto upsertDaily(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody DailyStatRequest req
    ) {
        LocalDate date = LocalDate.parse(req.date());
        UserDailyStatEntity entity = dailyRepo
                .findByUserIdAndStatDate(principal.userId(), date)
                .orElseGet(() -> new UserDailyStatEntity(
                        UUID.randomUUID(),
                        principal.userId(),
                        date,
                        0,
                        0,
                        "{}",
                        Instant.now()
                ));

        // Monotonic merge so a freshly installed device never overwrites cloud progress with 0
        int mergedFocus = Math.max(entity.getFocusSeconds(), Math.max(0, req.focusSeconds()));
        int mergedBreak = Math.max(entity.getBreakSeconds(), Math.max(0, req.breakSeconds()));
        Map<String, Integer> mergedZones = new HashMap<>(parseZoneMap(entity.getZoneSecondsJson()));
        if (req.zoneSeconds() != null) {
            req.zoneSeconds().forEach((k, v) -> {
                if (v != null && v > 0) {
                    mergedZones.merge(k, v, Math::max);
                }
            });
        }

        entity.setFocusSeconds(mergedFocus);
        entity.setBreakSeconds(mergedBreak);
        entity.setZoneSecondsJson(writeZoneMap(mergedZones));
        entity.setUpdatedAt(Instant.now());
        dailyRepo.save(entity);

        return new DailyStatDto(date.toString(), mergedFocus, mergedBreak, mergedZones);
    }

    @PostMapping("/exams")
    public ExamResultDto upsertExam(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody ExamResultRequest req
    ) {
        LocalDate date;
        try {
            date = req.date() == null || req.date().isBlank()
                    ? LocalDate.now()
                    : LocalDate.parse(req.date());
        } catch (java.time.format.DateTimeParseException ex) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST, "Invalid date format");
        }
        double clampedMarks = Math.min(req.marksObtained(), req.totalMarks());
        long createdAtMs = req.createdAt() > 0 ? req.createdAt() : System.currentTimeMillis();

        UserExamResultEntity entity = examRepo
                .findByUserIdAndClientId(principal.userId(), req.id())
                .orElseGet(() -> new UserExamResultEntity(
                        UUID.randomUUID(),
                        principal.userId(),
                        req.id(),
                        req.examName().trim(),
                        clampedMarks,
                        req.totalMarks(),
                        Math.max(0, req.durationSeconds()),
                        date,
                        createdAtMs
                ));

        List<SubjectScoreDto> cleanSubjects = req.subjects() == null
                ? List.of()
                : req.subjects().stream()
                        .filter(s -> s != null && s.subject() != null && !s.subject().isBlank() && s.totalMarks() > 0 && s.marksObtained() >= 0)
                        .map(s -> new SubjectScoreDto(
                                s.subject().trim(),
                                Math.min(s.marksObtained(), s.totalMarks()),
                                s.totalMarks()
                        ))
                        .toList();

        entity.setExamName(req.examName().trim());
        entity.setMarksObtained(clampedMarks);
        entity.setTotalMarks(req.totalMarks());
        entity.setDurationSeconds(Math.max(0, req.durationSeconds()));
        entity.setExamDate(date);
        entity.setCreatedAtMs(createdAtMs);
        entity.setSubjectsJson(writeSubjects(cleanSubjects));
        examRepo.save(entity);

        return new ExamResultDto(
                entity.getClientId(),
                entity.getExamName(),
                entity.getMarksObtained(),
                entity.getTotalMarks(),
                entity.getDurationSeconds(),
                entity.getExamDate().toString(),
                entity.getCreatedAtMs(),
                cleanSubjects
        );
    }

    @DeleteMapping("/exams/{clientId}")
    public ResponseEntity<Void> deleteExam(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable String clientId
    ) {
        examRepo.findByUserIdAndClientId(principal.userId(), clientId)
                .ifPresent(examRepo::delete);
        return ResponseEntity.noContent().build();
    }

    private Map<String, Integer> parseZoneMap(String json) {
        if (json == null || json.isBlank()) return new HashMap<>();
        try {
            return objectMapper.readValue(json, new TypeReference<Map<String, Integer>>() {});
        } catch (Exception ex) {
            return new HashMap<>();
        }
    }

    private String writeZoneMap(Map<String, Integer> map) {
        try {
            return objectMapper.writeValueAsString(map);
        } catch (Exception ex) {
            return "{}";
        }
    }

    private List<SubjectScoreDto> parseSubjects(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            List<SubjectScoreDto> list = objectMapper.readValue(
                    json,
                    new TypeReference<List<SubjectScoreDto>>() {}
            );
            return list == null ? List.of() : list;
        } catch (Exception ex) {
            return List.of();
        }
    }

    private String writeSubjects(List<SubjectScoreDto> subjects) {
        if (subjects == null || subjects.isEmpty()) return "[]";
        try {
            return objectMapper.writeValueAsString(subjects);
        } catch (Exception ex) {
            return "[]";
        }
    }

    public record SubjectScoreDto(
            String subject,
            double marksObtained,
            double totalMarks
    ) {}

    public record DailyStatDto(
            String date,
            int focusSeconds,
            int breakSeconds,
            Map<String, Integer> zoneSeconds
    ) {}

    public record ExamResultDto(
            String id,
            String examName,
            double marksObtained,
            double totalMarks,
            int durationSeconds,
            String date,
            long createdAt,
            List<SubjectScoreDto> subjects
    ) {}

    public record UserStatsResponse(
            List<DailyStatDto> daily,
            List<ExamResultDto> exams
    ) {}

    public record DailyStatRequest(
            @NotBlank String date,
            @PositiveOrZero int focusSeconds,
            @PositiveOrZero int breakSeconds,
            Map<String, Integer> zoneSeconds
    ) {}

    public record ExamResultRequest(
            @NotBlank String id,
            @NotBlank String examName,
            @PositiveOrZero double marksObtained,
            @Positive double totalMarks,
            @PositiveOrZero int durationSeconds,
            String date,
            long createdAt,
            List<SubjectScoreDto> subjects
    ) {}
}

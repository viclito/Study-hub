package com.studyhub.stats;

import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import java.time.Instant;
import java.util.Set;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/preferences")
public class PreferencesController {

    private static final Set<Integer> ALLOWED_MINUTES = Set.of(0, 1, 5, 10, 15, 30, 60);
    private static final Set<String> ALLOWED_ALERT_MODES = Set.of("alarm", "sound", "vibrate", "silent");
    private static final Set<String> ALLOWED_SOUNDS = Set.of(
            "focus_pulse", "classic_bell", "morning_marimba", "gentle_chime");
    private static final Set<String> ALLOWED_WAKE_MODES = Set.of("alarm", "notification", "off");

    private final UserPreferencesRepository repo;

    public PreferencesController(UserPreferencesRepository repo) {
        this.repo = repo;
    }

    @GetMapping
    public PreferencesDto get(@AuthenticationPrincipal AuthenticatedUser principal) {
        return repo.findById(principal.userId())
                .map(PreferencesDto::from)
                .orElseGet(PreferencesDto::defaults);
    }

    @PutMapping
    public PreferencesDto update(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestBody PreferencesDto req
    ) {
        UserPreferencesEntity entity = repo.findById(principal.userId())
                .orElseGet(() -> new UserPreferencesEntity(principal.userId()));

        if (req.checkInMinutes() != null && ALLOWED_MINUTES.contains(req.checkInMinutes())) {
            entity.setCheckInMinutes(req.checkInMinutes());
        }
        if (req.checkInAlertMode() != null && ALLOWED_ALERT_MODES.contains(req.checkInAlertMode())) {
            entity.setCheckInAlertMode(req.checkInAlertMode());
        }
        if (req.checkInSoundId() != null && ALLOWED_SOUNDS.contains(req.checkInSoundId())) {
            entity.setCheckInSoundId(req.checkInSoundId());
        }
        if (req.planDate() != null) {
            entity.setPlanDate(req.planDate().isBlank() ? null : req.planDate().trim());
        }
        if (req.planStartTime() != null && req.planStartTime().matches("^([01]\\d|2[0-3]):[0-5]\\d$")) {
            entity.setPlanStartTime(req.planStartTime());
        }
        if (req.planGoalHours() != null && req.planGoalHours() >= 0.5 && req.planGoalHours() <= 18.0) {
            entity.setPlanGoalHours(req.planGoalHours());
        }
        if (req.planWakeMode() != null && ALLOWED_WAKE_MODES.contains(req.planWakeMode())) {
            entity.setPlanWakeMode(req.planWakeMode());
        }
        if (req.planBusyBlocksJson() != null) {
            entity.setPlanBusyBlocksJson(req.planBusyBlocksJson().isBlank() ? "[]" : req.planBusyBlocksJson());
        }
        if (req.planSkipped() != null) {
            entity.setPlanSkipped(req.planSkipped());
        }

        entity.setUpdatedAt(Instant.now());
        repo.save(entity);
        return PreferencesDto.from(entity);
    }

    public record PreferencesDto(
            Integer checkInMinutes,
            String checkInAlertMode,
            String checkInSoundId,
            String planDate,
            String planStartTime,
            Double planGoalHours,
            String planWakeMode,
            String planBusyBlocksJson,
            Boolean planSkipped
    ) {
        static PreferencesDto from(UserPreferencesEntity e) {
            return new PreferencesDto(
                    e.getCheckInMinutes(),
                    e.getCheckInAlertMode(),
                    e.getCheckInSoundId(),
                    e.getPlanDate(),
                    e.getPlanStartTime(),
                    e.getPlanGoalHours(),
                    e.getPlanWakeMode(),
                    e.getPlanBusyBlocksJson(),
                    e.isPlanSkipped()
            );
        }

        static PreferencesDto defaults() {
            return new PreferencesDto(30, "alarm", "focus_pulse", null, null, null, null, "[]", false);
        }
    }
}

package com.studyhub.hall;

import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/halls")
public class StudyHallController {

    private final StudyHallService hallService;

    public StudyHallController(StudyHallService hallService) {
        this.hallService = hallService;
    }

    public record CreateHallRequest(
            String name,
            String subjectTag,
            Integer assignedStudents,
            Integer maxCapacity,
            String announcement,
            Boolean examMode
    ) {}

    public record UpdateHallRequest(
            String name,
            String subjectTag,
            Integer assignedStudents,
            Boolean examMode,
            String announcement,
            Boolean allowStudentGroups,
            Boolean voiceEnabled,
            Integer maxCapacity
    ) {}

    @GetMapping("/active")
    public List<StudyHallService.HallDto> listActive() {
        return hallService.listActive();
    }

    @PostMapping
    public StudyHallService.HallDto create(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestBody CreateHallRequest req
    ) {
        return hallService.createHall(
                principal.userId(),
                req.name() == null || req.name().isBlank() ? "Main Study Hall" : req.name(),
                req.subjectTag() == null || req.subjectTag().isBlank() ? "General" : req.subjectTag(),
                req.assignedStudents() == null ? 0 : req.assignedStudents(),
                req.maxCapacity() == null ? 50 : req.maxCapacity(),
                req.announcement(),
                Boolean.TRUE.equals(req.examMode())
        );
    }

    @PatchMapping("/{id}/settings")
    public StudyHallService.HallDto update(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID id,
            @RequestBody UpdateHallRequest req
    ) {
        return hallService.updateSettings(
                principal.userId(),
                id,
                req.name(),
                req.subjectTag(),
                req.assignedStudents(),
                req.examMode(),
                req.announcement(),
                req.allowStudentGroups(),
                req.voiceEnabled(),
                req.maxCapacity()
        );
    }

    @DeleteMapping("/{id}")
    public StudyHallService.HallDto archive(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID id
    ) {
        return hallService.archiveHall(principal.userId(), id);
    }

    public record JoinHallRequest(String zone) {}

    @PostMapping("/{id}/join")
    public void recordJoin(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID id,
            @RequestBody(required = false) JoinHallRequest req
    ) {
        hallService.recordMemberJoin(principal.userId(), id, req == null ? "LOBBY" : req.zone());
    }

    @GetMapping("/{id}/members")
    public List<StudyHallService.LobbyMemberDto> listMembers(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID id
    ) {
        return hallService.listMembersForOwner(principal.userId(), id);
    }
}

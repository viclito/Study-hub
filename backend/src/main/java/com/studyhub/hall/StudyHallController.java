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
            Boolean examMode,
            Boolean isPrivate
    ) {}

    public record UpdateHallRequest(
            String name,
            String subjectTag,
            Integer assignedStudents,
            Boolean examMode,
            String announcement,
            Boolean allowStudentGroups,
            Boolean voiceEnabled,
            Integer maxCapacity,
            Boolean isPrivate
    ) {}

    public record JoinByInviteRequest(String inviteCode) {}

    @GetMapping("/active")
    public List<StudyHallService.HallDto> listActive(
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return hallService.listActiveForUser(principal != null ? principal.userId() : null);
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
                Boolean.TRUE.equals(req.examMode()),
                Boolean.TRUE.equals(req.isPrivate())
        );
    }

    @PostMapping("/join-by-invite")
    public StudyHallService.HallDto joinByInvite(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestBody JoinByInviteRequest req
    ) {
        return hallService.joinByInvite(
                principal.userId(),
                req == null ? null : req.inviteCode()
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
                req.maxCapacity(),
                req.isPrivate()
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

    public record UpdateMemberGroupRequest(String batchGroup) {}

    @PatchMapping("/{id}/members/{studentId}/group")
    public StudyHallService.LobbyMemberDto updateMemberGroup(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID id,
            @PathVariable UUID studentId,
            @RequestBody UpdateMemberGroupRequest req
    ) {
        return hallService.updateMemberBatchGroup(
                principal.userId(),
                id,
                studentId,
                req == null ? "General" : req.batchGroup()
        );
    }

    public record SendInvitationRequest(UUID studentId, String batchGroup, String message) {}

    @PostMapping("/{id}/invitations")
    public java.util.Map<String, Object> sendInvitations(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID id,
            @RequestBody(required = false) SendInvitationRequest req
    ) {
        return hallService.sendInvitations(
                principal.userId(),
                id,
                req == null ? null : req.studentId(),
                req == null ? null : req.batchGroup(),
                req == null ? null : req.message()
        );
    }

    @GetMapping("/invitations/mine")
    public List<StudyHallService.LobbyInvitationDto> listMyInvitations(
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return hallService.listMyPendingInvitations(principal.userId());
    }

    public record RespondInvitationRequest(Boolean accept) {}

    @PostMapping("/invitations/{invitationId}/respond")
    public StudyHallService.HallDto respondToInvitation(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID invitationId,
            @RequestBody(required = false) RespondInvitationRequest req
    ) {
        return hallService.respondToInvitation(
                principal.userId(),
                invitationId,
                req == null || Boolean.TRUE.equals(req.accept())
        );
    }
}

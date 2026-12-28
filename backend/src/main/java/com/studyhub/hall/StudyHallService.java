package com.studyhub.hall;

import com.studyhub.auth.UserEntity;
import com.studyhub.auth.UserRepository;
import com.studyhub.auth.UserRole;
import com.studyhub.push.FirebasePushService;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class StudyHallService {

    public static final int MAX_ACTIVE_HALLS_PER_STAFF = 1;
    public static final int MIN_CAPACITY = 5;
    public static final int MAX_CAPACITY = 500;

    private final StudyHallRepository hallRepository;
    private final LobbyMemberRepository memberRepository;
    private final LobbyInvitationRepository invitationRepository;
    private final UserRepository userRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final FirebasePushService firebasePushService;

    public StudyHallService(
            StudyHallRepository hallRepository,
            LobbyMemberRepository memberRepository,
            LobbyInvitationRepository invitationRepository,
            UserRepository userRepository,
            SimpMessagingTemplate messagingTemplate,
            FirebasePushService firebasePushService
    ) {
        this.hallRepository = hallRepository;
        this.memberRepository = memberRepository;
        this.invitationRepository = invitationRepository;
        this.userRepository = userRepository;
        this.messagingTemplate = messagingTemplate;
        this.firebasePushService = firebasePushService;
    }

    public record LobbyMemberDto(
            UUID userId,
            String displayName,
            String email,
            String lastZone,
            String batchGroup,
            long firstJoinedAt,
            long lastSeenAt
    ) {}

    public record LobbyInvitationDto(
            UUID id,
            UUID hallId,
            String hallName,
            String subjectTag,
            UUID lecturerId,
            String lecturerName,
            String batchGroup,
            String message,
            String status,
            long createdAt
    ) {}

    public record HallDto(
            UUID id,
            String name,
            String subjectTag,
            UUID createdBy,
            int assignedStudents,
            int maxCapacity,
            boolean examMode,
            String announcement,
            boolean allowStudentGroups,
            boolean voiceEnabled,
            boolean isPrivate,
            String inviteCode,
            String status
    ) {
        public static HallDto from(StudyHallEntity e) {
            return from(e, true);
        }

        public static HallDto from(StudyHallEntity e, boolean includeInviteCode) {
            return new HallDto(
                    e.getId(),
                    e.getName(),
                    e.getSubjectTag(),
                    e.getCreatedBy(),
                    e.getAssignedStudents(),
                    e.getMaxCapacity(),
                    e.isExamMode(),
                    e.getAnnouncement(),
                    e.isAllowStudentGroups(),
                    e.isVoiceEnabled(),
                    e.isPrivate(),
                    includeInviteCode ? e.getInviteCode() : null,
                    e.getStatus()
            );
        }
    }

    public List<HallDto> listActive() {
        return hallRepository.findByStatusOrderByCreatedAtDesc("ACTIVE")
                .stream()
                .map(h -> HallDto.from(h, false))
                .toList();
    }

    public List<HallDto> listActiveForUser(UUID userId) {
        return hallRepository.findByStatusOrderByCreatedAtDesc("ACTIVE")
                .stream()
                .filter(h -> {
                    if (!h.isPrivate()) return true;
                    if (userId != null && userId.equals(h.getCreatedBy())) return true;
                    return userId != null && memberRepository.existsById(new LobbyMemberEntity.Key(h.getId(), userId));
                })
                .map(h -> HallDto.from(h, userId != null && userId.equals(h.getCreatedBy())))
                .toList();
    }

    public java.util.Optional<StudyHallEntity> findActiveByInviteCode(String rawInput) {
        String code = extractInviteCode(rawInput);
        if (code == null || code.isBlank()) return java.util.Optional.empty();
        return hallRepository.findByInviteCodeIgnoreCaseAndStatus(code, "ACTIVE");
    }

    @Transactional
    public HallDto joinByInvite(UUID userId, String rawInput) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        String code = extractInviteCode(rawInput);
        if (code == null || code.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please enter a valid invite code or link.");
        }
        StudyHallEntity hall = hallRepository.findByInviteCodeIgnoreCaseAndStatus(code, "ACTIVE")
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "No active private lobby found for invite code \"" + code + "\"."
                ));
        if (user.getRole() == UserRole.STAFF && !userId.equals(hall.getCreatedBy())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Lecturers can only enter the lobby they created."
            );
        }
        recordMemberJoin(userId, hall.getId(), "LOBBY");
        return HallDto.from(hall, userId.equals(hall.getCreatedBy()));
    }

    private String generateUniqueInviteCode() {
        String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        java.security.SecureRandom rng = new java.security.SecureRandom();
        for (int attempt = 0; attempt < 20; attempt++) {
            StringBuilder sb = new StringBuilder("LBY-");
            for (int i = 0; i < 6; i++) {
                sb.append(alphabet.charAt(rng.nextInt(alphabet.length())));
            }
            String candidate = sb.toString();
            if (!hallRepository.existsByInviteCodeIgnoreCase(candidate)) {
                return candidate;
            }
        }
        return "LBY-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
    }

    public static String extractInviteCode(String raw) {
        if (raw == null) return "";
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) return "";
        int joinIdx = trimmed.toLowerCase().indexOf("/join/");
        if (joinIdx >= 0) {
            String tail = trimmed.substring(joinIdx + 6);
            int q = tail.indexOf('?');
            if (q >= 0) tail = tail.substring(0, q);
            int h = tail.indexOf('#');
            if (h >= 0) tail = tail.substring(0, h);
            return tail.trim().toUpperCase();
        }
        int lobbyParamIdx = trimmed.toLowerCase().indexOf("lobby=");
        if (lobbyParamIdx >= 0) {
            String tail = trimmed.substring(lobbyParamIdx + 6);
            int amp = tail.indexOf('&');
            if (amp >= 0) tail = tail.substring(0, amp);
            return java.net.URLDecoder.decode(tail, java.nio.charset.StandardCharsets.UTF_8).trim().toUpperCase();
        }
        return trimmed.toUpperCase();
    }

    @Transactional
    public HallDto createHall(UUID actorId, String name, int maxCapacity, String announcement, boolean examMode) {
        return createHall(actorId, name, "General", 0, maxCapacity, announcement, examMode, false);
    }

    @Transactional
    public HallDto createHall(
            UUID actorId,
            String name,
            String subjectTag,
            int assignedStudents,
            int maxCapacity,
            String announcement,
            boolean examMode
    ) {
        return createHall(actorId, name, subjectTag, assignedStudents, maxCapacity, announcement, examMode, false);
    }

    /**
     * Allows a STAFF / Lecturer member to create their 1 active classroom atmosphere (public or private with invite link).
     */
    @Transactional
    public HallDto createHall(
            UUID actorId,
            String name,
            String subjectTag,
            int assignedStudents,
            int maxCapacity,
            String announcement,
            boolean examMode,
            boolean isPrivate
    ) {
        requireStaff(actorId);
        long activeCount = hallRepository.countByCreatedByAndStatus(actorId, "ACTIVE");
        if (activeCount >= MAX_ACTIVE_HALLS_PER_STAFF) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Each lecturer can create and manage only 1 active lobby at a time."
            );
        }

        int clampedCap = Math.max(MIN_CAPACITY, Math.min(MAX_CAPACITY, maxCapacity));
        int clampedAssigned = Math.max(0, Math.min(clampedCap, assignedStudents));
        String cleanName = (name == null || name.isBlank()) ? "Main Study Hall" : name.trim();
        String cleanSubject = (subjectTag == null || subjectTag.isBlank()) ? "General" : subjectTag.trim();

        StudyHallEntity hall = new StudyHallEntity(UUID.randomUUID(), cleanName, actorId, clampedCap);
        hall.setSubjectTag(cleanSubject);
        hall.setAssignedStudents(clampedAssigned);
        hall.setAnnouncement(announcement == null ? "" : announcement.trim());
        hall.setExamMode(examMode);
        hall.setPrivate(isPrivate);
        if (isPrivate) {
            hall.setInviteCode(generateUniqueInviteCode());
        }

        StudyHallEntity saved = hallRepository.save(hall);
        // Never leak private lobby invite codes on the global broadcast topic
        messagingTemplate.convertAndSend("/topic/halls", HallDto.from(saved, false));
        return HallDto.from(saved, true);
    }

    @Transactional
    public HallDto updateSettings(
            UUID actorId,
            UUID hallId,
            Boolean examMode,
            String announcement,
            Boolean allowStudentGroups,
            Boolean voiceEnabled,
            Integer maxCapacity
    ) {
        return updateSettings(actorId, hallId, null, null, null, examMode, announcement, allowStudentGroups, voiceEnabled, maxCapacity);
    }

    @Transactional
    public HallDto updateSettings(
            UUID actorId,
            UUID hallId,
            String name,
            String subjectTag,
            Integer assignedStudents,
            Boolean examMode,
            String announcement,
            Boolean allowStudentGroups,
            Boolean voiceEnabled,
            Integer maxCapacity
    ) {
        return updateSettings(actorId, hallId, name, subjectTag, assignedStudents, examMode, announcement, allowStudentGroups, voiceEnabled, maxCapacity, null);
    }

    @Transactional
    public HallDto updateSettings(
            UUID actorId,
            UUID hallId,
            String name,
            String subjectTag,
            Integer assignedStudents,
            Boolean examMode,
            String announcement,
            Boolean allowStudentGroups,
            Boolean voiceEnabled,
            Integer maxCapacity,
            Boolean isPrivate
    ) {
        requireStaff(actorId);
        StudyHallEntity hall = hallRepository.findById(hallId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hall not found"));
        requireOwner(actorId, hall);

        if (name != null && !name.isBlank()) hall.setName(name.trim());
        if (subjectTag != null && !subjectTag.isBlank()) hall.setSubjectTag(subjectTag.trim());
        if (maxCapacity != null) hall.setMaxCapacity(Math.max(MIN_CAPACITY, Math.min(MAX_CAPACITY, maxCapacity)));
        if (assignedStudents != null) {
            hall.setAssignedStudents(Math.max(0, Math.min(hall.getMaxCapacity(), assignedStudents)));
        } else if (hall.getAssignedStudents() > hall.getMaxCapacity()) {
            hall.setAssignedStudents(hall.getMaxCapacity());
        }
        if (examMode != null) hall.setExamMode(examMode);
        if (announcement != null) hall.setAnnouncement(announcement.trim());
        if (allowStudentGroups != null) hall.setAllowStudentGroups(allowStudentGroups);
        if (voiceEnabled != null) hall.setVoiceEnabled(voiceEnabled);
        if (isPrivate != null) {
            hall.setPrivate(isPrivate);
            if (isPrivate && (hall.getInviteCode() == null || hall.getInviteCode().isBlank())) {
                hall.setInviteCode(generateUniqueInviteCode());
            }
        }

        StudyHallEntity saved = hallRepository.save(hall);
        messagingTemplate.convertAndSend("/topic/halls", HallDto.from(saved, false));
        return HallDto.from(saved, true);
    }

    @Transactional
    public HallDto archiveHall(UUID actorId, UUID hallId) {
        requireStaff(actorId);
        StudyHallEntity hall = hallRepository.findById(hallId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hall not found"));
        requireOwner(actorId, hall);
        hall.setStatus("ARCHIVED");
        HallDto dto = HallDto.from(hallRepository.save(hall), false);
        messagingTemplate.convertAndSend("/topic/halls", dto);
        return dto;
    }

    @Transactional
    public void recordMemberJoin(UUID userId, UUID hallId, String zone) {
        StudyHallEntity hall = hallRepository.findById(hallId).orElse(null);
        if (hall == null || !"ACTIVE".equals(hall.getStatus())) return;
        UserEntity user = userRepository.findById(userId).orElse(null);
        if (user == null || (user.getEmail() != null && user.getEmail().endsWith("@studyhub.local"))) return;
        String cleanZone = (zone == null || zone.isBlank()) ? "LOBBY" : zone.trim();
        LobbyMemberEntity.Key key = new LobbyMemberEntity.Key(hallId, userId);
        LobbyMemberEntity member = memberRepository.findById(key)
                .map(existing -> {
                    existing.setDisplayName(user.getDisplayName());
                    existing.setLastZone(cleanZone);
                    existing.setLastSeenAt(Instant.now());
                    return existing;
                })
                .orElseGet(() -> new LobbyMemberEntity(hallId, userId, user.getDisplayName(), cleanZone));
        memberRepository.save(member);
    }

    public List<LobbyMemberDto> listMembersForOwner(UUID actorId, UUID hallId) {
        requireStaff(actorId);
        StudyHallEntity hall = hallRepository.findById(hallId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hall not found"));
        requireOwner(actorId, hall);
        return memberRepository.findByHallIdOrderByLastSeenAtDesc(hallId)
                .stream()
                .filter(m -> !m.getUserId().equals(actorId))
                .map(m -> {
                    UserEntity u = userRepository.findById(m.getUserId()).orElse(null);
                    String maskedEmail = "";
                    if (u != null && u.getEmail() != null) {
                        int at = u.getEmail().indexOf('@');
                        maskedEmail = at > 1
                                ? u.getEmail().substring(0, 2) + "***" + u.getEmail().substring(at)
                                : u.getEmail();
                    }
                    return new LobbyMemberDto(
                            m.getUserId(),
                            u != null ? u.getDisplayName() : m.getDisplayName(),
                            maskedEmail,
                            m.getLastZone(),
                            m.getBatchGroup() == null || m.getBatchGroup().isBlank() ? "General" : m.getBatchGroup(),
                            m.getFirstJoinedAt().toEpochMilli(),
                            m.getLastSeenAt().toEpochMilli()
                    );
                })
                .toList();
    }

    @Transactional
    public LobbyMemberDto updateMemberBatchGroup(UUID actorId, UUID hallId, UUID studentId, String batchGroup) {
        requireStaff(actorId);
        StudyHallEntity hall = hallRepository.findById(hallId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hall not found"));
        requireOwner(actorId, hall);
        LobbyMemberEntity member = memberRepository.findById(new LobbyMemberEntity.Key(hallId, studentId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Student is not in this lobby roster yet."));
        member.setBatchGroup(batchGroup);
        member = memberRepository.save(member);
        UserEntity u = userRepository.findById(studentId).orElse(null);
        String maskedEmail = "";
        if (u != null && u.getEmail() != null) {
            int at = u.getEmail().indexOf('@');
            maskedEmail = at > 1
                    ? u.getEmail().substring(0, 2) + "***" + u.getEmail().substring(at)
                    : u.getEmail();
        }
        return new LobbyMemberDto(
                member.getUserId(),
                u != null ? u.getDisplayName() : member.getDisplayName(),
                maskedEmail,
                member.getLastZone(),
                member.getBatchGroup(),
                member.getFirstJoinedAt().toEpochMilli(),
                member.getLastSeenAt().toEpochMilli()
        );
    }

    @Transactional
    public Map<String, Object> sendInvitations(
            UUID actorId,
            UUID hallId,
            UUID targetStudentId,
            String batchGroup,
            String message
    ) {
        UserEntity lecturer = requireStaff(actorId);
        StudyHallEntity hall = hallRepository.findById(hallId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hall not found"));
        requireOwner(actorId, hall);

        String cleanBatch = (batchGroup == null || batchGroup.isBlank()) ? null : batchGroup.trim();
        String cleanMsg = (message == null || message.isBlank())
                ? "Please join " + hall.getName() + " now."
                : message.trim();

        List<LobbyMemberEntity> targets;
        if (targetStudentId != null) {
            LobbyMemberEntity one = memberRepository.findById(new LobbyMemberEntity.Key(hallId, targetStudentId))
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Student is not in your roster."));
            targets = List.of(one);
        } else if (cleanBatch != null && !"ALL".equalsIgnoreCase(cleanBatch)) {
            targets = memberRepository.findByHallIdAndBatchGroupIgnoreCaseOrderByLastSeenAtDesc(hallId, cleanBatch);
        } else {
            targets = memberRepository.findByHallIdOrderByLastSeenAtDesc(hallId);
        }

        int sentCount = 0;
        for (LobbyMemberEntity m : targets) {
            if (m.getUserId().equals(actorId)) continue;
            // Clear older pending invites from the same lobby so student sees 1 fresh card
            List<LobbyInvitationEntity> oldPending = invitationRepository
                    .findByHallIdAndStudentIdAndStatus(hallId, m.getUserId(), "PENDING");
            for (LobbyInvitationEntity old : oldPending) {
                old.setStatus("REPLACED");
            }
            if (!oldPending.isEmpty()) invitationRepository.saveAll(oldPending);

            LobbyInvitationEntity inv = invitationRepository.save(new LobbyInvitationEntity(
                    hallId,
                    m.getUserId(),
                    actorId,
                    m.getBatchGroup(),
                    cleanMsg
            ));
            LobbyInvitationDto dto = new LobbyInvitationDto(
                    inv.getId(),
                    hall.getId(),
                    hall.getName(),
                    hall.getSubjectTag(),
                    actorId,
                    lecturer.getDisplayName(),
                    inv.getBatchGroup(),
                    inv.getMessage(),
                    inv.getStatus(),
                    inv.getCreatedAt().toEpochMilli()
            );

            // Real-time in-app prompt over private user channel (matches SocialEventMessage contract)
            messagingTemplate.convertAndSend(
                    "/topic/user." + m.getUserId() + ".social",
                    Map.of(
                            "type", "LOBBY_INVITE",
                            "payload", dto,
                            "timestamp", Instant.now().toEpochMilli()
                    )
            );
            // Wake up closed Android app with a standard high-priority invite notification (never hijack active call channel!)
            firebasePushService.sendToUser(
                    m.getUserId(),
                    "LOBBY_INVITE",
                    lecturer.getDisplayName() + " invited you to " + hall.getName(),
                    cleanMsg,
                    false,
                    Map.of("hallId", hall.getId().toString(), "invitationId", inv.getId().toString())
            );
            sentCount++;
        }
        return Map.of("sentCount", sentCount);
    }

    public List<LobbyInvitationDto> listMyPendingInvitations(UUID userId) {
        return invitationRepository.findByStudentIdAndStatusOrderByCreatedAtDesc(userId, "PENDING")
                .stream()
                .map(inv -> {
                    StudyHallEntity hall = hallRepository.findById(inv.getHallId()).orElse(null);
                    if (hall == null || !"ACTIVE".equals(hall.getStatus())) return null;
                    UserEntity lec = userRepository.findById(inv.getLecturerId()).orElse(null);
                    return new LobbyInvitationDto(
                            inv.getId(),
                            hall.getId(),
                            hall.getName(),
                            hall.getSubjectTag(),
                            inv.getLecturerId(),
                            lec != null ? lec.getDisplayName() : "Lecturer",
                            inv.getBatchGroup(),
                            inv.getMessage(),
                            inv.getStatus(),
                            inv.getCreatedAt().toEpochMilli()
                    );
                })
                .filter(java.util.Objects::nonNull)
                .toList();
    }

    @Transactional
    public HallDto respondToInvitation(UUID userId, UUID invitationId, boolean accept) {
        LobbyInvitationEntity inv = invitationRepository.findById(invitationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found"));
        if (!userId.equals(inv.getStudentId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not your invitation");
        }
        inv.setStatus(accept ? "ACCEPTED" : "DECLINED");
        invitationRepository.save(inv);
        StudyHallEntity hall = hallRepository.findById(inv.getHallId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Lobby no longer exists"));
        if (!"ACTIVE".equals(hall.getStatus())) {
            throw new ResponseStatusException(HttpStatus.GONE, "Lobby has been closed by the lecturer");
        }
        if (accept) {
            recordMemberJoin(userId, hall.getId(), "LOBBY");
        }
        return HallDto.from(hall, userId.equals(hall.getCreatedBy()));
    }

    private void requireOwner(UUID actorId, StudyHallEntity hall) {
        if (!actorId.equals(hall.getCreatedBy())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Lecturers can only access or modify the lobby they created."
            );
        }
    }

    private UserEntity requireStaff(UUID userId) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        if (user.getRole() != UserRole.STAFF) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only STAFF / Lecturer accounts can create or configure study halls."
            );
        }
        return user;
    }
}

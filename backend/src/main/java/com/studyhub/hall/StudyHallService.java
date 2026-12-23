package com.studyhub.hall;

import com.studyhub.auth.UserEntity;
import com.studyhub.auth.UserRepository;
import com.studyhub.auth.UserRole;
import java.util.List;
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
    private final UserRepository userRepository;
    private final SimpMessagingTemplate messagingTemplate;

    public StudyHallService(
            StudyHallRepository hallRepository,
            UserRepository userRepository,
            SimpMessagingTemplate messagingTemplate
    ) {
        this.hallRepository = hallRepository;
        this.userRepository = userRepository;
        this.messagingTemplate = messagingTemplate;
    }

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
            String status
    ) {
        public static HallDto from(StudyHallEntity e) {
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
                    e.getStatus()
            );
        }
    }

    public List<HallDto> listActive() {
        return hallRepository.findByStatusOrderByCreatedAtDesc("ACTIVE")
                .stream()
                .map(HallDto::from)
                .toList();
    }

    @Transactional
    public HallDto createHall(UUID actorId, String name, int maxCapacity, String announcement, boolean examMode) {
        return createHall(actorId, name, "General", 0, maxCapacity, announcement, examMode);
    }

    /**
     * Allows a STAFF / Lecturer member to create up to 3 active classroom atmospheres.
     * Both name and subjectTag are intentionally non-unique so staff can run either
     * distinct subjects (e.g. Banking, SSC, Railways) or up to 3 classes of the same subject.
     */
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

        HallDto dto = HallDto.from(hallRepository.save(hall));
        messagingTemplate.convertAndSend("/topic/halls", dto);
        return dto;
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

        HallDto dto = HallDto.from(hallRepository.save(hall));
        messagingTemplate.convertAndSend("/topic/halls", dto);
        return dto;
    }

    @Transactional
    public HallDto archiveHall(UUID actorId, UUID hallId) {
        requireStaff(actorId);
        StudyHallEntity hall = hallRepository.findById(hallId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hall not found"));
        requireOwner(actorId, hall);
        hall.setStatus("ARCHIVED");
        HallDto dto = HallDto.from(hallRepository.save(hall));
        messagingTemplate.convertAndSend("/topic/halls", dto);
        return dto;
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

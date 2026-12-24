package com.studyhub.hall;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.studyhub.auth.UserEntity;
import com.studyhub.auth.UserRepository;
import com.studyhub.auth.UserRole;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.web.server.ResponseStatusException;

class StudyHallServiceTest {

    @Test
    void studentCannotCreateHallAtmosphere() {
        StudyHallRepository halls = mock(StudyHallRepository.class);
        UserRepository users = mock(UserRepository.class);
        SimpMessagingTemplate broker = mock(SimpMessagingTemplate.class);
        StudyHallService service = new StudyHallService(
                halls,
                mock(LobbyMemberRepository.class),
                mock(LobbyInvitationRepository.class),
                users,
                broker,
                mock(com.studyhub.push.FirebasePushService.class)
        );

        UUID studentId = UUID.randomUUID();
        UserEntity student = new UserEntity(studentId, "sub-s", "s@study.dev", "Student", null);
        student.setRole(UserRole.STUDENT);
        when(users.findById(studentId)).thenReturn(Optional.of(student));

        ResponseStatusException ex = assertThrows(
                ResponseStatusException.class,
                () -> service.createHall(studentId, "Unofficial Hall", "Banking", 10, 50, "Hi", false)
        );
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void staffCanCreateThreeDistinctOrSameSubjectAtmospheres() {
        StudyHallRepository halls = mock(StudyHallRepository.class);
        UserRepository users = mock(UserRepository.class);
        SimpMessagingTemplate broker = mock(SimpMessagingTemplate.class);
        StudyHallService service = new StudyHallService(
                halls,
                mock(LobbyMemberRepository.class),
                mock(LobbyInvitationRepository.class),
                users,
                broker,
                mock(com.studyhub.push.FirebasePushService.class)
        );

        UUID staffId = UUID.randomUUID();
        UserEntity staff = new UserEntity(staffId, "sub-l", "prof@study.dev", "Prof. Rao", null);
        staff.setRole(UserRole.STAFF);
        when(users.findById(staffId)).thenReturn(Optional.of(staff));
        when(halls.save(any(StudyHallEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(halls.countByCreatedByAndStatus(staffId, "ACTIVE")).thenReturn(0L, 1L, 2L, 3L);

        // 70 students split across 3 subject atmospheres (30, 20, 20)
        StudyHallService.HallDto banking = service.createHall(staffId, "Banking", "Banking", 30, 30, "", false);
        StudyHallService.HallDto ssc = service.createHall(staffId, "SSC", "SSC", 20, 20, "", false);
        StudyHallService.HallDto railways = service.createHall(staffId, "Railways", "Railways", 20, 20, "", false);

        assertEquals(30, banking.assignedStudents());
        assertEquals(20, ssc.assignedStudents());
        assertEquals(20, railways.assignedStudents());
        assertEquals(70, banking.assignedStudents() + ssc.assignedStudents() + railways.assignedStudents());
        verify(broker, times(3)).convertAndSend(eq("/topic/halls"), any(StudyHallService.HallDto.class));

        // 4th active atmosphere rejected with 409 CONFLICT
        ResponseStatusException ex = assertThrows(
                ResponseStatusException.class,
                () -> service.createHall(staffId, "Banking", "Banking", 20, 20, "", false)
        );
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
    }

    @Test
    void staffCanCreateThreeSameSubjectClassesForLargeCohortOver450() {
        StudyHallRepository halls = mock(StudyHallRepository.class);
        UserRepository users = mock(UserRepository.class);
        SimpMessagingTemplate broker = mock(SimpMessagingTemplate.class);
        StudyHallService service = new StudyHallService(
                halls,
                mock(LobbyMemberRepository.class),
                mock(LobbyInvitationRepository.class),
                users,
                broker,
                mock(com.studyhub.push.FirebasePushService.class)
        );

        UUID staffId = UUID.randomUUID();
        UserEntity staff = new UserEntity(staffId, "sub-l2", "lead@study.dev", "Dr. Nair", null);
        staff.setRole(UserRole.STAFF);
        when(users.findById(staffId)).thenReturn(Optional.of(staff));
        when(halls.save(any(StudyHallEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(halls.countByCreatedByAndStatus(staffId, "ACTIVE")).thenReturn(0L, 1L, 2L);

        // Same subject name "Banking" across 3 classes handling 480 students (160 each)
        StudyHallService.HallDto c1 = service.createHall(staffId, "Banking", "Banking", 160, 160, "", false);
        StudyHallService.HallDto c2 = service.createHall(staffId, "Banking", "Banking", 160, 160, "", false);
        StudyHallService.HallDto c3 = service.createHall(staffId, "Banking", "Banking", 160, 160, "", false);

        assertEquals("Banking", c1.subjectTag());
        assertEquals("Banking", c2.subjectTag());
        assertEquals("Banking", c3.subjectTag());
        assertEquals(480, c1.assignedStudents() + c2.assignedStudents() + c3.assignedStudents());
    }

    @Test
    void staffCanArchiveAtmosphereToFreeSlot() {
        StudyHallRepository halls = mock(StudyHallRepository.class);
        UserRepository users = mock(UserRepository.class);
        SimpMessagingTemplate broker = mock(SimpMessagingTemplate.class);
        StudyHallService service = new StudyHallService(
                halls,
                mock(LobbyMemberRepository.class),
                mock(LobbyInvitationRepository.class),
                users,
                broker,
                mock(com.studyhub.push.FirebasePushService.class)
        );

        UUID staffId = UUID.randomUUID();
        UUID hallId = UUID.randomUUID();
        UserEntity staff = new UserEntity(staffId, "sub-l3", "prof3@study.dev", "Prof. Sen", null);
        staff.setRole(UserRole.STAFF);
        StudyHallEntity existing = new StudyHallEntity(hallId, "Banking", staffId, 30);

        when(users.findById(staffId)).thenReturn(Optional.of(staff));
        when(halls.findById(hallId)).thenReturn(Optional.of(existing));
        when(halls.save(any(StudyHallEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        StudyHallService.HallDto archived = service.archiveHall(staffId, hallId);
        assertEquals("ARCHIVED", archived.status());
        verify(broker).convertAndSend(eq("/topic/halls"), any(StudyHallService.HallDto.class));
    }
}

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
    void staffCanCreateOneActiveLobbyAndSecondIsRejected() {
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
        when(halls.countByCreatedByAndStatus(staffId, "ACTIVE")).thenReturn(0L, 1L);

        StudyHallService.HallDto banking = service.createHall(staffId, "Banking", "Banking", 30, 30, "", false);

        assertEquals(30, banking.assignedStudents());
        verify(broker, times(1)).convertAndSend(eq("/topic/halls"), any(StudyHallService.HallDto.class));

        // 2nd active lobby rejected with 409 CONFLICT (1 lobby max per lecturer)
        ResponseStatusException ex = assertThrows(
                ResponseStatusException.class,
                () -> service.createHall(staffId, "SSC", "SSC", 20, 20, "", false)
        );
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
    }

    @Test
    void staffCanCreateLargeCohortLobbyUpToMaxCapacity() {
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
        when(halls.countByCreatedByAndStatus(staffId, "ACTIVE")).thenReturn(0L);

        StudyHallService.HallDto c1 = service.createHall(staffId, "Banking", "Banking", 480, 480, "", false);

        assertEquals("Banking", c1.subjectTag());
        assertEquals(480, c1.assignedStudents());
        assertEquals(480, c1.maxCapacity());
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

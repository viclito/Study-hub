package com.studyhub.rooms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.studyhub.auth.UserEntity;
import com.studyhub.auth.UserRepository;
import com.studyhub.hall.StudyHallRepository;
import com.studyhub.rooms.RoomGroupService.RoomGroupView;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.server.ResponseStatusException;

@DataJpaTest
@ActiveProfiles("test")
class RoomGroupServiceTest {

    @Autowired
    private RoomGroupRepository groupRepo;

    @Autowired
    private RoomGroupMemberRepository memberRepo;

    @Autowired
    private RoomGroupMessageRepository messageRepo;

    @Autowired
    private UserRepository userRepo;

    @Autowired
    private StudyHallRepository hallRepo;

    private RoomGroupService service;
    private UUID host;
    private UUID guest;
    private UUID p3;

    @BeforeEach
    void setUp() {
        service = new RoomGroupService(groupRepo, memberRepo, messageRepo, userRepo, hallRepo);
        host = userRepo.save(new UserEntity(UUID.randomUUID(), "sub-host", "host@test.com", "Berglin", null)).getId();
        guest = userRepo.save(new UserEntity(UUID.randomUUID(), "sub-guest", "guest@test.com", "Riya", null)).getId();
        p3 = userRepo.save(new UserEntity(UUID.randomUUID(), "sub-p3", "p3@test.com", "Arjun", null)).getId();
    }

    @Test
    void meetingGeneratesInviteCodeSupportsJoinByCodeAndHostApproval() {
        RoomGroupView created = service.createGroup(
                host, RoomGroupKind.MEETING, "Committee Sync", "meeting-main", 6, "hall-banking", false);
        assertThat(created.approvedCount()).isEqualTo(1);
        assertThat(created.pendingCount()).isZero();
        assertThat(created.inviteCode()).startsWith("MTG-");
        assertThat(created.hostName()).isEqualTo("Berglin");

        RoomGroupView requested = service.joinByCode(guest, created.inviteCode().toLowerCase(), "hall-banking");
        assertThat(requested.approvedCount()).isEqualTo(1);
        assertThat(requested.pendingCount()).isEqualTo(1);
        assertThat(requested.members()).anySatisfy(m -> {
            assertThat(m.userId()).isEqualTo(guest);
            assertThat(m.displayName()).isEqualTo("Riya");
            assertThat(m.state()).isEqualTo(MembershipState.PENDING);
        });

        // Non-host cannot approve requests
        assertThatThrownBy(() -> service.decideRequest(created.id(), guest, guest, true, false))
                .isInstanceOf(ResponseStatusException.class);

        RoomGroupView approved = service.decideRequest(created.id(), host, guest, true, false);
        assertThat(approved.approvedCount()).isEqualTo(2);
        assertThat(approved.pendingCount()).isZero();

        // Voice control & chat
        RoomGroupView muted = service.updateVoiceControls(created.id(), host, true, "Riya");
        assertThat(muted.muteAll()).isTrue();
        assertThat(muted.allowedSpeakers()).contains("Riya");

        RoomGroupView chatted = service.postMessage(created.id(), guest, "Hello everyone!");
        assertThat(chatted.messages()).hasSize(1);
        assertThat(chatted.messages().get(0).senderName()).isEqualTo("Riya");
    }

    @Test
    void coStudyAllowsExtendingCapacityAndAdmittingExtraMembers() {
        RoomGroupView group = service.createGroup(
                host, RoomGroupKind.CO_STUDY, "Organic Chem", "costudy-table-1", 2, "hall-banking", false);
        service.requestJoin(group.id(), guest);
        service.decideRequest(group.id(), host, guest, true, false);

        // Group is now 2/2 full; extra member requests to join
        service.requestJoin(group.id(), p3);
        assertThatThrownBy(() -> service.decideRequest(group.id(), host, p3, true, false))
                .isInstanceOf(ResponseStatusException.class);

        // Host allows extra member with auto-extend
        RoomGroupView expanded = service.decideRequest(group.id(), host, p3, true, true);
        assertThat(expanded.maxMembers()).isEqualTo(3);
        assertThat(expanded.approvedCount()).isEqualTo(3);

        // Host can also manually extend capacity
        RoomGroupView bigger = service.extendCapacity(group.id(), host, 5);
        assertThat(bigger.maxMembers()).isEqualTo(5);
    }
}

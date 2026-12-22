package com.studyhub.rooms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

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

    private RoomGroupService service;

    @BeforeEach
    void setUp() {
        service = new RoomGroupService(groupRepo, memberRepo);
    }

    @Test
    void meetingRequiresHostApprovalBeforeMemberCanJoin() {
        UUID host = UUID.randomUUID();
        UUID guest = UUID.randomUUID();

        RoomGroupView created = service.createGroup(
                host, RoomGroupKind.MEETING, "Algorithms Sprint", "meeting-main", 6);
        assertThat(created.approvedCount()).isEqualTo(1);
        assertThat(created.pendingCount()).isZero();

        RoomGroupView requested = service.requestJoin(created.id(), guest);
        assertThat(requested.approvedCount()).isEqualTo(1);
        assertThat(requested.pendingCount()).isEqualTo(1);

        // Non-host cannot approve requests
        assertThatThrownBy(() -> service.decideRequest(created.id(), guest, guest, true, false))
                .isInstanceOf(ResponseStatusException.class);

        RoomGroupView approved = service.decideRequest(created.id(), host, guest, true, false);
        assertThat(approved.approvedCount()).isEqualTo(2);
        assertThat(approved.pendingCount()).isZero();
    }

    @Test
    void coStudyAllowsExtendingCapacityAndAdmittingExtraMembers() {
        UUID host = UUID.randomUUID();
        UUID p2 = UUID.randomUUID();
        UUID p3 = UUID.randomUUID();

        RoomGroupView group = service.createGroup(
                host, RoomGroupKind.CO_STUDY, "Organic Chem", "costudy-booth-1", 2);
        service.requestJoin(group.id(), p2);
        service.decideRequest(group.id(), host, p2, true, false);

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

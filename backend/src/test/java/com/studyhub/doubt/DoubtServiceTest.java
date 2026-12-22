package com.studyhub.doubt;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.studyhub.auth.UserEntity;
import com.studyhub.auth.UserRepository;
import com.studyhub.presence.InMemoryPresenceStore;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.server.ResponseStatusException;

@DataJpaTest
@ActiveProfiles("test")
class DoubtServiceTest {

    @Autowired
    private DoubtTicketRepository ticketRepo;

    @Autowired
    private DoubtMessageRepository messageRepo;

    @Autowired
    private WhiteboardStrokeRepository strokeRepo;

    @Autowired
    private UserRepository userRepo;

    private DoubtService doubtService;
    private UserEntity author;
    private UserEntity helper1;
    private UserEntity helper2;

    @BeforeEach
    void setUp() {
        doubtService = new DoubtService(
                ticketRepo, messageRepo, strokeRepo, userRepo, new InMemoryPresenceStore());
        author = userRepo.save(new UserEntity(UUID.randomUUID(), "sub-a", "a@test.com", "Learner A", null));
        helper1 = userRepo.save(new UserEntity(UUID.randomUUID(), "sub-b", "b@test.com", "Helper B", null));
        helper2 = userRepo.save(new UserEntity(UUID.randomUUID(), "sub-c", "c@test.com", "Helper C", null));
    }

    @Test
    void claimResolveAndRewardHelperPoints() {
        DoubtTicketEntity ticket = doubtService.createTicket(
                author.getId(), "doubt-booth-1", "Calculus", "Integration by parts", "Stuck on step 2", null);
        assertThat(ticket.getStatus()).isEqualTo(DoubtStatus.WAITING);

        DoubtTicketEntity claimed = doubtService.claimTicket(ticket.getId(), helper1.getId());
        assertThat(claimed.getStatus()).isEqualTo(DoubtStatus.CLAIMED);
        assertThat(claimed.getHelperId()).isEqualTo(helper1.getId());

        // Second helper cannot claim an already claimed ticket
        assertThatThrownBy(() -> doubtService.claimTicket(ticket.getId(), helper2.getId()))
                .isInstanceOf(ResponseStatusException.class);

        DoubtTicketEntity resolved = doubtService.resolveTicket(ticket.getId(), author.getId());
        assertThat(resolved.getStatus()).isEqualTo(DoubtStatus.RESOLVED);

        UserEntity updatedHelper = userRepo.findById(helper1.getId()).orElseThrow();
        assertThat(updatedHelper.getHelperPoints()).isEqualTo(10);
    }

    @Test
    void appendsOrderedWhiteboardStrokes() {
        WhiteboardStrokeEntity s1 = doubtService.appendStroke(
                "doubt:1", author.getId(), Map.of("color", "#2C302E", "width", 3));
        WhiteboardStrokeEntity s2 = doubtService.appendStroke(
                "doubt:1", helper1.getId(), Map.of("color", "#D98245", "width", 4));

        assertThat(s1.getSeqNum()).isEqualTo(1L);
        assertThat(s2.getSeqNum()).isEqualTo(2L);
        assertThat(doubtService.getStrokes("doubt:1")).hasSize(2);
    }
}

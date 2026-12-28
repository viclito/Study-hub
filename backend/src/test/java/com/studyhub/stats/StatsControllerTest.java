package com.studyhub.stats;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;

@DataJpaTest
@ActiveProfiles("test")
class StatsControllerTest {

    @Autowired
    private UserDailyStatRepository dailyRepo;

    @Autowired
    private UserExamResultRepository examRepo;

    @Test
    void persistsAndReturnsMultipleExamsWithSubjectBreakdown() {
        StatsController controller = new StatsController(dailyRepo, examRepo, new ObjectMapper());
        UUID userId = UUID.randomUUID();
        AuthenticatedUser principal = new AuthenticatedUser(userId, "test@example.com", "Test");

        var req1 = new StatsController.ExamResultRequest(
                "exam-1",
                "SSC Mock 1",
                68,
                100,
                3600,
                "2026-12-28",
                1000L,
                List.of(
                        new StatsController.SubjectScoreDto("English", 20, 25),
                        new StatsController.SubjectScoreDto("Maths", 32, 50),
                        new StatsController.SubjectScoreDto("General Knowledge", 16, 25)
                )
        );
        var req2 = new StatsController.ExamResultRequest(
                "exam-2",
                "SSC Mock 2",
                40,
                50,
                1800,
                "2026-12-28",
                2000L,
                List.of(
                        new StatsController.SubjectScoreDto("English", 22, 25),
                        new StatsController.SubjectScoreDto("General Knowledge", 18, 25)
                )
        );

        controller.upsertExam(principal, req1);
        controller.upsertExam(principal, req2);

        var response = controller.getStats(principal);
        assertThat(response.exams()).hasSize(2);
        assertThat(response.exams().get(0).examName()).isEqualTo("SSC Mock 2");
        assertThat(response.exams().get(0).subjects())
                .extracting(StatsController.SubjectScoreDto::subject)
                .containsExactly("English", "General Knowledge");
        assertThat(response.exams().get(1).subjects())
                .hasSize(3)
                .extracting(StatsController.SubjectScoreDto::marksObtained)
                .containsExactly(20.0, 32.0, 16.0);
    }
}

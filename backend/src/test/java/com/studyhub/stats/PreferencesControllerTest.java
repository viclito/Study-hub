package com.studyhub.stats;

import static org.assertj.core.api.Assertions.assertThat;

import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;

@DataJpaTest
@ActiveProfiles("test")
class PreferencesControllerTest {

    @Autowired
    private UserPreferencesRepository prefsRepo;

    @Autowired
    private UserDailyPlanHistoryRepository historyRepo;

    @Test
    void preservesDailyPlanHistoryWithoutOverwritingPastDays() {
        PreferencesController controller = new PreferencesController(prefsRepo, historyRepo);
        UUID userId = UUID.randomUUID();
        AuthenticatedUser principal = new AuthenticatedUser(userId, "learner@example.com", "Learner");

        controller.update(principal, new PreferencesController.PreferencesDto(
                30, "alarm", "focus_pulse", "2026-12-30", "05:30", 8.0, "alarm", "[]", false));
        controller.update(principal, new PreferencesController.PreferencesDto(
                null, null, null, "2027-01-01", "06:30", 6.0, "notification",
                "[{\"id\":\"1\",\"start\":\"13:00\",\"end\":\"14:00\",\"label\":\"Lunch\"}]", false));
        controller.update(principal, new PreferencesController.PreferencesDto(
                null, null, null, "2027-01-01", "07:00", 7.5, "alarm", "[]", false));

        var latest = controller.get(principal);
        assertThat(latest.planDate()).isEqualTo("2027-01-01");
        assertThat(latest.planStartTime()).isEqualTo("07:00");
        assertThat(latest.planGoalHours()).isEqualTo(7.5);
        assertThat(latest.checkInMinutes()).isEqualTo(30);

        var history = controller.getHistory(principal);
        assertThat(history).hasSize(2);
        assertThat(history.get(0).planDate()).isEqualTo("2027-01-01");
        assertThat(history.get(0).planStartTime()).isEqualTo("07:00");
        assertThat(history.get(0).planGoalHours()).isEqualTo(7.5);
        assertThat(history.get(1).planDate()).isEqualTo("2026-12-30");
        assertThat(history.get(1).planStartTime()).isEqualTo("05:30");
        assertThat(history.get(1).planGoalHours()).isEqualTo(8.0);
    }
}

package com.studyhub.voice;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import com.studyhub.config.AppProperties;
import com.studyhub.focus.ZoneType;
import com.studyhub.voice.LiveKitTokenService.VoiceGrant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class LiveKitTokenServiceTest {

    private final LiveKitTokenService service = new LiveKitTokenService(new AppProperties(
            new AppProperties.Presence("memory"),
            new AppProperties.Focus(60),
            new AppProperties.Jwt("test_jwt_secret_key_for_studyhub_minimum_32_bytes_long", 3600),
            new AppProperties.Google("cid", "csec"),
            new AppProperties.LiveKit("ws://localhost:7880", "devkey", "devsecret_studyhub_livekit_key_32_chars_min")
    ));

    @Test
    void rejectsVoiceInExamHallAndStudyCenter() {
        AuthenticatedUser user = new AuthenticatedUser(UUID.randomUUID(), "a@test.com", "Alice");

        assertThatThrownBy(() -> service.issueVoiceToken(user, ZoneType.EXAM_HALL, "exam:1"))
                .isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.issueVoiceToken(user, ZoneType.STUDY_CENTER, "study:1"))
                .isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void issuesScopedTokenInDoubtCenterAndMeetingRoom() {
        AuthenticatedUser user = new AuthenticatedUser(UUID.randomUUID(), "a@test.com", "Alice");

        VoiceGrant doubtGrant = service.issueVoiceToken(user, ZoneType.DOUBT_CENTER, "doubt:abc");
        assertThat(doubtGrant.roomName()).isEqualTo("doubt:abc");
        assertThat(doubtGrant.token()).isNotBlank();

        VoiceGrant meetingGrant = service.issueVoiceToken(user, ZoneType.MEETING_ROOM, "meeting:room-1");
        assertThat(meetingGrant.roomName()).isEqualTo("meeting:room-1");
        assertThat(meetingGrant.token()).isNotBlank();
    }
}

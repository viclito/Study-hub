package com.studyhub.voice;

import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import com.studyhub.focus.ZoneType;
import com.studyhub.voice.LiveKitTokenService.VoiceGrant;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/voice")
public class VoiceController {

    private final LiveKitTokenService tokenService;

    public VoiceController(LiveKitTokenService tokenService) {
        this.tokenService = tokenService;
    }

    @PostMapping("/token")
    public VoiceGrant requestToken(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody VoiceTokenRequest request
    ) {
        return tokenService.issueVoiceToken(principal, request.zone(), request.roomName());
    }

    public record VoiceTokenRequest(@NotNull ZoneType zone, @NotBlank String roomName) {}
}

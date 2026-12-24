package com.studyhub.push;

import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/push")
public class PushTokenController {

    private final DevicePushTokenRepository tokenRepository;

    public PushTokenController(DevicePushTokenRepository tokenRepository) {
        this.tokenRepository = tokenRepository;
    }

    public record PushTokenRequest(String token, String platform) {}

    @PostMapping("/token")
    @Transactional
    public Map<String, Object> registerToken(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestBody PushTokenRequest req
    ) {
        if (req == null || req.token() == null || req.token().trim().isEmpty()) {
            return Map.of("saved", false);
        }
        String token = req.token().trim();
        DevicePushTokenEntity entity = tokenRepository.findById(token)
                .map(existing -> {
                    existing.setUserId(principal.userId());
                    if (req.platform() != null && !req.platform().isBlank()) {
                        existing.setPlatform(req.platform().trim());
                    }
                    return existing;
                })
                .orElseGet(() -> new DevicePushTokenEntity(token, principal.userId(), req.platform()));
        tokenRepository.save(entity);
        return Map.of("saved", true);
    }

    @DeleteMapping("/token")
    @Transactional
    public Map<String, Object> unregisterToken(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestBody PushTokenRequest req
    ) {
        if (req != null && req.token() != null && !req.token().trim().isEmpty()) {
            tokenRepository.deleteByTokenAndUserId(req.token().trim(), principal.userId());
        }
        return Map.of("removed", true);
    }
}

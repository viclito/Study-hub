package com.studyhub.auth;

import com.studyhub.auth.GoogleTokenVerifierService.GoogleProfile;
import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final GoogleTokenVerifierService googleVerifier;
    private final UserRepository userRepository;
    private final JwtTokenService jwtTokenService;
    private final boolean allowGuest;

    public AuthController(
            GoogleTokenVerifierService googleVerifier,
            UserRepository userRepository,
            JwtTokenService jwtTokenService,
            @Value("${app.auth.allow-guest:false}") boolean allowGuest
    ) {
        this.googleVerifier = googleVerifier;
        this.userRepository = userRepository;
        this.jwtTokenService = jwtTokenService;
        this.allowGuest = allowGuest;
    }

    /**
     * Optional local/dev session endpoint (disabled by default in production unless
     * app.auth.allow-guest=true) enabling instant multi-tab/multi-device STOMP sync.
     */
    @PostMapping("/guest")
    @Transactional
    public AuthResponse loginGuest(@RequestBody(required = false) GuestLoginRequest request) {
        if (!allowGuest) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Guest login is disabled");
        }
        String clientKey = (request != null && request.clientKey() != null && !request.clientKey().isBlank())
                ? request.clientKey().trim().replaceAll("[^a-zA-Z0-9_-]", "")
                : UUID.randomUUID().toString();
        if (clientKey.length() > 64) {
            clientKey = clientKey.substring(0, 64);
        }
        String sub = "guest:" + clientKey;
        String email = "guest-" + clientKey.toLowerCase() + "@studyhub.local";
        String name = (request != null && request.displayName() != null && !request.displayName().isBlank())
                ? request.displayName().trim()
                : "Study Learner";
        UserRole desiredRole = (request != null && "STAFF".equalsIgnoreCase(request.role()))
                ? UserRole.STAFF
                : UserRole.STUDENT;

        UserEntity user = userRepository.findByGoogleSub(sub)
                .map(existing -> {
                    existing.setDisplayName(name);
                    existing.setRole(desiredRole);
                    return userRepository.save(existing);
                })
                .orElseGet(() -> {
                    UserEntity fresh = new UserEntity(UUID.randomUUID(), sub, email, name, null);
                    fresh.setRole(desiredRole);
                    return userRepository.save(fresh);
                });
        String jwt = jwtTokenService.issueToken(user);
        return new AuthResponse(jwt, UserSummary.from(user));
    }

    @PostMapping("/google/token")
    @Transactional
    public AuthResponse loginWithGoogleIdToken(@Valid @RequestBody IdTokenRequest request) {
        GoogleProfile profile = googleVerifier.verifyIdToken(request.idToken());
        return issueSessionForProfile(profile);
    }

    @PostMapping("/google/code")
    @Transactional
    public AuthResponse loginWithGoogleCode(@Valid @RequestBody AuthCodeRequest request) {
        GoogleProfile profile = googleVerifier.exchangeCode(
                request.code(), request.redirectUri(), request.codeVerifier());
        return issueSessionForProfile(profile);
    }

    @GetMapping("/me")
    public UserSummary me(@AuthenticationPrincipal AuthenticatedUser principal) {
        UserEntity user = userRepository.findById(principal.userId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        return UserSummary.from(user);
    }

    @PatchMapping("/me/avatar")
    @Transactional
    public UserSummary updateAvatar(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestBody Map<String, Object> avatarConfig
    ) {
        UserEntity user = userRepository.findById(principal.userId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        user.setAvatarConfig(avatarConfig);
        return UserSummary.from(userRepository.save(user));
    }

    private AuthResponse issueSessionForProfile(GoogleProfile profile) {
        UserEntity user = userRepository.findByGoogleSub(profile.sub())
                .map(existing -> {
                    existing.setEmail(profile.email());
                    existing.setDisplayName(profile.displayName());
                    existing.setAvatarUrl(profile.avatarUrl());
                    return userRepository.save(existing);
                })
                .orElseGet(() -> userRepository.save(new UserEntity(
                        UUID.randomUUID(),
                        profile.sub(),
                        profile.email(),
                        profile.displayName(),
                        profile.avatarUrl()
                )));
        String jwt = jwtTokenService.issueToken(user);
        return new AuthResponse(jwt, UserSummary.from(user));
    }

    public record GuestLoginRequest(String clientKey, String displayName, String role) {}

    public record IdTokenRequest(@NotBlank String idToken) {}

    public record AuthCodeRequest(@NotBlank String code, @NotBlank String redirectUri, String codeVerifier) {}

    public record UserSummary(
            UUID id,
            String email,
            String displayName,
            String avatarUrl,
            Map<String, Object> avatarConfig,
            int helperPoints,
            UserRole role
    ) {
        public static UserSummary from(UserEntity u) {
            return new UserSummary(
                    u.getId(), u.getEmail(), u.getDisplayName(), u.getAvatarUrl(),
                    u.getAvatarConfig(), u.getHelperPoints(), u.getRole());
        }
    }

    public record AuthResponse(String accessToken, UserSummary user) {}
}

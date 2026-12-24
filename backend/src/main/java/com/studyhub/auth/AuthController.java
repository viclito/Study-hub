package com.studyhub.auth;

import com.studyhub.auth.GoogleTokenVerifierService.GoogleProfile;
import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.ExceptionHandler;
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
    private final PasswordEncoder passwordEncoder;
    private final boolean allowGuest;
    private final String lecturerCode;

    public AuthController(
            GoogleTokenVerifierService googleVerifier,
            UserRepository userRepository,
            JwtTokenService jwtTokenService,
            PasswordEncoder passwordEncoder,
            @Value("${app.auth.allow-guest:false}") boolean allowGuest,
            @Value("${app.auth.lecturer-code:}") String lecturerCode
    ) {
        this.googleVerifier = googleVerifier;
        this.userRepository = userRepository;
        this.jwtTokenService = jwtTokenService;
        this.passwordEncoder = passwordEncoder;
        this.allowGuest = allowGuest;
        this.lecturerCode = lecturerCode == null ? "" : lecturerCode.trim();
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

    @PostMapping("/register")
    @Transactional
    public AuthResponse register(@Valid @RequestBody RegisterRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        String displayRaw = request.username().trim();
        String username = displayRaw.toLowerCase(Locale.ROOT);
        if (!username.matches("^[a-z0-9._-]{3,30}$")) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Username must be 3-30 characters (letters, numbers, dot, dash, underscore)."
            );
        }
        if (userRepository.findByEmailIgnoreCase(email).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with this email already exists.");
        }
        if (userRepository.findByUsernameIgnoreCase(username).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "That username is already taken.");
        }
        String displayName = (request.displayName() != null && !request.displayName().isBlank())
                ? request.displayName().trim()
                : displayRaw;
        UserEntity user = new UserEntity(
                UUID.randomUUID(),
                "local:" + UUID.randomUUID(),
                email,
                displayName,
                null
        );
        user.setUsername(username);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(resolveRequestedRole(request.role(), request.lecturerCode()));
        user = userRepository.save(user);
        return new AuthResponse(jwtTokenService.issueToken(user), UserSummary.from(user));
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody PasswordLoginRequest request) {
        String id = request.identifier().trim();
        UserEntity user = id.contains("@")
                ? userRepository.findByEmailIgnoreCase(id).orElse(null)
                : userRepository.findByUsernameIgnoreCase(id).orElse(null);
        if (user == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username/email or password.");
        }
        if (user.getPasswordHash() == null || user.getPasswordHash().isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "This account uses Google Sign-In. Tap Google below."
            );
        }
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username/email or password.");
        }
        return new AuthResponse(jwtTokenService.issueToken(user), UserSummary.from(user));
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> handleStatusError(ResponseStatusException ex) {
        String reason = ex.getReason() != null ? ex.getReason() : ex.getStatusCode().toString();
        return ResponseEntity.status(ex.getStatusCode()).body(Map.of("message", reason));
    }

    @PostMapping("/google/token")
    @Transactional
    public AuthResponse loginWithGoogleIdToken(@Valid @RequestBody IdTokenRequest request) {
        GoogleProfile profile = googleVerifier.verifyIdToken(request.idToken());
        return issueSessionForProfile(profile, request.role(), request.lecturerCode());
    }

    @PostMapping("/google/code")
    @Transactional
    public AuthResponse loginWithGoogleCode(@Valid @RequestBody AuthCodeRequest request) {
        GoogleProfile profile = googleVerifier.exchangeCode(
                request.code(), request.redirectUri(), request.codeVerifier());
        return issueSessionForProfile(profile, null, null);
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

    @PatchMapping("/me/role")
    @Transactional
    public AuthResponse updateRole(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestBody RoleSelectionRequest request
    ) {
        UserEntity user = userRepository.findById(principal.userId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        UserRole nextRole = resolveRequestedRole(request.role(), request.lecturerCode());
        user.setRole(nextRole);
        user = userRepository.save(user);
        return new AuthResponse(jwtTokenService.issueToken(user), UserSummary.from(user));
    }

    @org.springframework.web.bind.annotation.DeleteMapping("/me")
    @Transactional
    public Map<String, Object> deleteMyAccount(@AuthenticationPrincipal AuthenticatedUser principal) {
        UserEntity user = userRepository.findById(principal.userId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        userRepository.delete(user);
        return Map.of("deleted", true);
    }

    private UserRole resolveRequestedRole(String requestedRole, String suppliedCode) {
        if ("STAFF".equalsIgnoreCase(requestedRole) || "LECTURER".equalsIgnoreCase(requestedRole)) {
            if (!lecturerCode.isBlank()) {
                String provided = suppliedCode == null ? "" : suppliedCode.trim();
                if (!lecturerCode.equals(provided)) {
                    throw new ResponseStatusException(
                            HttpStatus.FORBIDDEN,
                            "Invalid lecturer code. Ask your admin or sign up as Student."
                    );
                }
            }
            return UserRole.STAFF;
        }
        return UserRole.STUDENT;
    }

    private AuthResponse issueSessionForProfile(
            GoogleProfile profile,
            String requestedRole,
            String suppliedCode
    ) {
        UserEntity user = userRepository.findByGoogleSub(profile.sub())
                .map(existing -> {
                    existing.setEmail(profile.email());
                    existing.setDisplayName(profile.displayName());
                    existing.setAvatarUrl(profile.avatarUrl());
                    return userRepository.save(existing);
                })
                .orElseGet(() -> {
                    UserEntity fresh = new UserEntity(
                            UUID.randomUUID(),
                            profile.sub(),
                            profile.email(),
                            profile.displayName(),
                            profile.avatarUrl()
                    );
                    fresh.setRole(resolveRequestedRole(requestedRole, suppliedCode));
                    return userRepository.save(fresh);
                });
        String jwt = jwtTokenService.issueToken(user);
        return new AuthResponse(jwt, UserSummary.from(user));
    }

    public record GuestLoginRequest(String clientKey, String displayName, String role) {}

    public record RoleSelectionRequest(String role, String lecturerCode) {}

    public record RegisterRequest(
            @NotBlank @Size(min = 3, max = 30) String username,
            @NotBlank @Email String email,
            @NotBlank @Size(min = 6, max = 100) String password,
            String displayName,
            String role,
            String lecturerCode
    ) {}

    public record PasswordLoginRequest(
            @NotBlank String identifier,
            @NotBlank String password
    ) {}

    public record IdTokenRequest(
            @NotBlank String idToken,
            String role,
            String lecturerCode
    ) {}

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

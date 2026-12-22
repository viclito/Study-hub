package com.studyhub.voice;

import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import com.studyhub.config.AppProperties;
import com.studyhub.focus.ZoneType;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.Map;
import javax.crypto.SecretKey;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class LiveKitTokenService {

    private static final long TOKEN_TTL_SECONDS = 3600;

    private final String liveKitUrl;
    private final String apiKey;
    private final SecretKey signingKey;

    public LiveKitTokenService(AppProperties properties) {
        this.liveKitUrl = properties.livekit().url();
        this.apiKey = properties.livekit().apiKey();
        this.signingKey = Keys.hmacShaKeyFor(
                properties.livekit().apiSecret().getBytes(StandardCharsets.UTF_8));
    }

    public VoiceGrant issueVoiceToken(AuthenticatedUser user, ZoneType zone, String roomName) {
        if (!zone.isVoiceAllowed()) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Voice audio is disabled in quiet zone: " + zone
            );
        }
        if (roomName == null || roomName.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Room name is required");
        }

        Instant now = Instant.now();
        String jwt = Jwts.builder()
                .issuer(apiKey)
                .subject(user.userId().toString())
                .claim("name", user.displayName())
                .claim("video", Map.of(
                        "roomJoin", true,
                        "room", roomName.trim(),
                        "canPublish", true,
                        "canSubscribe", true,
                        "canPublishData", true
                ))
                .notBefore(Date.from(now))
                .expiration(Date.from(now.plusSeconds(TOKEN_TTL_SECONDS)))
                .signWith(signingKey)
                .compact();

        return new VoiceGrant(liveKitUrl, roomName.trim(), jwt);
    }

    public record VoiceGrant(String url, String roomName, String token) {}
}

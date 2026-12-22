package com.studyhub.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app")
public record AppProperties(
        Presence presence,
        Focus focus,
        Jwt jwt,
        Google google,
        LiveKit livekit
) {
    public record Presence(String mode) {}

    public record Focus(long heartbeatTimeoutSeconds) {}

    public record Jwt(String secret, long expirationSeconds) {}

    public record Google(String clientId, String clientSecret) {}

    public record LiveKit(String url, String apiKey, String apiSecret) {}
}

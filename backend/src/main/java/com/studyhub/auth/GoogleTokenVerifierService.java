package com.studyhub.auth;

import com.studyhub.config.AppProperties;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

@Service
public class GoogleTokenVerifierService {

    private final AppProperties properties;
    private final RestClient restClient;

    public GoogleTokenVerifierService(AppProperties properties) {
        this.properties = properties;
        this.restClient = RestClient.create();
    }

    /**
     * Verifies a Google ID token issued to mobile/desktop clients and ensures the
     * audience matches our configured Google OAuth2 client ID.
     */
    @SuppressWarnings("unchecked")
    public GoogleProfile verifyIdToken(String idToken) {
        Map<String, Object> payload;
        try {
            payload = restClient.get()
                    .uri("https://oauth2.googleapis.com/tokeninfo?id_token={token}", idToken)
                    .retrieve()
                    .body(Map.class);
        } catch (RestClientResponseException ex) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Google rejected the ID token (" + ex.getStatusCode().value() + ")"
            );
        }

        String expectedClientId = properties.google().clientId() == null
                ? ""
                : properties.google().clientId().trim();
        String actualAud = payload == null ? null : asString(payload.get("aud"));
        if (payload == null || actualAud == null || !expectedClientId.equals(actualAud.trim())) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Google Client ID mismatch on server. Update Render GOOGLE_CLIENT_ID to "
                            + (actualAud == null ? "the Web Client ID" : actualAud)
            );
        }
        String sub = asString(payload.get("sub"));
        String email = asString(payload.get("email"));
        String name = asString(payload.getOrDefault("name", email));
        String picture = asString(payload.get("picture"));
        if (sub == null || email == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Incomplete Google profile");
        }
        return new GoogleProfile(sub, email, name, picture);
    }

    /**
     * Exchanges an authorization code (desktop PKCE / browser flow) for Google tokens
     * and validates the resulting ID token.
     */
    @SuppressWarnings("unchecked")
    public GoogleProfile exchangeCode(String code, String redirectUri, String codeVerifier) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("code", code);
        form.add("client_id", properties.google().clientId());
        form.add("client_secret", properties.google().clientSecret());
        form.add("redirect_uri", redirectUri);
        form.add("grant_type", "authorization_code");
        if (codeVerifier != null && !codeVerifier.isBlank()) {
            form.add("code_verifier", codeVerifier);
        }

        Map<String, Object> tokenResponse = restClient.post()
                .uri("https://oauth2.googleapis.com/token")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(Map.class);

        if (tokenResponse == null || tokenResponse.get("id_token") == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google code exchange failed");
        }
        return verifyIdToken(tokenResponse.get("id_token").toString());
    }

    private static String asString(Object val) {
        return val == null ? null : val.toString();
    }

    public record GoogleProfile(String sub, String email, String displayName, String avatarUrl) {}
}

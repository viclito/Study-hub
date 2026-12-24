package com.studyhub.push;

import com.google.auth.oauth2.GoogleCredentials;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.AndroidConfig;
import com.google.firebase.messaging.AndroidNotification;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingException;
import com.google.firebase.messaging.Message;
import com.google.firebase.messaging.MessagingErrorCode;
import com.google.firebase.messaging.Notification;
import jakarta.annotation.PostConstruct;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sends real Firebase Cloud Messaging (FCM) wake-up push notifications to Android devices
 * even when the app is completely closed or swiped away.
 */
@Service
public class FirebasePushService {

    private static final Logger log = LoggerFactory.getLogger(FirebasePushService.class);
    private static final String CALL_CHANNEL_ID = "bervic_social_calls_v1";
    private static final String MSG_CHANNEL_ID = "bervic_social_messages_v1";

    private final DevicePushTokenRepository tokenRepository;
    private final String serviceAccountJson;
    private boolean initialized = false;

    public FirebasePushService(
            DevicePushTokenRepository tokenRepository,
            @Value("${FIREBASE_SERVICE_ACCOUNT_JSON:}") String serviceAccountJson
    ) {
        this.tokenRepository = tokenRepository;
        this.serviceAccountJson = serviceAccountJson == null ? "" : serviceAccountJson.trim();
    }

    @PostConstruct
    void init() {
        if (serviceAccountJson.isEmpty()) {
            log.info("FIREBASE_SERVICE_ACCOUNT_JSON not set — FCM push notifications disabled in this environment.");
            return;
        }
        try {
            if (FirebaseApp.getApps().isEmpty()) {
                ByteArrayInputStream stream = new ByteArrayInputStream(
                        serviceAccountJson.getBytes(StandardCharsets.UTF_8));
                FirebaseOptions options = FirebaseOptions.builder()
                        .setCredentials(GoogleCredentials.fromStream(stream))
                        .build();
                FirebaseApp.initializeApp(options);
            }
            initialized = true;
            log.info("Firebase Cloud Messaging initialized successfully.");
        } catch (Exception ex) {
            log.warn("Failed to initialize Firebase Cloud Messaging: {}", ex.getMessage());
        }
    }

    @Transactional
    public void sendToUser(
            UUID userId,
            String type,
            String title,
            String body,
            boolean isCall,
            Map<String, String> extraData
    ) {
        if (!initialized || userId == null) return;
        List<DevicePushTokenEntity> tokens = tokenRepository.findByUserId(userId);
        if (tokens.isEmpty()) return;

        Map<String, String> data = new HashMap<>();
        data.put("type", type);
        data.put("title", title);
        data.put("body", body);
        data.put("isCall", isCall ? "true" : "false");
        if (extraData != null) {
            extraData.forEach((k, v) -> {
                if (k != null && v != null) data.put(k, v);
            });
        }

        for (DevicePushTokenEntity entry : tokens) {
            try {
                Message.Builder msgBuilder = Message.builder()
                        .setToken(entry.getToken())
                        .putAllData(data)
                        .setAndroidConfig(AndroidConfig.builder()
                                .setPriority(AndroidConfig.Priority.HIGH)
                                .setTtl(isCall ? 45_000L : 86_400_000L)
                                .setNotification(isCall ? null : AndroidNotification.builder()
                                        .setChannelId(MSG_CHANNEL_ID)
                                        .setColor("#F5AA08")
                                        .setDefaultSound(true)
                                        .setDefaultVibrateTimings(true)
                                        .build())
                                .build());

                // For calls we send a HIGH-priority data-only message so BervicFirebaseMessagingService
                // wakes up the phone and triggers a continuous ringing call alert + full-screen intent!
                if (!isCall) {
                    msgBuilder.setNotification(Notification.builder()
                            .setTitle(title)
                            .setBody(body)
                            .build());
                }

                FirebaseMessaging.getInstance().send(msgBuilder.build());
            } catch (FirebaseMessagingException ex) {
                MessagingErrorCode code = ex.getMessagingErrorCode();
                if (code == MessagingErrorCode.UNREGISTERED || code == MessagingErrorCode.INVALID_ARGUMENT) {
                    tokenRepository.deleteById(entry.getToken());
                } else {
                    log.warn("FCM send failed for user {}: {}", userId, ex.getMessage());
                }
            } catch (Exception ex) {
                log.warn("Unexpected FCM send error for user {}: {}", userId, ex.getMessage());
            }
        }
    }
}

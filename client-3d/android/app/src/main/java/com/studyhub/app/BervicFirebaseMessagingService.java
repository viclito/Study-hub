package com.studyhub.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Receives real FCM push notifications even when bervic Study Center is completely closed
 * or swiped away from Recents, waking the screen for incoming study calls and messages.
 */
public class BervicFirebaseMessagingService extends FirebaseMessagingService {

    static final String PREFS_NAME = "bervic_push_prefs";
    static final String KEY_FCM_TOKEN = "fcm_token";
    private static final String SOCIAL_MSG_CHANNEL_ID = "bervic_social_messages_v1";
    private static final String SOCIAL_CALL_CHANNEL_ID = "bervic_social_calls_v1";
    private static final int CALL_NOTIFICATION_ID = 7501;

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_FCM_TOKEN, token).apply();
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);
        Map<String, String> data = remoteMessage.getData();

        String type = data.getOrDefault("type", "MESSAGE");
        if ("CALL_CANCELLED".equalsIgnoreCase(type)) {
            CheckInAlarmReceiver.stopAlarmSound();
            NotificationManager mgr = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (mgr != null) {
                mgr.cancel(CALL_NOTIFICATION_ID);
            }
            return;
        }
        boolean isCall = "CALL_RING".equalsIgnoreCase(type);
        // If the app is currently in the foreground, STOMP delivers the live call & UI — skip double FCM alarm!
        if (isCall && MainActivity.isForeground) {
            return;
        }

        String title = data.get("title");
        String body = data.get("body");
        if (title == null && remoteMessage.getNotification() != null) {
            title = remoteMessage.getNotification().getTitle();
        }
        if (body == null && remoteMessage.getNotification() != null) {
            body = remoteMessage.getNotification().getBody();
        }
        if (title == null || title.isEmpty()) title = "bervic Study Center";
        if (body == null) body = "";

        ensureChannels(this);

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (isCall) {
            openIntent.putExtra("callId", data.getOrDefault("callId", ""));
            openIntent.putExtra("callerId", data.getOrDefault("callerId", ""));
            openIntent.putExtra("callerName", data.getOrDefault("callerName", ""));
            openIntent.putExtra("lobbyId", data.getOrDefault("lobbyId", ""));
            openIntent.putExtra("lobbyName", data.getOrDefault("lobbyName", ""));
        }
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        int notifId = isCall ? CALL_NOTIFICATION_ID : (7700 + (int) (Math.abs(System.currentTimeMillis()) % 250));
        PendingIntent pendingIntent = PendingIntent.getActivity(this, notifId, openIntent, flags);

        String channelId = isCall ? SOCIAL_CALL_CHANNEL_ID : SOCIAL_MSG_CHANNEL_ID;
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channelId)
                .setSmallIcon(R.drawable.ic_stat_timer)
                .setColor(0xFFF5AA08)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(isCall ? NotificationCompat.PRIORITY_MAX : NotificationCompat.PRIORITY_HIGH)
                .setCategory(isCall ? NotificationCompat.CATEGORY_CALL : NotificationCompat.CATEGORY_MESSAGE)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(!isCall)
                .setOngoing(isCall)
                .setContentIntent(pendingIntent);

        if (isCall) {
            builder.setFullScreenIntent(pendingIntent, true);
            CheckInAlarmReceiver.playSound(this, "alarm", "classic_bell", true);
            CheckInAlarmReceiver.vibratePattern(this, new long[] { 0, 500, 300, 500, 300, 500 }, true);
        }

        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.notify(notifId, builder.build());
        }
    }

    private static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager == null) return;
            if (manager.getNotificationChannel(SOCIAL_MSG_CHANNEL_ID) == null) {
                NotificationChannel msg = new NotificationChannel(
                        SOCIAL_MSG_CHANNEL_ID,
                        "Messages & Friend Alerts",
                        NotificationManager.IMPORTANCE_HIGH);
                msg.setDescription("Popup alerts for friend messages, requests, and lecturer notices");
                msg.enableVibration(true);
                msg.setShowBadge(true);
                msg.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                manager.createNotificationChannel(msg);
            }
            if (manager.getNotificationChannel(SOCIAL_CALL_CHANNEL_ID) == null) {
                NotificationChannel call = new NotificationChannel(
                        SOCIAL_CALL_CHANNEL_ID,
                        "Incoming Study Calls",
                        NotificationManager.IMPORTANCE_HIGH);
                call.setDescription("High-priority alerts for incoming friend calls and lecturer callouts");
                call.setSound(null, null); // Sound is looped cleanly by MediaPlayer without double-ringing
                call.enableVibration(true);
                call.setVibrationPattern(new long[] { 0, 500, 300, 500, 300, 500 });
                call.setShowBadge(true);
                call.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                manager.createNotificationChannel(call);
            }
        }
    }
}

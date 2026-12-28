package com.studyhub.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.messaging.FirebaseMessaging;

@CapacitorPlugin(name = "StudyTimerNotification")
public class StudyTimerNotificationPlugin extends Plugin {

    private static final String CHANNEL_ID = "bervic_study_timer";
    private static final String CHANNEL_NAME = "Active Study Timer";
    private static final String SOCIAL_MSG_CHANNEL_ID = "bervic_social_messages_v1";
    private static final String SOCIAL_CALL_CHANNEL_ID = "bervic_social_calls_v1";
    private static final int NOTIFICATION_ID = 7401;
    private static final int SOCIAL_CALL_NOTIF_ID = 7501;
    private static final int ALARM_REQUEST_CODE = 7403;

    public static void scheduleAlarm(
            Context context,
            int delaySeconds,
            int intervalSeconds,
            String zoneLabel,
            String alertMode,
            String soundId
    ) {
        if (delaySeconds <= 0) {
            cancelAlarm(context);
            return;
        }
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent intent = new Intent(context, CheckInAlarmReceiver.class);
        intent.setAction(CheckInAlarmReceiver.ACTION_TRIGGER);
        intent.putExtra(CheckInAlarmReceiver.EXTRA_ZONE_LABEL, zoneLabel);
        intent.putExtra(CheckInAlarmReceiver.EXTRA_ALERT_MODE, alertMode);
        intent.putExtra(CheckInAlarmReceiver.EXTRA_SOUND_ID, soundId);
        intent.putExtra(
                CheckInAlarmReceiver.EXTRA_INTERVAL_SECONDS,
                intervalSeconds > 0 ? intervalSeconds : delaySeconds);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pending =
                PendingIntent.getBroadcast(context, ALARM_REQUEST_CODE, intent, flags);
        long triggerAt = System.currentTimeMillis() + (delaySeconds * 1000L);
        if ("alarm".equals(alertMode) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            try {
                Intent showIntent = new Intent(context, MainActivity.class);
                PendingIntent showPending =
                        PendingIntent.getActivity(context, 7404, showIntent, flags);
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(triggerAt, showPending), pending);
                return;
            } catch (SecurityException ignored) {
                // Fall back to setAndAllowWhileIdle below
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pending);
        } else {
            am.set(AlarmManager.RTC_WAKEUP, triggerAt, pending);
        }
    }

    public static void cancelAlarm(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent intent = new Intent(context, CheckInAlarmReceiver.class);
        intent.setAction(CheckInAlarmReceiver.ACTION_TRIGGER);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pending = PendingIntent.getBroadcast(context, ALARM_REQUEST_CODE, intent, flags);
        am.cancel(pending);
        CheckInAlarmReceiver.cancelNotification(context);
    }

    private static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager == null) return;
            NotificationChannel existing = manager.getNotificationChannel(CHANNEL_ID);
            if (existing == null) {
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL_ID,
                        CHANNEL_NAME,
                        NotificationManager.IMPORTANCE_LOW);
                channel.setDescription("Shows your live study or meeting timer while minimized");
                channel.setShowBadge(false);
                channel.setSound(null, null);
                channel.enableVibration(false);
                channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                manager.createNotificationChannel(channel);
            }
        }
    }

    public static void cancelNotification(Context context) {
        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.cancel(NOTIFICATION_ID);
        }
    }

    @PluginMethod
    public void start(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.resolve();
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            JSObject ret = new JSObject();
            ret.put("shown", false);
            call.resolve(ret);
            return;
        }

        String title = call.getString("title", "bervic Study Center");
        String text = call.getString("text", "Session running");
        long elapsedSeconds = 0L;
        Integer rawElapsed = call.getInt("elapsedSeconds", 0);
        if (rawElapsed != null && rawElapsed > 0) {
            elapsedSeconds = rawElapsed.longValue();
        }

        ensureChannel(context);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pendingIntent = PendingIntent.getActivity(context, 0, openIntent, flags);

        long startWhenMs = System.currentTimeMillis() - (elapsedSeconds * 1000L);

        Notification notification = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_timer)
                .setColor(0xFFF5AA08)
                .setContentTitle(title)
                .setContentText(text)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setShowWhen(true)
                .setUsesChronometer(true)
                .setWhen(startWhenMs)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setCategory(NotificationCompat.CATEGORY_PROGRESS)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setContentIntent(pendingIntent)
                .build();

        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.notify(NOTIFICATION_ID, notification);
        }

        JSObject ret = new JSObject();
        ret.put("shown", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context context = getContext();
        if (context != null) {
            cancelNotification(context);
        }
        call.resolve();
    }

    @PluginMethod
    public void scheduleCheckIn(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.resolve();
            return;
        }
        Integer rawDelay = call.getInt("delaySeconds", 0);
        Integer rawInterval = call.getInt("intervalSeconds", rawDelay == null ? 0 : rawDelay);
        int delaySeconds = rawDelay == null ? 0 : rawDelay;
        int intervalSeconds = rawInterval == null ? delaySeconds : rawInterval;
        String zoneLabel = call.getString("zoneLabel", "Study");
        String alertMode = call.getString("alertMode", "alarm");
        String soundId = call.getString("soundId", "focus_pulse");
        scheduleAlarm(context, delaySeconds, intervalSeconds, zoneLabel, alertMode, soundId);
        JSObject ret = new JSObject();
        ret.put("scheduled", delaySeconds > 0);
        call.resolve(ret);
    }

    @PluginMethod
    public void previewSound(PluginCall call) {
        Context context = getContext();
        if (context != null) {
            String mode = call.getString("alertMode", "alarm");
            String soundId = call.getString("soundId", "gentle_chime");
            CheckInAlarmReceiver.playSound(context, mode, soundId, false);
        }
        call.resolve();
    }

    @PluginMethod
    public void playAlarmAlert(PluginCall call) {
        Context context = getContext();
        if (context != null) {
            String mode = call.getString("alertMode", "alarm");
            String soundId = call.getString("soundId", "focus_pulse");
            boolean isAlarm = "alarm".equals(mode);
            if (isAlarm || "sound".equals(mode)) {
                CheckInAlarmReceiver.playSound(context, mode, soundId, isAlarm);
            }
            if (isAlarm) {
                CheckInAlarmReceiver.vibratePattern(context, new long[] { 0, 450, 250, 450, 600 }, true);
            } else if ("vibrate".equals(mode)) {
                CheckInAlarmReceiver.vibratePattern(context, new long[] { 0, 260, 120, 260 }, false);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void stopAlarmSound(PluginCall call) {
        CheckInAlarmReceiver.stopAlarmSound();
        call.resolve();
    }

    @PluginMethod
    public void getVolumeStatus(PluginCall call) {
        Context context = getContext();
        JSObject ret = new JSObject();
        if (context != null) {
            AudioManager am = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                int alarmVol = am.getStreamVolume(AudioManager.STREAM_ALARM);
                int alarmMax = Math.max(1, am.getStreamMaxVolume(AudioManager.STREAM_ALARM));
                int notifVol = am.getStreamVolume(AudioManager.STREAM_NOTIFICATION);
                int notifMax = Math.max(1, am.getStreamMaxVolume(AudioManager.STREAM_NOTIFICATION));
                int ringerMode = am.getRingerMode();
                ret.put("alarmPercent", Math.round((alarmVol * 100f) / alarmMax));
                ret.put("notificationPercent", Math.round((notifVol * 100f) / notifMax));
                ret.put("isSilentMode", ringerMode != AudioManager.RINGER_MODE_NORMAL);
            }
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void openVolumePanel(PluginCall call) {
        Context context = getContext();
        if (context != null) {
            AudioManager am = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                String mode = call.getString("alertMode", "alarm");
                int stream = "alarm".equals(mode)
                        ? AudioManager.STREAM_ALARM
                        : AudioManager.STREAM_NOTIFICATION;
                am.adjustStreamVolume(stream, AudioManager.ADJUST_SAME, AudioManager.FLAG_SHOW_UI);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void cancelCheckIn(PluginCall call) {
        Context context = getContext();
        if (context != null) {
            cancelAlarm(context);
        }
        call.resolve();
    }

    @PluginMethod
    public void scheduleMorningAlarm(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.resolve();
            return;
        }
        int hour = call.getInt("hour", 6);
        int minute = call.getInt("minute", 0);
        double goalHours = call.getDouble("goalHours", 6.0);
        String mode = call.getString("mode", "alarm");
        String soundId = call.getString("soundId", "focus_pulse");
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        MorningAlarmReceiver.saveAndSchedule(context, hour, minute, goalHours, mode, soundId, enabled);
        JSObject ret = new JSObject();
        ret.put("scheduled", enabled);
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelMorningAlarm(PluginCall call) {
        Context context = getContext();
        if (context != null) {
            MorningAlarmReceiver.saveAndSchedule(context, 6, 0, 6.0, "alarm", "focus_pulse", false);
        }
        call.resolve();
    }

    @PluginMethod
    public void syncEveningGoal(PluginCall call) {
        Context context = getContext();
        if (context != null) {
            double goalHours = call.getDouble("goalHours", 0.0);
            int focusSeconds = call.getInt("focusSeconds", 0);
            String busyBlocksJson = call.getString("busyBlocksJson", "[]");
            boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
            EveningGoalReceiver.syncGoal(context, goalHours, focusSeconds, busyBlocksJson, enabled);
        }
        call.resolve();
    }

    private static void ensureSocialChannels(Context context) {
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

    @PluginMethod
    public void showSocialAlert(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.resolve();
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            call.resolve();
            return;
        }

        String title = call.getString("title", "bervic Study Center");
        String body = call.getString("body", "");
        boolean urgent = Boolean.TRUE.equals(call.getBoolean("urgent", false));
        boolean isCall = Boolean.TRUE.equals(call.getBoolean("isCall", false));

        ensureSocialChannels(context);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        int notifId = isCall ? SOCIAL_CALL_NOTIF_ID : (7600 + (int) (Math.abs(System.currentTimeMillis()) % 300));
        PendingIntent pendingIntent = PendingIntent.getActivity(context, notifId, openIntent, flags);

        String channelId = (urgent || isCall) ? SOCIAL_CALL_CHANNEL_ID : SOCIAL_MSG_CHANNEL_ID;
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channelId)
                .setSmallIcon(R.drawable.ic_stat_timer)
                .setColor(0xFFF5AA08)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(urgent || isCall ? NotificationCompat.PRIORITY_MAX : NotificationCompat.PRIORITY_HIGH)
                .setCategory(isCall ? NotificationCompat.CATEGORY_CALL : NotificationCompat.CATEGORY_MESSAGE)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(!isCall)
                .setOngoing(isCall)
                .setContentIntent(pendingIntent);

        if (isCall) {
            builder.setFullScreenIntent(pendingIntent, true);
        }

        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.notify(notifId, builder.build());
        }
        call.resolve();
    }

    @PluginMethod
    public void cancelSocialCall(PluginCall call) {
        Context context = getContext();
        if (context != null) {
            NotificationManager manager =
                    (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) {
                manager.cancel(SOCIAL_CALL_NOTIF_ID);
            }
        }
        CheckInAlarmReceiver.stopAlarmSound();
        call.resolve();
    }

    @PluginMethod
    public void getFcmToken(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            JSObject ret = new JSObject();
            ret.put("token", "");
            call.resolve(ret);
            return;
        }
        try {
            FirebaseMessaging.getInstance().getToken()
                    .addOnCompleteListener(task -> {
                        JSObject ret = new JSObject();
                        if (task.isSuccessful() && task.getResult() != null) {
                            String tok = task.getResult();
                            context.getSharedPreferences(BervicFirebaseMessagingService.PREFS_NAME, Context.MODE_PRIVATE)
                                    .edit()
                                    .putString(BervicFirebaseMessagingService.KEY_FCM_TOKEN, tok)
                                    .apply();
                            ret.put("token", tok);
                        } else {
                            String cached = context.getSharedPreferences(BervicFirebaseMessagingService.PREFS_NAME, Context.MODE_PRIVATE)
                                    .getString(BervicFirebaseMessagingService.KEY_FCM_TOKEN, "");
                            ret.put("token", cached);
                        }
                        call.resolve(ret);
                    });
        } catch (Exception ex) {
            JSObject ret = new JSObject();
            ret.put("token", "");
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void consumeBackgroundCheckInState(PluginCall call) {
        Context context = getContext();
        JSObject ret = new JSObject();
        if (context != null) {
            SharedPreferences prefs =
                    context.getSharedPreferences("bervic_checkin", Context.MODE_PRIVATE);
            long lastConfirmedAt = prefs.getLong("lastConfirmedAt", 0L);
            long markedAwayAt = prefs.getLong("markedAwayAt", 0L);
            long needsPromptAt = prefs.getLong("needsPromptAt", 0L);
            String markedAwayZone = prefs.getString("markedAwayZone", "");
            if (lastConfirmedAt > 0L || markedAwayAt > 0L || needsPromptAt > 0L) {
                prefs.edit()
                        .remove("lastConfirmedAt")
                        .remove("markedAwayAt")
                        .remove("needsPromptAt")
                        .remove("markedAwayZone")
                        .apply();
            }
            ret.put("lastConfirmedAt", lastConfirmedAt);
            ret.put("markedAwayAt", markedAwayAt);
            ret.put("needsPromptAt", needsPromptAt);
            ret.put("markedAwayZone", markedAwayZone);
        }
        call.resolve(ret);
    }
}

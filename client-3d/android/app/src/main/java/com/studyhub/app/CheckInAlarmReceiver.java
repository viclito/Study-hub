package com.studyhub.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

public class CheckInAlarmReceiver extends BroadcastReceiver {

    public static final String ACTION_TRIGGER = "com.studyhub.app.CHECKIN_TRIGGER";
    public static final String ACTION_CONFIRM = "com.studyhub.app.CHECKIN_CONFIRM";
    public static final String ACTION_AWAY = "com.studyhub.app.CHECKIN_AWAY";

    public static final String EXTRA_ZONE_LABEL = "zoneLabel";
    public static final String EXTRA_ALERT_MODE = "alertMode";
    public static final String EXTRA_SOUND_ID = "soundId";
    public static final String EXTRA_INTERVAL_SECONDS = "intervalSeconds";

    public static final int CHECKIN_NOTIFICATION_ID = 7402;

    private static MediaPlayer activePlayer;
    private static Vibrator activeVibrator;
    private static final Handler stopHandler = new Handler(Looper.getMainLooper());
    private static final Runnable stopRunnable = CheckInAlarmReceiver::stopAlarmSound;

    private static int rawResForSound(String soundId) {
        if ("classic_bell".equals(soundId)) return R.raw.classic_bell;
        if ("morning_marimba".equals(soundId)) return R.raw.morning_marimba;
        if ("focus_pulse".equals(soundId)) return R.raw.focus_pulse;
        return R.raw.gentle_chime;
    }

    private static String normalizeSound(String alertMode, String soundId) {
        if (soundId != null && !soundId.isEmpty()) return soundId;
        return "alarm".equals(alertMode) ? "focus_pulse" : "gentle_chime";
    }

    private static String channelIdFor(String mode, String soundId) {
        if ("alarm".equals(mode)) return "bervic_alarm_v2_" + soundId;
        if ("sound".equals(mode)) return "bervic_sound_v2_" + soundId;
        if ("vibrate".equals(mode)) return "bervic_vibrate_v2";
        return "bervic_silent_v2";
    }

    private static void ensureChannel(Context context, String mode, String soundId) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        String id = channelIdFor(mode, soundId);
        if (manager.getNotificationChannel(id) != null) return;

        Uri soundUri = Uri.parse(
                "android.resource://" + context.getPackageName() + "/" + rawResForSound(soundId));
        NotificationChannel channel;
        if ("alarm".equals(mode)) {
            channel = new NotificationChannel(id, "Check-in Alarm", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Loud repeating alarm and vibration for study check-ins");
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            // Play via MediaPlayer for reliable looping; keep channel silent so it doesn't double-play
            channel.setSound(null, attrs);
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[] { 0, 400, 180, 400, 180, 400 });
        } else if ("sound".equals(mode)) {
            channel = new NotificationChannel(id, "Check-in Sound", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Single chime for study check-ins");
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            channel.setSound(soundUri, attrs);
            channel.enableVibration(false);
        } else if ("vibrate".equals(mode)) {
            channel = new NotificationChannel(id, "Check-in Vibrate", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Vibration only for quiet library check-ins");
            channel.setSound(null, null);
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[] { 0, 260, 120, 260 });
        } else {
            channel = new NotificationChannel(id, "Check-in Silent", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Silent banner for study check-ins");
            channel.setSound(null, null);
            channel.enableVibration(false);
        }
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }

    public static synchronized void playSound(Context context, String mode, String soundId, boolean loop) {
        stopAlarmSound();
        try {
            Uri uri = Uri.parse(
                    "android.resource://" + context.getPackageName() + "/" + rawResForSound(soundId));
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(
                    new AudioAttributes.Builder()
                            .setUsage("alarm".equals(mode)
                                    ? AudioAttributes.USAGE_ALARM
                                    : AudioAttributes.USAGE_NOTIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build());
            mp.setDataSource(context.getApplicationContext(), uri);
            mp.setLooping(loop);
            mp.setOnCompletionListener(player -> {
                if (!loop) stopAlarmSound();
            });
            mp.prepare();
            mp.start();
            activePlayer = mp;
            stopHandler.removeCallbacks(stopRunnable);
            stopHandler.postDelayed(stopRunnable, loop ? 60000L : 5000L);
        } catch (Exception ignored) {
            // Fallback silently if audio device unavailable
        }
    }

    public static synchronized void stopAlarmSound() {
        stopHandler.removeCallbacks(stopRunnable);
        if (activePlayer != null) {
            try {
                if (activePlayer.isPlaying()) activePlayer.stop();
                activePlayer.release();
            } catch (Exception ignored) {
            }
            activePlayer = null;
        }
        if (activeVibrator != null) {
            try {
                activeVibrator.cancel();
            } catch (Exception ignored) {
            }
            activeVibrator = null;
        }
    }

    public static synchronized void vibratePattern(Context context, long[] pattern, boolean repeat) {
        try {
            Vibrator v = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            activeVibrator = v;
            int repeatIndex = repeat ? 0 : -1;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createWaveform(pattern, repeatIndex));
            } else {
                v.vibrate(pattern, repeatIndex);
            }
        } catch (Exception ignored) {
        }
    }

    public static void cancelNotification(Context context) {
        stopAlarmSound();
        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.cancel(CHECKIN_NOTIFICATION_ID);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();
        String zoneLabel = intent.getStringExtra(EXTRA_ZONE_LABEL);
        if (zoneLabel == null || zoneLabel.isEmpty()) zoneLabel = "Study";
        String alertMode = intent.getStringExtra(EXTRA_ALERT_MODE);
        if (alertMode == null || alertMode.isEmpty()) alertMode = "alarm";
        String soundId = normalizeSound(alertMode, intent.getStringExtra(EXTRA_SOUND_ID));
        int intervalSeconds = intent.getIntExtra(EXTRA_INTERVAL_SECONDS, 1800);

        if (ACTION_CONFIRM.equals(action)) {
            cancelNotification(context);
            context.getSharedPreferences("bervic_checkin", Context.MODE_PRIVATE)
                    .edit()
                    .putLong("lastConfirmedAt", System.currentTimeMillis())
                    .remove("markedAwayAt")
                    .remove("needsPromptAt")
                    .apply();
            if (intervalSeconds > 0) {
                StudyTimerNotificationPlugin.scheduleAlarm(
                        context, intervalSeconds, intervalSeconds, zoneLabel, alertMode, soundId);
            }
            return;
        }

        if (ACTION_AWAY.equals(action)) {
            cancelNotification(context);
            StudyTimerNotificationPlugin.cancelAlarm(context);
            StudyTimerNotificationPlugin.cancelNotification(context);
            context.getSharedPreferences("bervic_checkin", Context.MODE_PRIVATE)
                    .edit()
                    .putLong("markedAwayAt", System.currentTimeMillis())
                    .putString("markedAwayZone", zoneLabel)
                    .remove("needsPromptAt")
                    .apply();
            return;
        }

        if (!ACTION_TRIGGER.equals(action)) return;

        // Flag that the in-app "Still in {Room}?" prompt should immediately open if the user opens the app
        context.getSharedPreferences("bervic_checkin", Context.MODE_PRIVATE)
                .edit()
                .putLong("needsPromptAt", System.currentTimeMillis())
                .apply();

        // Play real repeating alarm sound + continuous vibration for the full 60s
        if ("alarm".equals(alertMode)) {
            playSound(context, "alarm", soundId, true);
            vibratePattern(context, new long[] { 0, 450, 250, 450, 600 }, true);
        } else if ("vibrate".equals(alertMode)) {
            vibratePattern(context, new long[] { 0, 260, 120, 260 }, false);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            return;
        }

        ensureChannel(context, alertMode, soundId);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(
                Intent.FLAG_ACTIVITY_SINGLE_TOP
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP
                        | Intent.FLAG_ACTIVITY_NEW_TASK);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent openPending = PendingIntent.getActivity(context, 101, openIntent, piFlags);

        Intent confirmIntent = new Intent(context, CheckInAlarmReceiver.class);
        confirmIntent.setAction(ACTION_CONFIRM);
        confirmIntent.putExtra(EXTRA_ZONE_LABEL, zoneLabel);
        confirmIntent.putExtra(EXTRA_ALERT_MODE, alertMode);
        confirmIntent.putExtra(EXTRA_SOUND_ID, soundId);
        confirmIntent.putExtra(EXTRA_INTERVAL_SECONDS, intervalSeconds);
        PendingIntent confirmPending = PendingIntent.getBroadcast(context, 102, confirmIntent, piFlags);

        Intent awayIntent = new Intent(context, CheckInAlarmReceiver.class);
        awayIntent.setAction(ACTION_AWAY);
        awayIntent.putExtra(EXTRA_ZONE_LABEL, zoneLabel);
        PendingIntent awayPending = PendingIntent.getBroadcast(context, 103, awayIntent, piFlags);

        NotificationCompat.Builder builder =
                new NotificationCompat.Builder(context, channelIdFor(alertMode, soundId))
                        .setSmallIcon(R.drawable.ic_stat_timer)
                        .setColor(0xFFF5AA08)
                        .setContentTitle("Still in " + zoneLabel + "?")
                        .setContentText("Tap Yes to keep your study timer running")
                        .setOngoing("alarm".equals(alertMode))
                        .setAutoCancel(!"alarm".equals(alertMode))
                        .setTimeoutAfter(60000L)
                        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                        .setCategory(
                                "alarm".equals(alertMode)
                                        ? NotificationCompat.CATEGORY_ALARM
                                        : NotificationCompat.CATEGORY_REMINDER)
                        .setPriority(
                                "silent".equals(alertMode)
                                        ? NotificationCompat.PRIORITY_LOW
                                        : NotificationCompat.PRIORITY_MAX)
                        .setContentIntent(openPending)
                        .addAction(0, "Yes, I'm here", confirmPending)
                        .addAction(0, "Away", awayPending);

        if ("alarm".equals(alertMode) || "sound".equals(alertMode)) {
            builder.setFullScreenIntent(openPending, true);
        }

        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.notify(CHECKIN_NOTIFICATION_ID, builder.build());
        }
    }
}

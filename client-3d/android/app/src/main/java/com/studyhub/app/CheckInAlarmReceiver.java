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
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

public class CheckInAlarmReceiver extends BroadcastReceiver {

    public static final String ACTION_TRIGGER = "com.studyhub.app.CHECKIN_TRIGGER";
    public static final String ACTION_CONFIRM = "com.studyhub.app.CHECKIN_CONFIRM";
    public static final String ACTION_AWAY = "com.studyhub.app.CHECKIN_AWAY";

    public static final String EXTRA_ZONE_LABEL = "zoneLabel";
    public static final String EXTRA_ALERT_MODE = "alertMode";
    public static final String EXTRA_INTERVAL_SECONDS = "intervalSeconds";

    public static final int CHECKIN_NOTIFICATION_ID = 7402;

    private static final String CHANNEL_ALARM = "bervic_checkin_alarm_v1";
    private static final String CHANNEL_SOUND = "bervic_checkin_sound_v1";
    private static final String CHANNEL_VIBRATE = "bervic_checkin_vibrate_v1";
    private static final String CHANNEL_SILENT = "bervic_checkin_silent_v1";

    private static String channelIdForMode(String mode) {
        if ("alarm".equals(mode)) return CHANNEL_ALARM;
        if ("sound".equals(mode)) return CHANNEL_SOUND;
        if ("vibrate".equals(mode)) return CHANNEL_VIBRATE;
        return CHANNEL_SILENT;
    }

    private static void ensureChannel(Context context, String mode) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        String id = channelIdForMode(mode);
        if (manager.getNotificationChannel(id) != null) return;

        NotificationChannel channel;
        if ("alarm".equals(mode)) {
            channel = new NotificationChannel(id, "Check-in Alarm", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Alarm sound and vibration for study presence check-ins");
            Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (sound == null) sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            channel.setSound(sound, attrs);
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[] { 0, 350, 180, 350, 180, 350 });
        } else if ("sound".equals(mode)) {
            channel = new NotificationChannel(id, "Check-in Chime", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Gentle sound for study presence check-ins");
            Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            channel.setSound(sound, attrs);
            channel.enableVibration(false);
        } else if ("vibrate".equals(mode)) {
            channel = new NotificationChannel(id, "Check-in Vibrate", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Silent vibration for quiet library check-ins");
            channel.setSound(null, null);
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[] { 0, 220, 120, 220 });
        } else {
            channel = new NotificationChannel(id, "Check-in Silent", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Silent banner for study presence check-ins");
            channel.setSound(null, null);
            channel.enableVibration(false);
        }
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }

    public static void cancelNotification(Context context) {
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
        int intervalSeconds = intent.getIntExtra(EXTRA_INTERVAL_SECONDS, 1800);

        if (ACTION_CONFIRM.equals(action)) {
            cancelNotification(context);
            context.getSharedPreferences("bervic_checkin", Context.MODE_PRIVATE)
                    .edit()
                    .putLong("lastConfirmedAt", System.currentTimeMillis())
                    .remove("markedAwayAt")
                    .apply();
            if (intervalSeconds > 0) {
                StudyTimerNotificationPlugin.scheduleAlarm(context, intervalSeconds, intervalSeconds, zoneLabel, alertMode);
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
                    .apply();
            return;
        }

        if (!ACTION_TRIGGER.equals(action)) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            return;
        }

        ensureChannel(context, alertMode);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent openPending = PendingIntent.getActivity(context, 101, openIntent, piFlags);

        Intent confirmIntent = new Intent(context, CheckInAlarmReceiver.class);
        confirmIntent.setAction(ACTION_CONFIRM);
        confirmIntent.putExtra(EXTRA_ZONE_LABEL, zoneLabel);
        confirmIntent.putExtra(EXTRA_ALERT_MODE, alertMode);
        confirmIntent.putExtra(EXTRA_INTERVAL_SECONDS, intervalSeconds);
        PendingIntent confirmPending = PendingIntent.getBroadcast(context, 102, confirmIntent, piFlags);

        Intent awayIntent = new Intent(context, CheckInAlarmReceiver.class);
        awayIntent.setAction(ACTION_AWAY);
        awayIntent.putExtra(EXTRA_ZONE_LABEL, zoneLabel);
        PendingIntent awayPending = PendingIntent.getBroadcast(context, 103, awayIntent, piFlags);

        NotificationCompat.Builder builder =
                new NotificationCompat.Builder(context, channelIdForMode(alertMode))
                        .setSmallIcon(R.drawable.ic_stat_timer)
                        .setColor(0xFFF5AA08)
                        .setContentTitle("Still in " + zoneLabel + "?")
                        .setContentText("Tap Yes to keep your study timer running")
                        .setAutoCancel(true)
                        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                        .setCategory(
                                "alarm".equals(alertMode)
                                        ? NotificationCompat.CATEGORY_ALARM
                                        : NotificationCompat.CATEGORY_REMINDER)
                        .setPriority(
                                "silent".equals(alertMode)
                                        ? NotificationCompat.PRIORITY_LOW
                                        : NotificationCompat.PRIORITY_HIGH)
                        .setContentIntent(openPending)
                        .addAction(0, "Yes, I'm here", confirmPending)
                        .addAction(0, "Away", awayPending);

        if ("alarm".equals(alertMode)) {
            Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (sound == null) sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            builder.setSound(sound);
            builder.setVibrate(new long[] { 0, 350, 180, 350, 180, 350 });
        } else if ("sound".equals(alertMode)) {
            builder.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION));
        } else if ("vibrate".equals(alertMode)) {
            builder.setVibrate(new long[] { 0, 220, 120, 220 });
        }

        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.notify(CHECKIN_NOTIFICATION_ID, builder.build());
        }
    }
}

package com.studyhub.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.widget.Toast;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.Calendar;

public class MorningAlarmReceiver extends BroadcastReceiver {

    public static final String ACTION_TRIGGER = "com.studyhub.app.MORNING_TRIGGER";
    public static final String ACTION_OPEN = "com.studyhub.app.MORNING_OPEN";
    public static final String ACTION_SNOOZE_1H = "com.studyhub.app.MORNING_SNOOZE_1H";
    public static final String ACTION_SKIP = "com.studyhub.app.MORNING_SKIP";

    public static final int MORNING_NOTIFICATION_ID = 7410;
    private static final int ALARM_REQ_CODE = 7411;
    private static final String PREFS = "bervic_morning";
    private static final String CHANNEL_ALARM = "bervic_morning_alarm_v1";
    private static final String CHANNEL_NOTIF = "bervic_morning_notif_v1";
    private static final int REPEAT_INTERVAL_MS = 5 * 60 * 1000;
    private static final long SNOOZE_1H_MS = 60L * 60L * 1000L;
    private static final int MAX_REPEATS = 12; // Stop nagging after ~1 hour

    private static void ensureChannel(Context context, boolean isAlarm) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        String id = isAlarm ? CHANNEL_ALARM : CHANNEL_NOTIF;
        if (manager.getNotificationChannel(id) != null) return;

        NotificationChannel channel;
        if (isAlarm) {
            channel = new NotificationChannel(id, "Morning Study Alarm", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("60-second repeating alarm every 5 minutes until you start studying");
            channel.setSound(null, null); // Looped cleanly by MediaPlayer for full 60s
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[] { 0, 450, 250, 450, 600 });
        } else {
            channel = new NotificationChannel(id, "Morning Study Reminder", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Pop-up reminder every 5 minutes until you start studying");
            Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            channel.setSound(sound, attrs);
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[] { 0, 250, 150, 250 });
        }
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }

    private static PendingIntent buildTriggerPending(Context context) {
        Intent intent = new Intent(context, MorningAlarmReceiver.class);
        intent.setAction(ACTION_TRIGGER);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(context, ALARM_REQ_CODE, intent, flags);
    }

    private static void scheduleAt(Context context, long triggerAtMs, boolean isAlarm) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pending = buildTriggerPending(context);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        if (isAlarm && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            try {
                Intent showIntent = new Intent(context, MainActivity.class);
                PendingIntent showPending =
                        PendingIntent.getActivity(context, 7412, showIntent, flags);
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(triggerAtMs, showPending), pending);
                return;
            } catch (SecurityException ignored) {
                // Fall back to setAndAllowWhileIdle
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pending);
        } else {
            am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pending);
        }
    }

    private static long computeNextOccurrenceMs(int hour, int minute, boolean forceTomorrow) {
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, hour);
        cal.set(Calendar.MINUTE, minute);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (forceTomorrow || cal.getTimeInMillis() <= System.currentTimeMillis() + 5000L) {
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }
        return cal.getTimeInMillis();
    }

    public static void saveAndSchedule(
            Context context,
            int hour,
            int minute,
            double goalHours,
            String mode,
            String soundId,
            boolean enabled
    ) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!enabled) {
            prefs.edit()
                    .putBoolean("enabled", false)
                    .putBoolean("nagging", false)
                    .putInt("repeats", 0)
                    .putLong("snoozedUntilMs", 0L)
                    .apply();
            cancelAlarm(context);
            return;
        }
        String normalizedMode = (mode == null || mode.isEmpty()) ? "alarm" : mode;
        String normalizedSound = (soundId == null || soundId.isEmpty()) ? "focus_pulse" : soundId;
        long existingSnooze = prefs.getLong("snoozedUntilMs", 0L);
        boolean sameSchedule =
                prefs.getBoolean("enabled", false)
                        && prefs.getInt("hour", -1) == hour
                        && prefs.getInt("minute", -1) == minute
                        && normalizedMode.equals(prefs.getString("mode", "alarm"));
        boolean keepSnooze = sameSchedule && existingSnooze > System.currentTimeMillis() + 5000L;

        prefs.edit()
                .putBoolean("enabled", true)
                .putInt("hour", hour)
                .putInt("minute", minute)
                .putFloat("goalHours", (float) goalHours)
                .putString("mode", normalizedMode)
                .putString("soundId", normalizedSound)
                .putBoolean("nagging", false)
                .putInt("repeats", 0)
                .putLong("snoozedUntilMs", keepSnooze ? existingSnooze : 0L)
                .apply();
        long nextMs = keepSnooze ? existingSnooze : computeNextOccurrenceMs(hour, minute, false);
        scheduleAt(context, nextMs, "alarm".equals(normalizedMode));
    }

    public static void cancelAlarm(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            am.cancel(buildTriggerPending(context));
        }
        cancelNotification(context);
    }

    public static void cancelNotification(Context context) {
        CheckInAlarmReceiver.stopAlarmSound();
        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.cancel(MORNING_NOTIFICATION_ID);
        }
    }

    /** Called when user opens the app — stops repeating morning nudges and schedules tomorrow. */
    public static void onAppOpened(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!prefs.getBoolean("nagging", false)) return;
        prefs.edit()
                .putBoolean("nagging", false)
                .putInt("repeats", 0)
                .putLong("snoozedUntilMs", 0L)
                .apply();
        cancelNotification(context);
        if (prefs.getBoolean("enabled", false)) {
            int hour = prefs.getInt("hour", 6);
            int minute = prefs.getInt("minute", 0);
            String mode = prefs.getString("mode", "alarm");
            scheduleAt(context, computeNextOccurrenceMs(hour, minute, true), "alarm".equals(mode));
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);

        if (ACTION_SNOOZE_1H.equals(action)) {
            long nextAt = System.currentTimeMillis() + SNOOZE_1H_MS;
            prefs.edit()
                    .putBoolean("nagging", false)
                    .putInt("repeats", 0)
                    .putLong("snoozedUntilMs", nextAt)
                    .apply();
            cancelNotification(context);
            if (prefs.getBoolean("enabled", false)) {
                String mode = prefs.getString("mode", "alarm");
                scheduleAt(context, nextAt, "alarm".equals(mode));
            }
            Toast.makeText(context, "Alarm snoozed — will ring again in 1 hour", Toast.LENGTH_SHORT).show();
            return;
        }

        if (ACTION_SKIP.equals(action) || ACTION_OPEN.equals(action)) {
            prefs.edit()
                    .putBoolean("nagging", false)
                    .putInt("repeats", 0)
                    .putLong("snoozedUntilMs", 0L)
                    .apply();
            cancelNotification(context);
            if (prefs.getBoolean("enabled", false)) {
                int hour = prefs.getInt("hour", 6);
                int minute = prefs.getInt("minute", 0);
                String mode = prefs.getString("mode", "alarm");
                scheduleAt(context, computeNextOccurrenceMs(hour, minute, true), "alarm".equals(mode));
            }
            if (ACTION_OPEN.equals(action)) {
                Intent openIntent = new Intent(context, MainActivity.class);
                openIntent.setFlags(
                        Intent.FLAG_ACTIVITY_SINGLE_TOP
                                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                                | Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(openIntent);
            }
            return;
        }

        if (!ACTION_TRIGGER.equals(action)) return;
        if (!prefs.getBoolean("enabled", false)) return;

        prefs.edit().putLong("snoozedUntilMs", 0L).apply();
        int repeats = prefs.getInt("repeats", 0);
        int hour = prefs.getInt("hour", 6);
        int minute = prefs.getInt("minute", 0);
        float goalHours = prefs.getFloat("goalHours", 6f);
        String mode = prefs.getString("mode", "alarm");
        String soundId = prefs.getString("soundId", "focus_pulse");
        boolean isAlarm = "alarm".equals(mode);

        // Schedule next 5-minute nudge until user opens app (capped at MAX_REPEATS)
        if (repeats + 1 < MAX_REPEATS) {
            prefs.edit().putBoolean("nagging", true).putInt("repeats", repeats + 1).apply();
            scheduleAt(context, System.currentTimeMillis() + REPEAT_INTERVAL_MS, isAlarm);
        } else {
            prefs.edit().putBoolean("nagging", false).putInt("repeats", 0).apply();
            scheduleAt(context, computeNextOccurrenceMs(hour, minute, true), isAlarm);
        }

        // Play full 60-second looping alarm + vibration on Alarm mode
        if (isAlarm) {
            CheckInAlarmReceiver.playSound(context, "alarm", soundId, true);
            CheckInAlarmReceiver.vibratePattern(context, new long[] { 0, 450, 250, 450, 600 }, true);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            return;
        }

        ensureChannel(context, isAlarm);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(
                Intent.FLAG_ACTIVITY_SINGLE_TOP
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP
                        | Intent.FLAG_ACTIVITY_NEW_TASK);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent openPending = PendingIntent.getActivity(context, 201, openIntent, piFlags);

        Intent snoozeIntent = new Intent(context, MorningAlarmReceiver.class);
        snoozeIntent.setAction(ACTION_SNOOZE_1H);
        PendingIntent snoozePending = PendingIntent.getBroadcast(context, 203, snoozeIntent, piFlags);

        Intent skipIntent = new Intent(context, MorningAlarmReceiver.class);
        skipIntent.setAction(ACTION_SKIP);
        PendingIntent skipPending = PendingIntent.getBroadcast(context, 202, skipIntent, piFlags);

        String goalText = (goalHours % 1 == 0)
                ? ((int) goalHours) + "h goal"
                : goalHours + "h goal";
        String title = repeats == 0 ? "Time to start studying!" : "Come in — study time!";
        String text = repeats == 0
                ? "Today's target: " + goalText + ". Start now or skip 1 hr to ring again."
                : "Reminder #" + (repeats + 1) + " · " + goalText + ". Repeats every 5 min.";

        NotificationCompat.Builder builder =
                new NotificationCompat.Builder(context, isAlarm ? CHANNEL_ALARM : CHANNEL_NOTIF)
                        .setSmallIcon(R.drawable.ic_stat_timer)
                        .setColor(0xFFF5AA08)
                        .setContentTitle(title)
                        .setContentText(text)
                        .setOngoing(isAlarm)
                        .setAutoCancel(!isAlarm)
                        .setTimeoutAfter(isAlarm ? 60000L : 4 * 60 * 1000L)
                        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                        .setCategory(isAlarm ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_REMINDER)
                        .setPriority(NotificationCompat.PRIORITY_MAX)
                        .setContentIntent(openPending)
                        .addAction(0, "Start now", openPending)
                        .addAction(0, "Skip 1 hr", snoozePending)
                        .addAction(0, "Skip today", skipPending);

        builder.setFullScreenIntent(openPending, true);

        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.notify(MORNING_NOTIFICATION_ID, builder.build());
        }
    }
}

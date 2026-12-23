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
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/**
 * Dynamic pacing reminder: calculates the latest time before 10:00 PM that the
 * student MUST resume studying to finish their remaining daily goal hours.
 * Example: 10h goal - 2h studied = 8h left -> reminds at 10:00 PM - 8h = 2:00 PM!
 */
public class EveningGoalReceiver extends BroadcastReceiver {

    public static final String ACTION_CHECK = "com.studyhub.app.EVENING_GOAL_CHECK";
    private static final int NOTIFICATION_ID = 7420;
    private static final int ALARM_REQ_CODE = 7421;
    private static final String PREFS = "bervic_goal";
    private static final String CHANNEL_ID = "bervic_goal_reminder_v1";
    private static final int DEADLINE_HOUR = 22; // 10:00 PM

    private static String todayIso() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    private static long todayAt10PmMs() {
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, DEADLINE_HOUR);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        return cal.getTimeInMillis();
    }

    private static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || manager.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel =
                new NotificationChannel(CHANNEL_ID, "Study Pace Reminder", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Reminds you in time to finish your daily study hours before 10:00 PM");
        Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
        channel.setSound(sound, attrs);
        channel.enableVibration(true);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }

    private static PendingIntent buildPending(Context context) {
        Intent intent = new Intent(context, EveningGoalReceiver.class);
        intent.setAction(ACTION_CHECK);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(context, ALARM_REQ_CODE, intent, flags);
    }

    private static void scheduleAt(Context context, long triggerAtMs) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = buildPending(context);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
        } else {
            am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
        }
    }

    public static void syncGoal(Context context, double goalHours, int focusSeconds, boolean enabled) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (!enabled || goalHours <= 0) {
            prefs.edit().putBoolean("enabled", false).apply();
            if (am != null) am.cancel(buildPending(context));
            return;
        }

        int goalSec = (int) Math.round(goalHours * 3600.0);
        int safeFocus = Math.max(0, focusSeconds);
        prefs.edit()
                .putBoolean("enabled", true)
                .putFloat("goalHours", (float) goalHours)
                .putInt("focusSeconds", safeFocus)
                .putString("date", todayIso())
                .apply();

        int remSec = Math.max(0, goalSec - safeFocus);
        if (remSec <= 0) {
            // Goal already met today — cancel today's reminder
            if (am != null) am.cancel(buildPending(context));
            return;
        }

        long now = System.currentTimeMillis();
        long deadlineMs = todayAt10PmMs();
        if (now >= deadlineMs) {
            // Past 10 PM — no more pacing alerts tonight
            if (am != null) am.cancel(buildPending(context));
            return;
        }

        // Exact smart start time = 10:00 PM minus remaining study hours!
        long latestStartMs = deadlineMs - (remSec * 1000L);
        if (latestStartMs > now + 5000L) {
            scheduleAt(context, latestStartMs);
        } else {
            // Already behind pace — schedule check shortly only if user leaves app inactive
            if (am != null) am.cancel(buildPending(context));
        }
    }

    private static String formatHm(int sec) {
        int h = sec / 3600;
        int m = (sec % 3600) / 60;
        if (h > 0) return m > 0 ? h + "h " + m + "m" : h + "h";
        return Math.max(1, m) + "m";
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION_CHECK.equals(intent.getAction())) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!prefs.getBoolean("enabled", false)) return;

        float goalHours = prefs.getFloat("goalHours", 0f);
        if (goalHours <= 0f) return;
        int goalSec = Math.round(goalHours * 3600f);
        String savedDate = prefs.getString("date", "");
        int focusSec = todayIso().equals(savedDate) ? prefs.getInt("focusSeconds", 0) : 0;
        int remSec = Math.max(0, goalSec - focusSec);
        if (remSec <= 0) return;

        long now = System.currentTimeMillis();
        long deadlineMs = todayAt10PmMs();
        if (now >= deadlineMs) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            return;
        }

        ensureChannel(context);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(
                Intent.FLAG_ACTIVITY_SINGLE_TOP
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP
                        | Intent.FLAG_ACTIVITY_NEW_TASK);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent openPending = PendingIntent.getActivity(context, 301, openIntent, flags);

        String goalText = (goalHours % 1 == 0) ? ((int) goalHours) + "h" : goalHours + "h";
        Notification notification = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_timer)
                .setColor(0xFFF5AA08)
                .setContentTitle("Start now to finish by 10:00 PM!")
                .setContentText(
                        formatHm(remSec) + " left (" + formatHm(focusSec) + "/" + goalText
                                + " done). Stay consistent!")
                .setAutoCancel(true)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setContentIntent(openPending)
                .build();

        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.notify(NOTIFICATION_ID, notification);
        }
    }
}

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
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Dynamic pacing reminder that skips all user busy/unavailable blocks.
 * Example: 8h left, busy 17:00-19:00 -> 19:00-22:00 (3h) + 12:00-17:00 (5h) => alerts at 12:00 PM!
 */
public class EveningGoalReceiver extends BroadcastReceiver {

    public static final String ACTION_CHECK = "com.studyhub.app.EVENING_GOAL_CHECK";
    private static final int NOTIFICATION_ID = 7420;
    private static final int ALARM_REQ_CODE = 7421;
    private static final String PREFS = "bervic_goal";
    private static final String CHANNEL_ID = "bervic_goal_reminder_v1";
    private static final int DEADLINE_MIN = 22 * 60; // 10:00 PM

    private static String todayIso() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    private static int parseMinutes(String hhmm) {
        if (hhmm == null) return -1;
        String[] parts = hhmm.split(":");
        if (parts.length < 2) return -1;
        try {
            return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
        } catch (NumberFormatException ex) {
            return -1;
        }
    }

    private static long computeLatestStartTodayMs(int remSec, String busyBlocksJson) {
        List<int[]> raw = new ArrayList<>();
        if (busyBlocksJson != null && !busyBlocksJson.isEmpty()) {
            try {
                JSONArray arr = new JSONArray(busyBlocksJson);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject obj = arr.optJSONObject(i);
                    if (obj == null) continue;
                    int s = Math.max(0, Math.min(DEADLINE_MIN, parseMinutes(obj.optString("start"))));
                    int e = Math.max(0, Math.min(DEADLINE_MIN, parseMinutes(obj.optString("end"))));
                    if (e > s) raw.add(new int[] { s, e });
                }
            } catch (Exception ignored) {
            }
        }
        raw.sort(Comparator.comparingInt(a -> a[0]));
        List<int[]> merged = new ArrayList<>();
        for (int[] cur : raw) {
            if (merged.isEmpty() || cur[0] > merged.get(merged.size() - 1)[1]) {
                merged.add(new int[] { cur[0], cur[1] });
            } else {
                merged.get(merged.size() - 1)[1] =
                        Math.max(merged.get(merged.size() - 1)[1], cur[1]);
            }
        }

        int neededMin = (int) Math.ceil(remSec / 60.0);
        int cursor = DEADLINE_MIN;
        for (int i = merged.size() - 1; i >= 0; i--) {
            int s = merged.get(i)[0];
            int e = merged.get(i)[1];
            if (e < cursor) {
                int avail = cursor - e;
                if (avail >= neededMin) {
                    cursor = cursor - neededMin;
                    neededMin = 0;
                    break;
                }
                neededMin -= avail;
                cursor = s;
            } else if (s < cursor) {
                cursor = s;
            }
        }
        int latestMin = neededMin > 0 ? Math.max(0, cursor - neededMin) : cursor;

        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, latestMin / 60);
        cal.set(Calendar.MINUTE, latestMin % 60);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        return cal.getTimeInMillis();
    }

    private static long todayAt10PmMs() {
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, 22);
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

    public static void syncGoal(
            Context context,
            double goalHours,
            int focusSeconds,
            String busyBlocksJson,
            boolean enabled
    ) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (!enabled || goalHours <= 0) {
            prefs.edit().putBoolean("enabled", false).apply();
            if (am != null) am.cancel(buildPending(context));
            return;
        }

        int goalSec = (int) Math.round(goalHours * 3600.0);
        int safeFocus = Math.max(0, focusSeconds);
        String safeBusy = busyBlocksJson == null ? "[]" : busyBlocksJson;
        prefs.edit()
                .putBoolean("enabled", true)
                .putFloat("goalHours", (float) goalHours)
                .putInt("focusSeconds", safeFocus)
                .putString("busyBlocksJson", safeBusy)
                .putString("date", todayIso())
                .apply();

        int remSec = Math.max(0, goalSec - safeFocus);
        if (remSec <= 0 || System.currentTimeMillis() >= todayAt10PmMs()) {
            if (am != null) am.cancel(buildPending(context));
            return;
        }

        long latestStartMs = computeLatestStartTodayMs(remSec, safeBusy);
        if (latestStartMs > System.currentTimeMillis() + 5000L) {
            scheduleAt(context, latestStartMs);
        } else {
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
        if (remSec <= 0 || System.currentTimeMillis() >= todayAt10PmMs()) return;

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
                                + " done, busy blocks skipped).")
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

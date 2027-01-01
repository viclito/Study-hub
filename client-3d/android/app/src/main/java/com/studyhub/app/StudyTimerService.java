package com.studyhub.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * Lightweight Foreground Service that holds the live SystemUI chronometer notification
 * while the user studies or attends a meeting with the app minimized.
 * Runs zero JS loops, zero 3D rendering, and zero wake locks.
 */
public class StudyTimerService extends Service {

    public static final String CHANNEL_ID = "bervic_study_timer_v2";
    private static final String LEGACY_CHANNEL_ID = "bervic_study_timer";
    private static final String CHANNEL_NAME = "Active Study Timer";
    public static final int NOTIFICATION_ID = 7401;

    public static final String ACTION_START = "com.studyhub.app.ACTION_START_STUDY_TIMER";
    public static final String ACTION_STOP = "com.studyhub.app.ACTION_STOP_STUDY_TIMER";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_TEXT = "text";
    public static final String EXTRA_START_WHEN_MS = "startWhenMs";

    private static final String PREFS_NAME = "bervic_study_timer_svc";
    private static final String KEY_ACTIVE = "active";
    private static final String KEY_TITLE = "title";
    private static final String KEY_TEXT = "text";
    private static final String KEY_START_WHEN_MS = "startWhenMs";

    public static volatile boolean isRunning = false;

    public static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager == null) return;
            // Remove the old IMPORTANCE_LOW channel so Android stops burying the timer under Silent
            if (manager.getNotificationChannel(LEGACY_CHANNEL_ID) != null) {
                manager.deleteNotificationChannel(LEGACY_CHANNEL_ID);
            }
            if (manager.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL_ID,
                        CHANNEL_NAME,
                        NotificationManager.IMPORTANCE_DEFAULT);
                channel.setDescription("Shows your live ticking study or meeting timer while minimized");
                channel.setShowBadge(false);
                channel.setSound(null, null);
                channel.enableVibration(false);
                channel.enableLights(false);
                channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                manager.createNotificationChannel(channel);
            }
        }
    }

    public static Notification buildNotification(
            Context context, String title, String text, long startWhenMs) {
        ensureChannel(context);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pendingIntent = PendingIntent.getActivity(context, 0, openIntent, flags);

        return new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_timer)
                .setColor(0xFFF5AA08)
                .setContentTitle(title)
                .setContentText(text)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setShowWhen(true)
                .setUsesChronometer(true)
                .setChronometerCountDown(false)
                .setWhen(startWhenMs)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .setContentIntent(pendingIntent)
                .build();
    }

    public static void startOrUpdate(
            Context context, String title, String text, long startWhenMs) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .putBoolean(KEY_ACTIVE, true)
                .putString(KEY_TITLE, title)
                .putString(KEY_TEXT, text)
                .putLong(KEY_START_WHEN_MS, startWhenMs)
                .apply();

        Intent intent = new Intent(context, StudyTimerService.class);
        intent.setAction(ACTION_START);
        intent.putExtra(EXTRA_TITLE, title);
        intent.putExtra(EXTRA_TEXT, text);
        intent.putExtra(EXTRA_START_WHEN_MS, startWhenMs);

        try {
            if (isRunning) {
                context.startService(intent);
            } else {
                ContextCompat.startForegroundService(context, intent);
            }
        } catch (RuntimeException ex) {
            // Fallback on Android 12+ if OS blocks starting a foreground service from background
            NotificationManager manager =
                    (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) {
                manager.notify(NOTIFICATION_ID, buildNotification(context, title, text, startWhenMs));
            }
        }
    }

    public static void stopServiceAndNotification(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_ACTIVE, false).apply();
        isRunning = false;
        try {
            context.stopService(new Intent(context, StudyTimerService.class));
        } catch (RuntimeException ignored) {
            // Ignore if already stopped
        }
        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.cancel(NOTIFICATION_ID);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);

        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            prefs.edit().putBoolean(KEY_ACTIVE, false).apply();
            isRunning = false;
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
            NotificationManager manager =
                    (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) {
                manager.cancel(NOTIFICATION_ID);
            }
            stopSelf();
            return START_NOT_STICKY;
        }

        if (intent == null && !prefs.getBoolean(KEY_ACTIVE, false)) {
            isRunning = false;
            stopSelf();
            return START_NOT_STICKY;
        }

        String title;
        String text;
        long startWhenMs;
        if (intent != null && intent.hasExtra(EXTRA_START_WHEN_MS)) {
            title = intent.getStringExtra(EXTRA_TITLE);
            text = intent.getStringExtra(EXTRA_TEXT);
            startWhenMs = intent.getLongExtra(EXTRA_START_WHEN_MS, System.currentTimeMillis());
        } else {
            title = prefs.getString(KEY_TITLE, "bervic Study Center");
            text = prefs.getString(KEY_TEXT, "Timer running in background");
            startWhenMs = prefs.getLong(KEY_START_WHEN_MS, System.currentTimeMillis());
        }
        if (title == null || title.isEmpty()) title = "bervic Study Center";
        if (text == null || text.isEmpty()) text = "Timer running in background";

        Notification notification = buildNotification(this, title, text, startWhenMs);
        int fgType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE
                ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                : 0;
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, fgType);
            isRunning = true;
        } catch (RuntimeException ex) {
            isRunning = false;
            NotificationManager manager =
                    (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) {
                manager.notify(NOTIFICATION_ID, notification);
            }
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}

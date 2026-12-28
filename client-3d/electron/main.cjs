const {
  app,
  BrowserWindow,
  desktopCapturer,
  ipcMain,
  Menu,
  Notification,
  session,
  shell,
  Tray,
  nativeImage,
} = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (process.platform === 'win32') {
  app.setAppUserModelId('com.studyhub.app');
}

const APP_NAME = 'bervic Study Center';
const DIST_DIR = path.join(__dirname, '..', 'dist');
const ICON_PATH = path.join(__dirname, 'icon.png');
const WIN_ICON_PATH = path.join(__dirname, 'icon.ico');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
};

let mainWindow = null;
let tray = null;
let staticServer = null;
let isQuitting = false;
let sessionRunning = false;
let shownTrayHint = false;

// Background morning alarm & dynamic 10 PM pacing schedulers
let morningTimer = null;
let morningConfig = null;
let morningRepeats = 0;
let morningNagging = false;
let morningSnoozedUntilMs = 0;

let eveningTimer = null;
let eveningConfig = null;

function createStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let rel = decodeURIComponent(urlPath);
      if (rel === '/' || rel === '') rel = '/index.html';
      let filePath = path.join(DIST_DIR, rel);

      if (!filePath.startsWith(DIST_DIR)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }

      try {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
        });
        fs.createReadStream(filePath).pipe(res);
      } catch {
        res.writeHead(500);
        res.end('Server error');
      }
    });

    // Prefer localhost:5173 so Google OAuth matches the authorized URI; fall back to any free port
    const tryListen = (port, host, onFail) => {
      const errorHandler = (err) => {
        server.removeListener('error', errorHandler);
        if (onFail && (err.code === 'EADDRINUSE' || err.code === 'EACCES')) {
          onFail();
        } else {
          resolve({ server, url: `http://${host}:${port}/` });
        }
      };
      server.once('error', errorHandler);
      server.listen(port, host, () => {
        server.removeListener('error', errorHandler);
        const addr = server.address();
        const actualPort = typeof addr === 'object' && addr ? addr.port : port;
        resolve({ server, url: `http://localhost:${actualPort}/` });
      });
    };

    tryListen(5173, '127.0.0.1', () => {
      tryListen(0, '127.0.0.1', null);
    });
  });
}

function focusMainWindow() {
  if (!mainWindow) return;
  if (!mainWindow.isVisible()) mainWindow.show();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
  mainWindow.flashFrame(false);
  onAppOpenedForMorning();
}

function showDesktopNotification({ title, body, silent = false, urgency = 'normal', onClick }) {
  if (!Notification.isSupported()) return false;
  try {
    const icon = fs.existsSync(ICON_PATH) ? nativeImage.createFromPath(ICON_PATH) : undefined;
    const notif = new Notification({
      title: title || APP_NAME,
      body: body || '',
      icon,
      silent: Boolean(silent),
      urgency,
      timeoutType: urgency === 'critical' ? 'never' : 'default',
    });
    notif.on('click', () => {
      focusMainWindow();
      if (typeof onClick === 'function') onClick();
    });
    notif.show();
    if (mainWindow && !mainWindow.isFocused()) {
      mainWindow.flashFrame(true);
    }
    return true;
  } catch {
    return false;
  }
}

function clearMorningTimer() {
  if (morningTimer) {
    clearTimeout(morningTimer);
    morningTimer = null;
  }
}

function computeNextMorningDelayMs(hour, minute, forceTomorrow) {
  const now = new Date();
  const target = new Date(now);
  target.setHours(hour, minute, 0, 0);
  if (forceTomorrow || target.getTime() <= now.getTime() + 5000) {
    target.setDate(target.getDate() + 1);
  }
  return Math.max(1000, target.getTime() - now.getTime());
}

function triggerMorningAlarm() {
  if (!morningConfig || !morningConfig.enabled) return;
  morningSnoozedUntilMs = 0;
  const isAlarm = morningConfig.mode === 'alarm';
  const goalText =
    morningConfig.goalHours % 1 === 0
      ? `${morningConfig.goalHours}h goal`
      : `${morningConfig.goalHours}h goal`;

  const title = morningRepeats === 0 ? 'Time to start studying!' : 'Come in — study time!';
  const body =
    morningRepeats === 0
      ? `Today's target: ${goalText}. Start now or skip 1 hr to ring again.`
      : `Reminder #${morningRepeats + 1} · ${goalText}. Repeats every 5 min.`;

  showDesktopNotification({
    title,
    body,
    silent: isAlarm, // Renderer loops the exact selected WAV tone for full 60s
    urgency: 'critical',
  });

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('desktop:alarm-trigger', {
      kind: 'morning',
      title,
      body,
      mode: morningConfig.mode || 'alarm',
      soundId: morningConfig.soundId || 'focus_pulse',
      durationMs: 60000,
    });
  }

  // Repeat every 5 minutes until user chooses Start now, Skip 1 hr, or Skip today (capped at 12 repeats ~1 hr)
  if (morningRepeats + 1 < 12) {
    morningNagging = true;
    morningRepeats += 1;
    clearMorningTimer();
    morningTimer = setTimeout(triggerMorningAlarm, 5 * 60 * 1000);
  } else {
    morningNagging = false;
    morningRepeats = 0;
    clearMorningTimer();
    morningTimer = setTimeout(
      triggerMorningAlarm,
      computeNextMorningDelayMs(morningConfig.hour, morningConfig.minute, true),
    );
  }
}

function onAppOpenedForMorning() {
  // Silence the looping WAV on window focus, keeping the in-app card visible so the user
  // can choose Start now, Skip 1 hr, or Skip today explicitly.
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('desktop:stop-alarm');
  }
}

function parseMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return -1;
  const parts = hhmm.split(':');
  if (parts.length < 2) return -1;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

function computeLatestStartTodayMs(remSec, busyBlocksJson) {
  const DEADLINE_MIN = 22 * 60;
  const raw = [];
  try {
    const arr = JSON.parse(busyBlocksJson || '[]');
    if (Array.isArray(arr)) {
      for (const b of arr) {
        if (!b || typeof b.start !== 'string' || typeof b.end !== 'string') continue;
        const rs = parseMinutes(b.start);
        const re = parseMinutes(b.end);
        if (rs < 0 || re < 0) continue;
        const s = Math.max(0, Math.min(DEADLINE_MIN, rs));
        const e = Math.max(0, Math.min(DEADLINE_MIN, re));
        if (e > s) raw.push([s, e]);
      }
    }
  } catch {
    // Ignore invalid JSON
  }
  raw.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const cur of raw) {
    if (!merged.length || cur[0] > merged[merged.length - 1][1]) {
      merged.push([cur[0], cur[1]]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], cur[1]);
    }
  }

  let neededMin = Math.ceil(remSec / 60);
  let cursor = DEADLINE_MIN;
  for (let i = merged.length - 1; i >= 0; i--) {
    const [s, e] = merged[i];
    if (e < cursor) {
      const avail = cursor - e;
      if (avail >= neededMin) {
        cursor -= neededMin;
        neededMin = 0;
        break;
      }
      neededMin -= avail;
      cursor = s;
    } else if (s < cursor) {
      cursor = s;
    }
  }
  const latestMin = neededMin > 0 ? Math.max(0, cursor - neededMin) : cursor;
  const target = new Date();
  target.setHours(Math.floor(latestMin / 60), latestMin % 60, 0, 0);
  return target.getTime();
}

function clearEveningTimer() {
  if (eveningTimer) {
    clearTimeout(eveningTimer);
    eveningTimer = null;
  }
}

function formatHm(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

function setupTray() {
  const iconFile = process.platform === 'win32' && fs.existsSync(WIN_ICON_PATH) ? WIN_ICON_PATH : ICON_PATH;
  const image = fs.existsSync(iconFile) ? nativeImage.createFromPath(iconFile) : nativeImage.createEmpty();
  tray = new Tray(image);
  tray.setToolTip(APP_NAME);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: `Open ${APP_NAME}`,
        click: () => focusMainWindow(),
      },
      { type: 'separator' },
      {
        label: 'Quit',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]),
  );
  tray.on('double-click', () => focusMainWindow());
  tray.on('click', () => focusMainWindow());
}

async function createWindow() {
  const { server, url } = await createStaticServer();
  staticServer = server;

  const iconFile = process.platform === 'win32' && fs.existsSync(WIN_ICON_PATH) ? WIN_ICON_PATH : ICON_PATH;
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 420,
    minHeight: 600,
    title: APP_NAME,
    icon: fs.existsSync(iconFile) ? iconFile : undefined,
    backgroundColor: '#FAF6F0',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  // Allow Google OAuth popups inside Electron while sending other external links to default browser
  mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    const isOAuth =
      targetUrl.includes('accounts.google.com') ||
      targetUrl.startsWith('http://localhost') ||
      targetUrl.startsWith('http://127.0.0.1');
    if (isOAuth) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 660,
          autoHideMenuBar: true,
          title: `Sign in — ${APP_NAME}`,
          parent: mainWindow,
        },
      };
    }
    shell.openExternal(targetUrl);
    return { action: 'deny' };
  });

  mainWindow.on('focus', () => {
    mainWindow.flashFrame(false);
    onAppOpenedForMorning();
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting && sessionRunning) {
      e.preventDefault();
      mainWindow.hide();
      if (!shownTrayHint) {
        shownTrayHint = true;
        showDesktopNotification({
          title: `${APP_NAME} is still running`,
          body: 'Your study timer and alarms continue in the system tray.',
          silent: true,
        });
      }
    }
  });

  await mainWindow.loadURL(url);
}

// Single-instance lock so relaunching focuses the open window
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => focusMainWindow());

  ipcMain.handle('desktop:notify', (_event, opts) => showDesktopNotification(opts || {}));
  ipcMain.on('desktop:tray-tooltip', (_event, text) => {
    if (tray && typeof text === 'string') tray.setToolTip(text);
  });
  ipcMain.on('desktop:focus-window', () => focusMainWindow());
  ipcMain.on('desktop:session-running', (_event, running) => {
    sessionRunning = Boolean(running);
  });
  ipcMain.on('desktop:schedule-morning', (_event, opts) => {
    const next = opts || null;
    if (!next || !next.enabled) {
      clearMorningTimer();
      morningConfig = null;
      morningRepeats = 0;
      morningNagging = false;
      morningSnoozedUntilMs = 0;
      return;
    }
    const sameSchedule =
      morningConfig &&
      morningConfig.enabled &&
      Number(morningConfig.hour) === Number(next.hour) &&
      Number(morningConfig.minute) === Number(next.minute) &&
      String(morningConfig.mode || 'alarm') === String(next.mode || 'alarm');
    const keepSnooze = sameSchedule && morningSnoozedUntilMs > Date.now() + 5000;
    morningConfig = next;
    morningRepeats = 0;
    morningNagging = false;
    clearMorningTimer();
    if (keepSnooze) {
      morningTimer = setTimeout(triggerMorningAlarm, morningSnoozedUntilMs - Date.now());
      return;
    }
    morningSnoozedUntilMs = 0;
    const parsedH = Number(morningConfig.hour);
    const safeH = Number.isInteger(parsedH) ? Math.max(0, Math.min(23, parsedH)) : 6;
    const parsedM = Number(morningConfig.minute);
    const safeM = Number.isInteger(parsedM) ? Math.max(0, Math.min(59, parsedM)) : 0;
    const delayMs = computeNextMorningDelayMs(safeH, safeM, false);
    morningTimer = setTimeout(triggerMorningAlarm, delayMs);
  });
  ipcMain.on('desktop:morning-snooze-1h', () => {
    clearMorningTimer();
    morningNagging = false;
    morningRepeats = 0;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:stop-alarm');
    }
    if (morningConfig && morningConfig.enabled) {
      morningSnoozedUntilMs = Date.now() + 60 * 60 * 1000;
      morningTimer = setTimeout(triggerMorningAlarm, 60 * 60 * 1000);
    }
  });
  ipcMain.on('desktop:morning-skip-today', () => {
    clearMorningTimer();
    morningNagging = false;
    morningRepeats = 0;
    morningSnoozedUntilMs = 0;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:stop-alarm');
    }
    if (morningConfig && morningConfig.enabled) {
      morningTimer = setTimeout(
        triggerMorningAlarm,
        computeNextMorningDelayMs(morningConfig.hour, morningConfig.minute, true),
      );
    }
  });
  ipcMain.on('desktop:morning-start-now', () => {
    clearMorningTimer();
    morningNagging = false;
    morningRepeats = 0;
    morningSnoozedUntilMs = 0;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:stop-alarm');
    }
    if (morningConfig && morningConfig.enabled) {
      morningTimer = setTimeout(
        triggerMorningAlarm,
        computeNextMorningDelayMs(morningConfig.hour, morningConfig.minute, true),
      );
    }
  });
  ipcMain.on('desktop:cancel-morning', () => {
    clearMorningTimer();
    morningConfig = null;
    morningNagging = false;
    morningRepeats = 0;
    morningSnoozedUntilMs = 0;
  });
  ipcMain.on('desktop:sync-evening', (_event, opts) => {
    clearEveningTimer();
    eveningConfig = opts || null;
    if (!eveningConfig || !eveningConfig.enabled || !(eveningConfig.goalHours > 0)) return;
    const goalSec = Math.round(eveningConfig.goalHours * 3600);
    const remSec = Math.max(0, goalSec - Math.max(0, Number(eveningConfig.focusSeconds) || 0));
    if (remSec <= 0) return;
    const deadline = new Date();
    deadline.setHours(22, 0, 0, 0);
    if (Date.now() >= deadline.getTime()) return;
    const latestMs = computeLatestStartTodayMs(remSec, eveningConfig.busyBlocksJson || '[]');
    if (latestMs > Date.now() + 5000) {
      eveningTimer = setTimeout(() => {
        const goalText =
          eveningConfig.goalHours % 1 === 0
            ? `${eveningConfig.goalHours}h`
            : `${eveningConfig.goalHours}h`;
        showDesktopNotification({
          title: 'Start now to finish by 10:00 PM!',
          body: `${formatHm(remSec)} left (${formatHm(eveningConfig.focusSeconds || 0)}/${goalText} done, busy blocks skipped).`,
          urgency: 'critical',
        });
      }, latestMs - Date.now());
    }
  });

  app.whenReady().then(() => {
    // Allow getDisplayMedia() screen sharing inside the Electron desktop app
    if (session.defaultSession && typeof session.defaultSession.setDisplayMediaRequestHandler === 'function') {
      session.defaultSession.setDisplayMediaRequestHandler(
        async (_request, callback) => {
          try {
            const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] });
            if (sources.length > 0) {
              callback({ video: sources[0] });
            } else {
              callback({});
            }
          } catch {
            callback({});
          }
        },
        { useSystemPicker: true },
      );
    }
    setupTray();
    createWindow();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    clearMorningTimer();
    clearEveningTimer();
    if (staticServer) {
      try {
        staticServer.close();
      } catch {
        // Ignore
      }
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}

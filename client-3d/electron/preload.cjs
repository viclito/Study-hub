const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bervicDesktop', {
  isDesktop: true,
  showNotification: (opts) => ipcRenderer.invoke('desktop:notify', opts),
  setTrayTooltip: (text) => ipcRenderer.send('desktop:tray-tooltip', text),
  focusWindow: () => ipcRenderer.send('desktop:focus-window'),
  setSessionRunning: (running) => ipcRenderer.send('desktop:session-running', Boolean(running)),
  scheduleMorningAlarm: (opts) => ipcRenderer.send('desktop:schedule-morning', opts),
  cancelMorningAlarm: () => ipcRenderer.send('desktop:cancel-morning'),
  snoozeMorning1h: () => ipcRenderer.send('desktop:morning-snooze-1h'),
  skipMorningToday: () => ipcRenderer.send('desktop:morning-skip-today'),
  startMorningNow: () => ipcRenderer.send('desktop:morning-start-now'),
  syncEveningGoal: (opts) => ipcRenderer.send('desktop:sync-evening', opts),
  onAlarmTrigger: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on('desktop:alarm-trigger', listener);
    return () => ipcRenderer.removeListener('desktop:alarm-trigger', listener);
  },
  onStopAlarm: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('desktop:stop-alarm', listener);
    return () => ipcRenderer.removeListener('desktop:stop-alarm', listener);
  },
});

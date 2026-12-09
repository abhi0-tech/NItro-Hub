import { app, BrowserWindow, ipcMain, shell, Tray, Menu, nativeImage, Notification, dialog, screen } from 'electron';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { exec, execFile, spawn } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import { ServiceClient } from './main/hardware/service-client.js';
import {
  scanInstalledGames,
  extractExeIcon,
  fetchCoverArt,
  fetchGameIcon,
  findSteamAppIdByGame,
  findRiotClientPath,
  findBattleNetPath,
  findGogGalaxyPath,
} from './main/game-scanner.js';

const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const service = new ServiceClient();
let mainWindow = null;
let osdWindow = null;
let osdHideTimer = null;
let osdHideFinishTimer = null;
let tray = null;
let isQuitting = false;
let unsubscribeService = null;
let serviceConnected = false;
let lastServiceError = null;
let latestGpuMhz = 0;
let lastGpuPollAt = 0;
let latestSnapshot = null;
let latestOperatingMode = 'Balanced';
let startupModeApplied = false;
let senseHookProc = null;
let isForegroundFullscreen = false;
let lastOnAcPower = null;
let activeAppRuleExe = null;
let savedPreAppProfile = null;
let appWatcherTimer = null;
const debugLogs = [];
function userError(code, message) {
  return `${message} (Error ${code})`;
}

function getServiceExePath() {
  return app.isPackaged
    ? path.join(path.dirname(app.getPath('exe')), 'nitro-service', 'NitroHubService.exe')
    : path.join(__dirname, 'service-publish', 'NitroHubService.exe');
}

function stopSenseKeyHook() {
  isForegroundFullscreen = false;
  if (!senseHookProc) return;
  try { senseHookProc.kill(); } catch {}
  senseHookProc = null;
}

function startSenseKeyHook(restart = false) {
  if (restart && senseHookProc) stopSenseKeyHook();
  if (senseHookProc) return;
  const exe = getServiceExePath();
  if (!fs.existsSync(exe)) return;
  try {
    const prefs = readPrefs();
    const appExe = app.isPackaged ? app.getPath('exe') : process.execPath;
    const args = prefs.senseKeyOverride ? ['--sense-hook', '--launch-app', appExe] : ['--sense-hook'];
    const proc = spawn(exe, args, {
      windowsHide: true,
      detached: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    proc.unref();
    senseHookProc = proc;
    let buf = '';
    proc.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed === 'SENSE_SHIFT_KEY') {
          const p = readPrefs();
          if (p.senseKeyOverride && p.modeSwitchHotkeyEnabled !== false) {
            cycleOperatingMode().catch(() => {});
          }
        } else if (trimmed === 'SENSE_KEY') {
          const p = readPrefs();
          if (!p.senseKeyOverride) continue;
          if (p.senseKeySingleAction === 'cycle' && p.modeSwitchHotkeyEnabled !== false) {
            cycleOperatingMode().catch(() => {});
          } else {
            showMainWindow();
          }
        } else if (trimmed.startsWith('FULLSCREEN ')) {
          isForegroundFullscreen = trimmed === 'FULLSCREEN 1';
          if (isForegroundFullscreen && osdWindow && !osdWindow.isDestroyed()) {
            osdWindow.hide();
          }
        } else if (trimmed.startsWith('LOCK_KEY ')) {
          const p = readPrefs();
          if (p.lockKeysOsdEnabled !== false) {
            const parts = trimmed.split(/\s+/);
            const key = parts[1];
            const on = parts[2] === '1';
            showLockOsd({ key, on });
          }
        }
      }
    });
    proc.on('exit', () => {
      if (senseHookProc === proc) {
        senseHookProc = null;
        isForegroundFullscreen = false;
      }
    });
    proc.on('error', () => {
      if (senseHookProc === proc) senseHookProc = null;
    });
  } catch {}
}

function syncSenseKeyHook(restart = false) {
  const prefs = readPrefs();
  const needed = Boolean(prefs.senseKeyOverride || prefs.lockKeysOsdEnabled !== false);
  if (needed) startSenseKeyHook(restart);
  else stopSenseKeyHook();
}

function addDebugLog(level, category, message) {
  const now = new Date();
  const timestamp = now.toTimeString().slice(0, 8) + '.' + String(now.getMilliseconds()).padStart(3, '0');
  const entry = { timestamp, level, category, message: String(message) };
  debugLogs.push(entry);
  if (debugLogs.length > 250) debugLogs.shift();
  sendToRenderer('nitro:log', entry);
}

const getHackbgrtDir = () => (app.isPackaged
  ? path.join(process.resourcesPath, 'hackbgrt')
  : path.join(__dirname, 'hackbgrt'));

function getHostMetrics() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const ramUsage = totalMem > 0 ? Math.round(((totalMem - freeMem) / totalMem) * 100) : 0;
  const cpus = os.cpus();
  const cpuMhz = cpus?.[0]?.speed || 0;
  return { ramUsage, cpuMhz, gpuMhz: latestGpuMhz };
}

async function pollGpuMhzIfAwake(gpuAsleep) {
  if (gpuAsleep) {
    latestGpuMhz = 0;
    return;
  }
  const now = Date.now();
  if (now - lastGpuPollAt < 2000) return;
  lastGpuPollAt = now;
  try {
    const { stdout } = await execFileAsync(
      'nvidia-smi',
      ['--query-gpu=clocks.gr', '--format=csv,noheader,nounits'],
      { windowsHide: true, timeout: 1500 }
    );
    const val = parseInt(String(stdout).trim().split(/\r?\n/)[0], 10);
    if (Number.isFinite(val)) latestGpuMhz = val;
  } catch {
    // nvidia-smi unavailable or GPU asleep
  }
}

async function ensureWindowsService() {
  // Fast-path: if NitroHubService is already running, connect immediately without spawning sc.exe
  try {
    const ping = await service.ping();
    if (ping?.ok === true) {
      lastServiceError = null;
      addDebugLog('Information', 'Electron', `Service ping OK (engineState=${ping?.engineState})`);
      return { ok: true, engineState: ping?.engineState };
    }
  } catch {
    // Not yet reachable; fall through to SCM check/start
  }

  if (!app.isPackaged) {
    const devExe = path.join(__dirname, 'service-publish', 'NitroHubService.exe');
    if (!fs.existsSync(devExe)) {
      lastServiceError = 'Dev service not built. Run: npm run build-service';
      addDebugLog('Warning', 'Electron', lastServiceError);
      return { ok: false, error: lastServiceError };
    }
    try {
      await execFileAsync('sc.exe', ['query', 'NitroHubService'], { windowsHide: true });
    } catch {
      try {
        await execFileAsync('sc.exe', [
          'create', 'NitroHubService',
          'binPath=', `"${devExe}"`,
          'start=', 'auto',
          'DisplayName=', 'Nitro Hub Hardware Service',
          'obj=', 'LocalSystem',
          'type=', 'own',
        ], { windowsHide: true });
        addDebugLog('Information', 'Electron', 'Registered dev NitroHubService');
      } catch (err) {
        addDebugLog('Warning', 'Electron', `Dev sc create failed: ${err.message}`);
      }
    }
  } else {
    try {
      await execFileAsync('sc.exe', ['query', 'NitroHubService'], { windowsHide: true });
    } catch (err) {
      lastServiceError = 'NitroHubService is not installed in Windows SCM. Please reinstall with the setup wizard.';
      addDebugLog('Error', 'Electron', `${lastServiceError} (${err.message})`);
    }
  }

  await execFileAsync('sc.exe', ['start', 'NitroHubService'], { windowsHide: true }).catch(err => {
    const msg = String(err.message);
    if (!msg.includes('already been started') && !msg.includes('1056')) {
      addDebugLog('Warning', 'Electron', `sc start: ${msg}`);
    }
  });

  try {
    const ping = await service.ping();
    lastServiceError = null;
    addDebugLog('Information', 'Electron', `Service ping OK (engineState=${ping?.engineState})`);
    return { ok: ping?.ok === true, engineState: ping?.engineState };
  } catch (error) {
    lastServiceError = error.message;
    addDebugLog('Error', 'Electron', `Service unreachable: ${error.message}`);
    return { ok: false, error: error.message };
  }
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function startServiceSubscription() {
  if (unsubscribeService) unsubscribeService();
  unsubscribeService = service.subscribe({
    onConnected: () => {
      serviceConnected = true;
      lastServiceError = null;
      addDebugLog('Information', 'IPC', 'Connected to NitroHubService (127.0.0.1:47631)');
      sendToRenderer('nitro:service-status', { connected: true });
    },
    onDisconnected: () => {
      const wasConnected = serviceConnected;
      serviceConnected = false;
      if (wasConnected) addDebugLog('Warning', 'IPC', 'Disconnected from NitroHubService');
      sendToRenderer('nitro:service-status', { connected: false });
    },
    onLogs: (logs) => {
      for (const entry of logs) {
        debugLogs.push(entry);
        if (debugLogs.length > 250) debugLogs.shift();
      }
      sendToRenderer('nitro:logs-init', debugLogs);
    },
    onLog: (entry) => {
      debugLogs.push(entry);
      if (debugLogs.length > 250) debugLogs.shift();
      sendToRenderer('nitro:log', entry);
    },
    onSnapshot: (snapshot) => {
      latestSnapshot = snapshot;
      const mode = snapshot?.latest?.operatingMode || snapshot?.settings?.profile?.operatingMode;
      if (mode && mode !== latestOperatingMode) {
        latestOperatingMode = mode;
        updateTrayMenu();
      } else if (tray) {
        updateTrayMenu();
      }
      // On first connect after startup, re-apply the user's last saved operating mode if firmware/NitroSense reset it
      if (!startupModeApplied) {
        startupModeApplied = true;
        const prefs = readPrefs();
        const savedMode = prefs.savedOperatingMode;
        const supported = snapshot?.capabilities?.operatingModes || [];
        if (savedMode && supported.includes(savedMode) && mode !== savedMode) {
          const baseProfile = snapshot?.settings?.profile || { mode: 'Auto', operatingMode: savedMode };
          service.setProfile({ ...baseProfile, operatingMode: savedMode }).catch(() => {});
        }
      }
      sendToRenderer('nitro:snapshot-update', snapshot);
    },
    onTelemetry: (telemetry) => {
      pollGpuMhzIfAwake(telemetry?.gpuAsleep);
      if (telemetry?.operatingMode && telemetry.operatingMode !== latestOperatingMode) {
        latestOperatingMode = telemetry.operatingMode;
        updateTrayMenu();
      }
      if (typeof telemetry?.onAcPower === 'boolean' && telemetry.onAcPower !== lastOnAcPower) {
        lastOnAcPower = telemetry.onAcPower;
        scheduleRefreshRateOnPowerChange(telemetry.onAcPower);
      }
      const host = getHostMetrics();
      sendToRenderer('nitro:telemetry', {
        ...telemetry,
        ...host,
        cpuMhz: telemetry?.cpuMhz > 0 ? telemetry.cpuMhz : host.cpuMhz,
      });
    },
    onNotice: (notice) => {
      if (readPrefs().modeSwitchHotkeyEnabled !== false) {
        if (notice?.kind === 'OperatingModeSwitchedByKey') {
          showModeOsd({ mode: notice.operatingMode || latestOperatingMode, powerLimit: notice.powerLimit });
        } else if (notice?.kind === 'TurboUnavailable') {
          showModeOsd({ mode: 'Turbo', unavailable: true, powerLimit: notice.powerLimit });
        }
      }
      if (readPrefs().lockKeysOsdEnabled !== false && notice?.kind === 'WindowsKeyToggled') {
        showLockOsd({ key: 'WIN', on: notice.detail === 'Locked' });
      }
      sendToRenderer('nitro:notice', notice);
    },
    onRebuilt: (snapshot) => {
      latestSnapshot = snapshot;
      const mode = snapshot?.latest?.operatingMode || snapshot?.settings?.profile?.operatingMode;
      if (mode) {
        latestOperatingMode = mode;
        updateTrayMenu();
      }
      sendToRenderer('nitro:snapshot-update', snapshot);
    },
    onSettings: (settings) => {
      if (latestSnapshot && settings) {
        latestSnapshot = { ...latestSnapshot, settings };
        const mode = settings?.profile?.operatingMode;
        if (mode && mode !== latestOperatingMode) {
          latestOperatingMode = mode;
          updateTrayMenu();
        }
      }
      sendToRenderer('nitro:settings', settings);
    },
    onSenseKey: () => {
      const prefs = readPrefs();
      if (!prefs.senseKeyOverride) return;
      if (prefs.senseKeySingleAction === 'cycle' && prefs.modeSwitchHotkeyEnabled !== false) {
        cycleOperatingMode().catch(() => {});
      } else {
        showMainWindow();
      }
    },
  });
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  app.focus({ steal: true });
  mainWindow.focus();
  mainWindow.moveTop();
  setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setAlwaysOnTop(false);
    }
  }, 150);
}

function getAssetOnDisk(filename) {
  if (app.isPackaged) {
    const resPath = path.join(process.resourcesPath, filename);
    if (fs.existsSync(resPath)) return resPath;
  }
  return path.join(__dirname, filename);
}

function updateTrayMenu() {
  if (!tray) return;
  const modes = latestSnapshot?.capabilities?.operatingModes?.length
    ? latestSnapshot.capabilities.operatingModes
    : ['Quiet', 'Balanced', 'Performance'];
  const currentMode = latestOperatingMode
    || latestSnapshot?.latest?.operatingMode
    || latestSnapshot?.settings?.profile?.operatingMode
    || 'Balanced';

  const modeSubmenu = modes.map((mode) => ({
    label: mode,
    type: 'radio',
    checked: currentMode === mode,
    click: async () => {
      latestOperatingMode = mode;
      updateTrayMenu();
      const prefs = readPrefs();
      writePrefs({ ...prefs, savedOperatingMode: mode });
      try {
        const curProfile = latestSnapshot?.settings?.profile || {
          mode: 'Auto',
          operatingMode: mode,
        };
        await service.setProfile({ ...curProfile, operatingMode: mode });
      } catch (err) {
        addDebugLog('Warning', 'Tray', `Failed to switch mode to ${mode}: ${err.message}`);
      }
    },
  }));

  const contextMenu = Menu.buildFromTemplate([
    { label: 'Open Nitro Hub', click: showMainWindow },
    { type: 'separator' },
    {
      label: `Scenario Mode (${currentMode})`,
      submenu: modeSubmenu,
    },
    { type: 'separator' },
    { label: 'Quit Nitro Hub', click: () => { isQuitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(contextMenu);
}

const startedAtLogin = process.argv.includes('--startup');

function getPrefsPath() {
  return path.join(app.getPath('userData'), 'app-prefs.json');
}

function readPrefs() {
  try {
    return JSON.parse(fs.readFileSync(getPrefsPath(), 'utf8'));
  } catch {
    return {};
  }
}

function writePrefs(next) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(getPrefsPath(), JSON.stringify(next, null, 2), 'utf8');
  } catch {}
}

async function clearRegistryAutoStart() {
  try {
    app.setLoginItemSettings({ openAtLogin: false });
    app.setLoginItemSettings({ openAtLogin: false, path: app.getPath('exe'), args: ['--startup'] });
  } catch {}
}

async function ensureDefaultAutoStart() {
  await clearRegistryAutoStart();
  const prefs = readPrefs();
  if (!prefs.autoStartInitialized) {
    if (app.isPackaged) {
      let hasTask = false;
      try {
        const { stdout } = await execFileAsync('schtasks.exe', ['/Query', '/TN', 'NitroHubAutoStart', '/FO', 'LIST'], { windowsHide: true });
        hasTask = /Status:\s*(Ready|Running)/i.test(stdout);
      } catch {}
      if (!hasTask) {
        try {
          await execFileAsync('schtasks.exe', [
            '/Create', '/TN', 'NitroHubAutoStart',
            '/TR', `"${app.getPath('exe')}" --startup`,
            '/SC', 'ONLOGON', '/F',
          ], { windowsHide: true });
        } catch {}
      }
    }
    writePrefs({ ...prefs, autoStartInitialized: true });
  }
}

function createTray() {
  if (tray) return;
  const icoPath = getAssetOnDisk('applogo.ico');
  const pngPath = getAssetOnDisk('applogo.png');
  const iconArg = fs.existsSync(icoPath)
    ? icoPath
    : nativeImage.createFromPath(pngPath).resize({ width: 32, height: 32 });
  tray = new Tray(iconArg);
  tray.setToolTip('Nitro Hub');
  updateTrayMenu();
  tray.on('click', showMainWindow);
  tray.on('double-click', showMainWindow);
}

function createWindow() {
  try { os.setPriority(os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch {}
  ensureDefaultAutoStart();
  const prefs = readPrefs();
  syncSenseKeyHook();
  const startupPrefs = readPrefs();
  if (startupPrefs.bluelightEnabled && Number(startupPrefs.bluelightLevel) > 0) {
    applyBluelightShield(true, Number(startupPrefs.bluelightLevel)).catch(() => {});
  }
  if (prefs.disableCpuBoost) applyCpuBoostDisabled(true).catch(() => {});
  syncAppProfileWatcher();

  const savedBounds = prefs.windowBounds && typeof prefs.windowBounds === 'object' ? prefs.windowBounds : null;
  const winWidth = Number.isFinite(savedBounds?.width) && savedBounds.width >= 1100 ? savedBounds.width : 1280;
  const winHeight = Number.isFinite(savedBounds?.height) && savedBounds.height >= 800 ? savedBounds.height : 850;
  const hasPos = Number.isFinite(savedBounds?.x) && Number.isFinite(savedBounds?.y);

  const win = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    ...(hasPos ? { x: savedBounds.x, y: savedBounds.y } : {}),
    minWidth: 1100,
    minHeight: 800,
    show: !startedAtLogin,
    backgroundColor: '#030508',
    icon: getAssetOnDisk('applogo.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
    autoHideMenuBar: true,
    resizable: true,
    frame: false,
    titleBarStyle: 'hidden',
  });

  mainWindow = win;
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    const allowed = app.isPackaged ? url.startsWith('file://') : url.startsWith('http://localhost:5173');
    if (!allowed) event.preventDefault();
  });
  if (!startedAtLogin) {
    if (savedBounds?.isMaximized) win.maximize();
    win.show();
  }
  createTray();

  const saveWindowBounds = () => {
    if (!win || win.isDestroyed()) return;
    try {
      const bounds = win.getNormalBounds();
      writePrefs({
        ...readPrefs(),
        windowBounds: {
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
          isMaximized: win.isMaximized(),
        },
      });
    } catch {}
  };
  let boundsTimer = null;
  const scheduleSaveBounds = () => {
    if (boundsTimer) clearTimeout(boundsTimer);
    boundsTimer = setTimeout(saveWindowBounds, 300);
  };
  win.on('resize', scheduleSaveBounds);
  win.on('move', scheduleSaveBounds);
  win.on('maximize', scheduleSaveBounds);
  win.on('unmaximize', scheduleSaveBounds);

  win.on('close', (e) => {
    saveWindowBounds();
    if (!isQuitting) {
      e.preventDefault();
      sendToRenderer('nitro:request-close', {});
    }
  });

  if (app.isPackaged) {
    win.loadFile(path.join(__dirname, 'dist/index.html'));
  } else {
    win.loadURL('http://localhost:5173');
  }

  win.webContents.once('did-finish-load', async () => {
    console.log('[Main] UI Ready. Connecting to NitroHubService (HubEngine)...');
    await ensureWindowsService();
    startServiceSubscription();
  });
}

// --- NITRO HUB IPC HANDLERS ---

ipcMain.handle('nitro:snapshot', async () => {
  try {
    const res = await service.getSnapshot();
    if (res?.ok && res.snapshot) {
      return { ok: true, connected: true, snapshot: res.snapshot, host: getHostMetrics() };
    }
    return { ok: false, connected: serviceConnected, error: res?.error || 'Snapshot unavailable' };
  } catch (err) {
    return { ok: false, connected: false, error: err.message };
  }
});

ipcMain.handle('nitro:set-profile', async (_event, profile) => {
  if (!profile || typeof profile !== 'object') throw new Error('Invalid profile');
  if (profile.operatingMode) {
    latestOperatingMode = profile.operatingMode;
    updateTrayMenu();
    const prefs = readPrefs();
    writePrefs({ ...prefs, savedOperatingMode: profile.operatingMode });
  }
  return service.setProfile(profile);
});

ipcMain.handle('nitro:set-lighting', async (_event, lighting) => {
  if (!lighting || typeof lighting !== 'object') throw new Error('Invalid lighting');
  return service.setLighting(lighting);
});

ipcMain.handle('nitro:set-keyboard', async (_event, keyboard) => {
  if (!keyboard || typeof keyboard !== 'object') throw new Error('Invalid keyboard');
  return service.setKeyboard(keyboard);
});

ipcMain.handle('nitro:set-power', async (_event, power) => {
  if (!power || typeof power !== 'object') throw new Error('Invalid power');
  return service.setPower(power);
});

ipcMain.handle('nitro:set-gpu-mode', async (_event, mode) => {
  if (!['Hybrid', 'Discrete', 'Automatic'].includes(mode)) throw new Error('Invalid GPU mode');
  const res = await service.setGpuMode(mode);
  if (res?.ok && res?.snapshot) {
    latestSnapshot = res.snapshot;
    sendToRenderer('nitro:snapshot-update', res.snapshot);
  }
  return res;
});

ipcMain.handle('restart-pc', async () => {
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'question',
    buttons: ['Restart Now', 'Cancel'],
    defaultId: 0,
    cancelId: 1,
    title: 'Restart Required',
    message: 'Restart your PC now to apply the GPU MUX mode change?',
    detail: 'Make sure any unsaved work is saved before restarting.',
  });
  if (response !== 0) return { ok: false, cancelled: true };
  await execFileAsync('shutdown.exe', ['/r', '/t', '0'], { windowsHide: true });
  return { ok: true };
});

ipcMain.handle('nitro:start-dust-defender', async () => service.startDustDefender());

ipcMain.handle('nitro:read-battery-health', async () => service.readBatteryHealth());

ipcMain.handle('nitro:start-battery-calibration', async () => service.startBatteryCalibration());

ipcMain.handle('nitro:stop-battery-calibration', async () => service.stopBatteryCalibration());

function getTempCleanupDirs() {
  const dirs = [];
  try {
    const userTemp = os.tmpdir();
    if (userTemp && fs.existsSync(userTemp)) dirs.push(userTemp);
  } catch {}
  const winTemp = 'C:\\Windows\\Temp';
  try {
    if (fs.existsSync(winTemp) && !dirs.some(d => d.toLowerCase() === winTemp.toLowerCase())) {
      dirs.push(winTemp);
    }
  } catch {}
  return dirs;
}

function scanDirBytesSafe(dirPath, maxEntries = 6000) {
  let bytes = 0;
  let count = 0;
  const stack = [dirPath];
  while (stack.length > 0 && count < maxEntries) {
    const cur = stack.pop();
    let entries;
    try { entries = fs.readdirSync(cur, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (count >= maxEntries) break;
      count++;
      const full = path.join(cur, entry.name);
      try {
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.isFile()) {
          const st = fs.statSync(full);
          bytes += st.size || 0;
        }
      } catch {}
    }
  }
  return bytes;
}

function cleanDirFilesSafe(dirPath, maxEntries = 6000) {
  let freed = 0;
  let count = 0;
  const stack = [dirPath];
  while (stack.length > 0 && count < maxEntries) {
    const cur = stack.pop();
    let entries;
    try { entries = fs.readdirSync(cur, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (count >= maxEntries) break;
      count++;
      const full = path.join(cur, entry.name);
      try {
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.isFile()) {
          const st = fs.statSync(full);
          const sz = st.size || 0;
          fs.unlinkSync(full);
          freed += sz;
        }
      } catch {}
    }
  }
  return freed;
}

ipcMain.handle('health:get-storage-ram', async () => {
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedPercent = totalBytes > 0 ? Math.round(((totalBytes - freeBytes) / totalBytes) * 1000) / 10 : 0;

  let disks = [];
  let ramSpeedMhz = null;
  try {
    const script = `
      $ErrorActionPreference = 'SilentlyContinue'
      $phys = @(Get-PhysicalDisk | Select-Object DeviceId, FriendlyName, MediaType, BusType, HealthStatus, OperationalStatus, Size)
      $diskToParts = @{}
      $logicals = @(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3")
      $parts = @(Get-Partition | Where-Object { $_.DriveLetter })
      foreach ($p in $parts) {
        $dId = [string]$p.DiskNumber
        if (-not $diskToParts.ContainsKey($dId)) { $diskToParts[$dId] = @() }
        $ld = $logicals | Where-Object { $_.DeviceID -eq ($p.DriveLetter + ':') } | Select-Object -First 1
        if ($ld) {
          $diskToParts[$dId] += @{
            letter = ($p.DriveLetter + ':')
            label = [string]$ld.VolumeName
            freeBytes = [int64]$ld.FreeSpace
            totalBytes = [int64]$ld.Size
          }
        }
      }
      $diskOut = @()
      foreach ($d in $phys) {
        $id = [string]$d.DeviceId
        $vols = if ($diskToParts.ContainsKey($id)) { $diskToParts[$id] } else { @() }
        $diskOut += @{
          id = $id
          name = [string]$d.FriendlyName
          mediaType = [string]$d.MediaType
          busType = [string]$d.BusType
          healthStatus = [string]$d.HealthStatus
          operationalStatus = [string]$d.OperationalStatus
          sizeBytes = [int64]$d.Size
          volumes = @($vols)
        }
      }
      if ($diskOut.Count -eq 0 -and $logicals.Count -gt 0) {
        $vols = @($logicals | ForEach-Object {
          @{ letter = [string]$_.DeviceID; label = [string]$_.VolumeName; freeBytes = [int64]$_.FreeSpace; totalBytes = [int64]$_.Size }
        })
        $diskOut += @{ id = '0'; name = 'System Storage'; mediaType = 'SSD'; busType = 'NVMe'; healthStatus = 'Healthy'; operationalStatus = 'OK'; sizeBytes = 0; volumes = $vols }
      }
      $mem = @(Get-CimInstance Win32_PhysicalMemory | Select-Object -ExpandProperty ConfiguredClockSpeed)
      $speed = ($mem | Where-Object { $_ -gt 0 } | Select-Object -First 1)
      @{ disks = @($diskOut); ramSpeedMhz = $speed } | ConvertTo-Json -Depth 5 -Compress
    `;
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const [psRes, svcTempsRes] = await Promise.all([
      execAsync(
        `powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand ${encoded}`,
        { windowsHide: true, timeout: 10000 }
      ).catch(() => ({ stdout: '' })),
      service.readStorageTemps().catch(() => null),
    ]);
    const stdout = psRes?.stdout;
    const svcTemps = svcTempsRes?.temps && typeof svcTempsRes.temps === 'object' ? svcTempsRes.temps : {};
    const sysDrive = (process.env.SystemDrive || 'C:').toUpperCase();
    if (stdout && stdout.trim()) {
      const parsed = JSON.parse(stdout.trim());
      if (Array.isArray(parsed.disks)) {
        disks = parsed.disks
          .map(d => {
            const rawVols = Array.isArray(d.volumes) ? d.volumes : (d.volumes ? [d.volumes] : []);
            const vols = [...rawVols].sort((a, b) => {
              const al = String(a?.letter || '').toUpperCase();
              const bl = String(b?.letter || '').toUpperCase();
              if (al === sysDrive) return -1;
              if (bl === sysDrive) return 1;
              return al.localeCompare(bl);
            });
            const isSystem = vols.some(v => String(v?.letter || '').toUpperCase() === sysDrive);
            const rawTemp = svcTemps[String(d.id)];
            return {
              ...d,
              isSystem,
              temperatureC: Number.isFinite(Number(rawTemp)) && Number(rawTemp) > 0 ? Number(rawTemp) : null,
              volumes: vols,
            };
          })
          .sort((a, b) => {
            if (a.isSystem !== b.isSystem) return a.isSystem ? -1 : 1;
            const aSsd = String(a.mediaType || '').toUpperCase() === 'SSD' || String(a.busType || '').toUpperCase() === 'NVME';
            const bSsd = String(b.mediaType || '').toUpperCase() === 'SSD' || String(b.busType || '').toUpperCase() === 'NVME';
            if (aSsd !== bSsd) return aSsd ? -1 : 1;
            return Number(a.id) - Number(b.id);
          });
      }
      if (parsed.ramSpeedMhz > 0) ramSpeedMhz = Number(parsed.ramSpeedMhz);
    }
  } catch {}

  let releasableBytes = 0;
  for (const dir of getTempCleanupDirs()) {
    releasableBytes += scanDirBytesSafe(dir);
  }

  return {
    disks,
    ram: {
      totalBytes,
      freeBytes,
      usedBytes: Math.max(0, totalBytes - freeBytes),
      usedPercent,
      speedMhz: ramSpeedMhz,
      status: 'Good',
    },
    cleanup: {
      releasableBytes,
    },
  };
});

ipcMain.handle('health:run-memcheck', async () => {
  const start = Date.now();
  const freeMb = Math.floor(os.freemem() / (1024 * 1024));
  const testedMb = freeMb >= 512 ? 64 : 16;
  const byteLen = testedMb * 1024 * 1024;
  let errors = 0;

  try {
    const buf = Buffer.allocUnsafe(byteLen);
    const view = new Uint32Array(buf.buffer, buf.byteOffset, byteLen >>> 2);
    const len = view.length;

    // Pass 1: Alternating checkerboard (0xAAAAAAAA / 0x55555555)
    for (let i = 0; i < len; i++) {
      view[i] = (i & 1) === 0 ? 0xAAAAAAAA : 0x55555555;
    }
    for (let i = 0; i < len; i++) {
      const expected = (i & 1) === 0 ? 0xAAAAAAAA : 0x55555555;
      if (view[i] !== expected) errors++;
    }

    // Pass 2: Stride/Hash pattern
    for (let i = 0; i < len; i++) {
      view[i] = Math.imul(i + 1, 2654435761) >>> 0;
    }
    for (let i = 0; i < len; i++) {
      const expected = Math.imul(i + 1, 2654435761) >>> 0;
      if (view[i] !== expected) errors++;
    }

    // Pass 3: All-ones (0xFFFFFFFF) then Zero-fill (0x00000000)
    view.fill(0xFFFFFFFF);
    for (let i = 0; i < len; i++) {
      if (view[i] !== 0xFFFFFFFF) errors++;
    }
    view.fill(0);
    for (let i = 0; i < len; i++) {
      if (view[i] !== 0) errors++;
    }
  } catch {
    errors++;
  }

  let dimmsCount = 0;
  let dimmsOk = true;
  try {
    const script = `@(Get-CimInstance Win32_PhysicalMemory | Select-Object Status) | ConvertTo-Json -Compress`;
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const { stdout } = await execAsync(
      `powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand ${encoded}`,
      { windowsHide: true, timeout: 6000 }
    );
    if (stdout && stdout.trim()) {
      const parsed = JSON.parse(stdout.trim());
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      dimmsCount = arr.length;
      dimmsOk = arr.every(d => !d?.Status || String(d.Status).toUpperCase() === 'OK');
    }
  } catch {}

  const durationMs = Math.max(1, Date.now() - start);
  const status = errors === 0 && dimmsOk ? 'Good' : 'Attention';
  return {
    ok: errors === 0 && dimmsOk,
    status,
    testedMb,
    errors,
    durationMs,
    dimmsCount,
    dimmsOk,
  };
});

ipcMain.handle('health:quick-cleanup', async (_event, options = {}) => {
  const opts = {
    userTemp: options?.userTemp !== false,
    windowsTemp: options?.windowsTemp !== false,
    shaderCache: Boolean(options?.shaderCache),
    recycleBin: Boolean(options?.recycleBin),
  };
  let freedBytes = 0;
  let remainingReleasableBytes = 0;

  try {
    const userTemp = os.tmpdir();
    if (userTemp && fs.existsSync(userTemp)) {
      if (opts.userTemp) freedBytes += cleanDirFilesSafe(userTemp);
      remainingReleasableBytes += scanDirBytesSafe(userTemp);
    }
  } catch {}

  const winTemp = 'C:\\Windows\\Temp';
  try {
    if (fs.existsSync(winTemp) && winTemp.toLowerCase() !== (os.tmpdir() || '').toLowerCase()) {
      if (opts.windowsTemp) freedBytes += cleanDirFilesSafe(winTemp);
      remainingReleasableBytes += scanDirBytesSafe(winTemp);
    }
  } catch {}

  if (opts.shaderCache) {
    const dxCache = path.join(os.homedir(), 'AppData', 'Local', 'D3DSCache');
    try {
      if (fs.existsSync(dxCache)) freedBytes += cleanDirFilesSafe(dxCache);
    } catch {}
  }

  if (opts.recycleBin) {
    try {
      await execAsync(
        'powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "Clear-RecycleBin -Force -ErrorAction SilentlyContinue"',
        { windowsHide: true, timeout: 10000 }
      );
    } catch {}
  }

  return { ok: true, freedBytes, remainingReleasableBytes };
});

ipcMain.handle('health:open-advanced-cleanup', async () => {
  try {
    const errMsg = await shell.openPath('C:\\Windows\\System32\\cleanmgr.exe');
    if (errMsg) return { ok: false, error: userError('NH-CLN01', 'Could not open Windows Disk Cleanup.') };
    return { ok: true };
  } catch {
    return { ok: false, error: userError('NH-CLN01', 'Could not open Windows Disk Cleanup.') };
  }
});

ipcMain.handle('nitro:set-overrides', async (_event, overrides) => {
  if (!overrides || typeof overrides !== 'object') throw new Error('Invalid overrides');
  return service.setOverrides(overrides);
});

ipcMain.handle('nitro:get-diagnostics', async () => service.getDiagnostics());

ipcMain.handle('nitro:retry-service', async () => {
  addDebugLog('Information', 'Electron', 'Retrying service connection...');
  const res = await ensureWindowsService();
  startServiceSubscription();
  return res;
});

ipcMain.handle('nitro:install-service', async () => {
  const exePath = app.isPackaged
    ? path.join(path.dirname(app.getPath('exe')), 'nitro-service', 'NitroHubService.exe')
    : path.join(__dirname, 'service-publish', 'NitroHubService.exe');
  if (!fs.existsSync(exePath)) {
    const msg = `Service binary not found at ${exePath}`;
    addDebugLog('Error', 'Electron', msg);
    return { ok: false, error: userError('NH-SVC01', 'Hardware service files are missing. Please reinstall Nitro Hub.') };
  }
  addDebugLog('Information', 'Electron', `Registering NitroHubService -> ${exePath}`);
  await execFileAsync('sc.exe', ['stop', 'NitroHubService'], { windowsHide: true }).catch(() => {});
  await execFileAsync('sc.exe', ['delete', 'NitroHubService'], { windowsHide: true }).catch(() => {});
  await new Promise(r => setTimeout(r, 1000));
  try {
    await execFileAsync('sc.exe', [
      'create', 'NitroHubService',
      'binPath=', exePath,
      'start=', 'auto',
      'DisplayName=', 'Nitro Hub Hardware Service',
      'obj=', 'LocalSystem',
      'type=', 'own',
    ], { windowsHide: true });
    await execFileAsync('sc.exe', ['start', 'NitroHubService'], { windowsHide: true });
    await new Promise(r => setTimeout(r, 1000));
    startServiceSubscription();
    addDebugLog('Information', 'Electron', 'NitroHubService registered and started.');
    return { ok: true };
  } catch (err) {
    addDebugLog('Error', 'Electron', `Service install failed: ${err.message}`);
    return { ok: false, error: userError('NH-SVC03', 'Could not install the background service. Try running as Administrator.') };
  }
});

ipcMain.handle('nitro:get-debug-info', async () => {
  let scmOutput = '';
  try {
    const { stdout } = await execFileAsync('sc.exe', ['query', 'NitroHubService'], { windowsHide: true });
    scmOutput = stdout.trim();
  } catch (err) {
    scmOutput = err.message;
  }
  return {
    connected: serviceConnected,
    lastError: lastServiceError,
    scmStatus: scmOutput,
    packaged: app.isPackaged,
    installDir: app.isPackaged ? path.dirname(app.getPath('exe')) : __dirname,
    logs: debugLogs,
  };
});

// --- WINDOW & SYSTEM UTILITIES ---

ipcMain.on('window-minimize', () => { if (mainWindow) mainWindow.minimize(); });
ipcMain.on('window-maximize', () => {
  if (mainWindow) {
    mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
  }
});
ipcMain.on('window-close', () => { if (mainWindow) mainWindow.close(); });
ipcMain.on('window-close-tray', () => { if (mainWindow) mainWindow.hide(); });
ipcMain.on('app-quit', () => { isQuitting = true; app.quit(); });
ipcMain.on('open-external', (_event, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    shell.openExternal(url);
  }
});

ipcMain.on('open-windows-update', () => {
  shell.openExternal('ms-settings:windowsupdate');
});

ipcMain.on('launch-nvidia', () => {
  const candidates = [
    'C:\\Program Files\\NVIDIA Corporation\\NVIDIA app\\CEF\\NVIDIA app.exe',
    'C:\\Program Files\\NVIDIA Corporation\\Control Panel Client\\nvcplui.exe',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) { shell.openPath(p); return; }
  }
  shell.openExternal('https://www.nvidia.com/en-us/software/nvidia-app/');
});

ipcMain.handle('check-windows-updates', async () => {
  const script = `
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'
    try {
      $sess = New-Object -ComObject Microsoft.Update.Session
      $searcher = $sess.CreateUpdateSearcher()
      $result = $searcher.Search("IsInstalled=0 and Type='Software' and IsHidden=0")
      $count = $result.Updates.Count
      $titles = @()
      for ($i = 0; $i -lt [Math]::Min($count, 8); $i++) {
        $titles += $result.Updates.Item($i).Title
      }
      @{ count = $count; updates = $titles; error = $null } | ConvertTo-Json -Compress
    } catch {
      @{ count = 0; updates = @(); error = $_.Exception.Message } | ConvertTo-Json -Compress
    }
  `;
  try {
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-OutputFormat', 'Text', '-EncodedCommand', encoded],
      { windowsHide: true, timeout: 60000 }
    );
    return stdout && stdout.trim() ? JSON.parse(stdout.trim()) : { count: 0, updates: [], error: 'No response from Windows Update' };
  } catch (e) {
    const rawOut = String(e?.stdout || '').trim();
    if (rawOut.startsWith('{')) {
      try { return JSON.parse(rawOut); } catch {}
    }
    const friendly = e?.killed || e?.signal === 'SIGTERM'
      ? userError('NH-WU01', 'Windows Update took too long to respond. Please try again.')
      : userError('NH-WU02', 'Could not check for Windows Updates right now.');
    return { count: 0, updates: [], error: friendly };
  }
});

ipcMain.handle('get-auto-start', async () => {
  let taskEnabled = false;
  try {
    const { stdout } = await execFileAsync('schtasks.exe', ['/Query', '/TN', 'NitroHubAutoStart', '/FO', 'LIST'], { windowsHide: true });
    taskEnabled = /Status:\s*(Ready|Running)/i.test(stdout);
  } catch {}
  return { openAtLogin: taskEnabled };
});

ipcMain.handle('set-auto-start', async (_event, enabled) => {
  const openAtLogin = Boolean(enabled);
  await clearRegistryAutoStart();
  try {
    if (openAtLogin) {
      await execFileAsync('schtasks.exe', [
        '/Create', '/TN', 'NitroHubAutoStart',
        '/TR', `"${app.getPath('exe')}" --startup`,
        '/SC', 'ONLOGON', '/F',
      ], { windowsHide: true });
    } else {
      await execFileAsync('schtasks.exe', ['/Delete', '/TN', 'NitroHubAutoStart', '/F'], { windowsHide: true }).catch(() => {});
    }
  } catch {}
  const prefs = readPrefs();
  writePrefs({ ...prefs, autoStartInitialized: true });
  return { ok: true, openAtLogin };
});

ipcMain.handle('get-sense-key-override', async () => {
  const prefEnabled = Boolean(readPrefs().senseKeyOverride);
  try {
    const res = await service.getSenseKeyOverride();
    const enabled = Boolean(prefEnabled || res?.enabled);
    syncSenseKeyHook();
    return { ok: true, enabled };
  } catch (err) {
    syncSenseKeyHook();
    return { ok: prefEnabled, enabled: prefEnabled, error: err.message };
  }
});

ipcMain.handle('set-sense-key-override', async (_event, enabled) => {
  const next = Boolean(enabled);
  const prefs = readPrefs();
  writePrefs({ ...prefs, senseKeyOverride: next });
  syncSenseKeyHook(true);
  try {
    await service.setSenseKeyOverride(next, app.getPath('exe'));
    return { ok: true, enabled: next };
  } catch (err) {
    return { ok: true, enabled: next, error: err.message };
  }
});

const MODE_OSD_COLORS = {
  Quiet: { color: '#10b981', icon: 'quiet.svg' },
  Eco: { color: '#22c55e', icon: 'icons8-eco.svg' },
  Balanced: { color: '#00e5ff', icon: 'balanced.svg' },
  Performance: { color: '#ff2244', icon: 'icons8-performance.svg' },
  Turbo: { color: '#ff0055', icon: 'turbo.svg' },
};

const osdIconCache = new Map();
function getOsdIconSvg(filename) {
  if (!filename) return '';
  if (osdIconCache.has(filename)) return osdIconCache.get(filename);
  const dir = app.isPackaged ? path.join(process.resourcesPath, 'icons') : path.join(__dirname, 'icons');
  const full = path.join(dir, filename);
  let svg = '';
  try {
    svg = fs.readFileSync(full, 'utf8')
      .replace(/<\?xml[^>]*\?>/i, '')
      .replace(/stop-color="#000000"/gi, 'stop-color="currentColor"')
      .replace(/stop-color="#ffffff"/gi, 'stop-color="#ffffff" stop-opacity="0.22"')
      .replace(/<svg\b([^>]*)>/i, (_m, attrs) => {
        const cleaned = attrs
          .replace(/\s+(width|height)="[^"]*"/gi, '')
          .trim();
        return `<svg ${cleaned} width="100%" height="100%" fill="currentColor">`;
      });
  } catch {}
  osdIconCache.set(filename, svg);
  return svg;
}

function escapeOsdHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildOsdHtml({ heading, title, iconColor, iconSvg }, themeState) {
  const hasHeading = typeof heading === 'string' ? heading.trim().length > 0 : Boolean(heading);
  const safeHeading = hasHeading ? escapeOsdHtml(heading) : '';
  const safeTitle = escapeOsdHtml(title || 'Balanced');
  const isCyber = Boolean(themeState?.isCyberpunk || themeState?.isGlitch);
  const accent = escapeOsdHtml(themeState?.accent || (isCyber ? '#fcee09' : iconColor));
  const secondary = escapeOsdHtml(themeState?.secondaryAccent || (isCyber ? '#ff003c' : iconColor));

  if (isCyber) {
    return `<!doctype html><html><head><meta charset="utf-8"><style>
      *{box-sizing:border-box;margin:0;padding:0}
      html,body{width:100%;height:100%;background:transparent;overflow:hidden;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;-webkit-font-smoothing:antialiased}
      .wrap{width:100%;height:100%;display:flex;align-items:center;justify-content:center;padding:8px}
      .card{
        position:relative;width:248px;height:64px;padding:10px 16px;
        background:rgba(6,6,10,0.98);
        border:1.5px solid ${accent};
        clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px);
        box-shadow:0 0 18px ${accent}33, 2px 0 0 ${secondary}99;
        display:flex;flex-direction:column;justify-content:center;
        animation:cyber-in 240ms steps(3,end) both;
      }
      .card.out{
        animation:cyber-out 220ms steps(3,end) forwards !important;
      }
      .scan{
        position:absolute;inset:0;pointer-events:none;opacity:0.22;
        background:repeating-linear-gradient(to bottom,transparent 0,transparent 2px,rgba(255,255,255,0.06) 2px,rgba(255,255,255,0.06) 4px);
      }
      .top{font-size:10px;letter-spacing:0.18em;color:${secondary};font-weight:700;margin-bottom:4px;text-transform:uppercase;line-height:1}
      .row{display:flex;align-items:center;gap:12px}
      .ico{width:22px;height:22px;color:${iconColor};flex-shrink:0;display:flex;align-items:center;justify-content:center}
      .title{font-size:16px;font-weight:800;letter-spacing:0.08em;color:#ffffff;text-transform:uppercase;text-shadow:2px 0 0 ${secondary},-2px 0 0 ${accent};line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;animation:cyber-txt 360ms steps(2,end) 1}
      .bar{height:2px;margin-top:6px;background:linear-gradient(90deg,${secondary} 0%,${accent} 100%)}
      @keyframes cyber-in{
        0%{opacity:0;transform:translateY(16px) skewX(-10deg) scale(0.92);filter:drop-shadow(4px 0 0 ${secondary})}
        45%{opacity:1;transform:translateY(-3px) skewX(6deg) scale(1.02);filter:drop-shadow(-4px 0 0 ${accent})}
        100%{opacity:1;transform:translateY(0) skewX(0) scale(1);filter:none}
      }
      @keyframes cyber-out{
        0%{opacity:1;transform:translate(0,0) skewX(0)}
        35%{opacity:0.85;transform:translate(-6px,2px) skewX(8deg);filter:drop-shadow(4px 0 0 ${secondary})}
        70%{opacity:0.4;transform:translate(6px,6px) skewX(-10deg);filter:drop-shadow(-4px 0 0 ${accent})}
        100%{opacity:0;transform:translateY(14px) scale(0.9)}
      }
      @keyframes cyber-txt{0%{transform:translate(-3px,0)}40%{transform:translate(3px,-1px)}75%{transform:translate(-2px,1px)}100%{transform:translate(0,0)}}
    </style></head><body>
      <div class="wrap"><div id="osd" class="card">
        <div class="scan"></div>
        ${hasHeading ? `<div class="top">// ${safeHeading}</div>` : ''}
        <div class="row">
          <div class="ico" style="color:${iconColor}">${iconSvg}</div>
          <div class="title">${safeTitle}</div>
        </div>
        <div class="bar"></div>
      </div></div>
    </body></html>`;
  }

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{width:100%;height:100%;background:transparent;overflow:hidden;font-family:"Segoe UI Variable","Segoe UI",system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
    .wrap{width:100%;height:100%;display:flex;align-items:center;justify-content:center;padding:8px}
    .card{
      position:relative;width:248px;height:64px;padding:12px 16px;border-radius:12px;
      background:#161920;
      border:1px solid rgba(255,255,255,0.09);
      box-shadow:inset 0 1px 0 rgba(255,255,255,0.06), 0 10px 28px rgba(0,0,0,0.5);
      display:flex;align-items:center;gap:12px;
      animation:acrylic-in 240ms cubic-bezier(0.22,1,0.36,1) both;
    }
    .card.out{
      animation:acrylic-out 200ms cubic-bezier(0.4,0,1,1) forwards !important;
    }
    .rail{
      position:absolute;left:0;top:14px;bottom:14px;width:3px;border-radius:0 2px 2px 0;
    }
    .ico{
      width:24px;height:24px;margin-left:4px;display:flex;align-items:center;justify-content:center;flex-shrink:0;
    }
    .meta{min-width:0;display:flex;flex-direction:column;gap:2px}
    .kicker{font-size:11px;font-weight:400;line-height:1.1;color:#94a3b8}
    .title{font-size:15px;font-weight:600;line-height:1.15;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    @keyframes acrylic-in{
      from{opacity:0;transform:translateY(24px) scale(0.86)}
      to{opacity:1;transform:translateY(0) scale(1)}
    }
    @keyframes acrylic-out{
      from{opacity:1;transform:translateY(0) scale(1)}
      to{opacity:0;transform:translateY(20px) scale(0.84)}
    }
  </style></head><body>
    <div class="wrap"><div id="osd" class="card">
      <div class="rail" style="background:${iconColor}"></div>
      <div class="ico" style="color:${iconColor}">${iconSvg}</div>
      <div class="meta">
        ${hasHeading ? `<div class="kicker">${safeHeading}</div>` : ''}
        <div class="title">${safeTitle}</div>
      </div>
    </div></div>
  </body></html>`;
}

function positionOsdWindow() {
  if (!osdWindow || osdWindow.isDestroyed()) return;
  const width = 340;
  const height = 104;
  const display = screen.getPrimaryDisplay();
  const { bounds, workArea } = display;
  const taskbarBottomGap = (bounds.y + bounds.height) - (workArea.y + workArea.height);
  const x = Math.round(workArea.x + (workArea.width - width) / 2);
  const bottomMargin = taskbarBottomGap > 8 ? 20 : 48;
  const y = Math.round(workArea.y + workArea.height - height - bottomMargin);
  osdWindow.setBounds({ x, y, width, height });
}

function presentOsd({ kind, heading, title, iconColor, iconSvg }) {
  if (!app.isReady()) return;
  if (isForegroundFullscreen) {
    if (osdWindow && !osdWindow.isDestroyed()) osdWindow.hide();
    return;
  }
  if (osdHideTimer) { clearTimeout(osdHideTimer); osdHideTimer = null; }
  if (osdHideFinishTimer) { clearTimeout(osdHideFinishTimer); osdHideFinishTimer = null; }

  if (!osdWindow || osdWindow.isDestroyed()) {
    osdWindow = new BrowserWindow({
      width: 340,
      height: 104,
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      focusable: false,
      hasShadow: false,
      show: false,
      alwaysOnTop: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    osdWindow.setIgnoreMouseEvents(true, { forward: true });
    osdWindow.on('closed', () => { osdWindow = null; });
  }

  positionOsdWindow();
  const topmost = kind === 'mode';
  osdWindow.setVisibleOnAllWorkspaces(false, { visibleOnFullScreen: false });
  osdWindow.setAlwaysOnTop(true, topmost ? 'screen-saver' : 'floating');

  const themeState = readPrefs().osdTheme || {};
  const html = buildOsdHtml({ heading, title, iconColor, iconSvg }, themeState);
  osdWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).then(() => {
    if (!osdWindow || osdWindow.isDestroyed()) return;
    osdWindow.setAlwaysOnTop(true, topmost ? 'screen-saver' : 'floating');
    osdWindow.showInactive();
    osdWindow.moveTop();
  }).catch(() => {});

  osdHideTimer = setTimeout(() => {
    if (!osdWindow || osdWindow.isDestroyed()) return;
    osdWindow.webContents.executeJavaScript('document.getElementById("osd")?.classList.add("out")').catch(() => {});
    osdHideFinishTimer = setTimeout(() => {
      if (osdWindow && !osdWindow.isDestroyed()) osdWindow.hide();
    }, 240);
  }, 1750);
}

function showModeOsd({ mode, unavailable } = {}) {
  const meta = MODE_OSD_COLORS[mode] || MODE_OSD_COLORS.Balanced;
  const themeState = readPrefs().osdTheme || {};
  const isCyber = Boolean(themeState?.isCyberpunk || themeState?.isGlitch);
  presentOsd({
    kind: 'mode',
    heading: isCyber ? 'OPERATING_MODE' : 'Operating mode',
    title: unavailable ? `${mode || 'Turbo'} (AC Only)` : (mode || 'Balanced'),
    iconColor: unavailable ? '#f59e0b' : meta.color,
    iconSvg: getOsdIconSvg(meta.icon),
  });
}

function showLockOsd({ key, on } = {}) {
  const labelMap = { CAPS: 'Caps Lock', NUM: 'Num Lock', SCROLL: 'Scroll Lock', WIN: 'Windows Lock' };
  const name = labelMap[key] || 'Lock Key';
  const themeState = readPrefs().osdTheme || {};
  const isCyber = Boolean(themeState?.isCyberpunk || themeState?.isGlitch);
  const accent = themeState?.accent || (isCyber ? '#fcee09' : '#00e5ff');
  presentOsd({
    kind: 'lock',
    heading: '',
    title: `${name} ${on ? 'ON' : 'OFF'}`,
    iconColor: on ? accent : '#64748b',
    iconSvg: getOsdIconSvg(on ? 'lock.svg' : 'unlock.svg'),
  });
}

async function cycleOperatingMode() {
  let snap = latestSnapshot;
  if (!snap) {
    try { snap = await service.getSnapshot(); latestSnapshot = snap; } catch {}
  }
  const supported = snap?.capabilities?.operatingModes?.length
    ? snap.capabilities.operatingModes
    : ['Quiet', 'Balanced', 'Performance'];
  const powerLimit = snap?.latest?.powerLimit || 'None';
  const allowed = powerLimit === 'None'
    ? supported
    : powerLimit === 'Battery'
    ? supported.filter(m => ['Eco', 'Quiet', 'Balanced'].includes(m))
    : supported.filter(m => ['Quiet', 'Balanced'].includes(m));
  const pool = allowed.length > 0 ? allowed : supported;
  const current = latestOperatingMode || snap?.latest?.operatingMode || snap?.settings?.profile?.operatingMode || 'Balanced';
  const idx = pool.indexOf(current);
  const nextMode = pool[(idx + 1) % pool.length];
  latestOperatingMode = nextMode;
  if (latestSnapshot?.latest) latestSnapshot.latest.operatingMode = nextMode;
  if (latestSnapshot?.settings?.profile) latestSnapshot.settings.profile.operatingMode = nextMode;
  updateTrayMenu();
  showModeOsd({ mode: nextMode, powerLimit });
  try {
    const curProfile = snap?.settings?.profile || { mode: 'Auto', operatingMode: nextMode };
    await service.setProfile({ ...curProfile, operatingMode: nextMode });
  } catch {}
}

ipcMain.handle('get-hotkey-config', () => {
  const prefs = readPrefs();
  return {
    ok: true,
    modeSwitchHotkeyEnabled: prefs.modeSwitchHotkeyEnabled !== false,
    lockKeysOsdEnabled: prefs.lockKeysOsdEnabled !== false,
    senseKeySingleAction: prefs.senseKeySingleAction === 'cycle' ? 'cycle' : 'open',
  };
});

ipcMain.handle('set-hotkey-config', (_event, payload = {}) => {
  const prefs = readPrefs();
  const modeSwitchHotkeyEnabled = typeof payload.modeSwitchHotkeyEnabled === 'boolean'
    ? payload.modeSwitchHotkeyEnabled
    : prefs.modeSwitchHotkeyEnabled !== false;
  const lockKeysOsdEnabled = typeof payload.lockKeysOsdEnabled === 'boolean'
    ? payload.lockKeysOsdEnabled
    : prefs.lockKeysOsdEnabled !== false;
  const senseKeySingleAction = payload.senseKeySingleAction === 'cycle' ? 'cycle' : 'open';
  writePrefs({ ...prefs, modeSwitchHotkeyEnabled, lockKeysOsdEnabled, senseKeySingleAction });
  syncSenseKeyHook();
  return { ok: true, modeSwitchHotkeyEnabled, lockKeysOsdEnabled, senseKeySingleAction };
});

ipcMain.handle('osd:set-theme', (_event, themeState = {}) => {
  const prefs = readPrefs();
  writePrefs({ ...prefs, osdTheme: themeState });
  return { ok: true };
});

let displayTaskQueue = Promise.resolve();
let refreshRateSettleTimer = null;
let cachedSupportedHz = null;

function enqueueDisplayTask(fn) {
  const run = displayTaskQueue.then(fn, fn);
  displayTaskQueue = run.catch(() => {});
  return run;
}

function scheduleRefreshRateOnPowerChange(onAc) {
  if (refreshRateSettleTimer) {
    clearTimeout(refreshRateSettleTimer);
    refreshRateSettleTimer = null;
  }
  const prefs = readPrefs();
  if (!prefs.autoRefreshOnBattery) return;
  // Wait 3s after AC/DC power change so GPU power-state & panel transitions settle before switching Hz
  refreshRateSettleTimer = setTimeout(() => {
    refreshRateSettleTimer = null;
    if (lastOnAcPower === onAc) {
      handlePowerSourceRefreshRate(onAc).catch(() => {});
    }
  }, 3000);
}

async function getDisplayRefreshRates() {
  return enqueueDisplayTask(async () => {
    const exe = getServiceExePath();
    if (!fs.existsSync(exe)) return { currentHz: null, supportedHz: [] };
    const { stdout } = await execFileAsync(exe, ['--display-hz', 'get'], { windowsHide: true, timeout: 6000 });
    const parsed = stdout ? JSON.parse(stdout.trim()) : {};
    const supportedHz = Array.isArray(parsed.supportedHz) ? parsed.supportedHz : (parsed.supportedHz ? [parsed.supportedHz] : []);
    if (supportedHz.length > 0) cachedSupportedHz = supportedHz;
    return { currentHz: parsed.currentHz || null, supportedHz };
  });
}

async function setDisplayRefreshRate(hz) {
  const target = parseInt(hz, 10);
  if (!Number.isFinite(target) || target < 30 || target > 600) return { ok: false };
  return enqueueDisplayTask(async () => {
    const exe = getServiceExePath();
    if (!fs.existsSync(exe)) return { ok: false };
    const { stdout } = await execFileAsync(exe, ['--display-hz', 'set', String(target)], { windowsHide: true, timeout: 6000 });
    const parsed = stdout ? JSON.parse(stdout.trim()) : {};
    return { ok: Boolean(parsed.ok), rc: parsed.rc, skipped: Boolean(parsed.skipped) };
  });
}

async function handlePowerSourceRefreshRate(onAc) {
  const prefs = readPrefs();
  if (!prefs.autoRefreshOnBattery) return;
  const info = await getDisplayRefreshRates();
  const currentHz = info.currentHz;
  const supportedHz = info.supportedHz?.length ? info.supportedHz : (cachedSupportedHz || []);
  if (!supportedHz.length) return;
  if (!onAc) {
    const targetHz = supportedHz.includes(prefs.batteryRefreshHz) ? prefs.batteryRefreshHz : supportedHz[0];
    if (currentHz && currentHz !== targetHz) {
      writePrefs({ ...prefs, acRefreshHz: currentHz, batteryRefreshHz: targetHz });
      await setDisplayRefreshRate(targetHz);
    }
  } else if (prefs.acRefreshHz && supportedHz.includes(prefs.acRefreshHz) && currentHz !== prefs.acRefreshHz) {
    await setDisplayRefreshRate(prefs.acRefreshHz);
  }
}

ipcMain.handle('get-refresh-rate-config', async () => {
  const prefs = readPrefs();
  try {
    const { currentHz, supportedHz } = await getDisplayRefreshRates();
    return {
      ok: true,
      enabled: Boolean(prefs.autoRefreshOnBattery),
      batteryRefreshHz: prefs.batteryRefreshHz || supportedHz[0] || 60,
      currentHz,
      supportedHz,
    };
  } catch (err) {
    return {
      ok: false,
      enabled: Boolean(prefs.autoRefreshOnBattery),
      batteryRefreshHz: prefs.batteryRefreshHz || 60,
      currentHz: null,
      supportedHz: [],
      error: err.message,
    };
  }
});

ipcMain.handle('set-refresh-rate-config', async (_event, payload) => {
  const prefs = readPrefs();
  const nextEnabled = payload && typeof payload.enabled === 'boolean' ? payload.enabled : Boolean(prefs.autoRefreshOnBattery);
  const nextHz = payload && Number.isFinite(Number(payload.batteryRefreshHz)) ? Number(payload.batteryRefreshHz) : prefs.batteryRefreshHz;
  const updated = { ...prefs, autoRefreshOnBattery: nextEnabled, batteryRefreshHz: nextHz };
  writePrefs(updated);
  if (typeof lastOnAcPower === 'boolean') {
    await handlePowerSourceRefreshRate(lastOnAcPower).catch(() => {});
  }
  return { ok: true, enabled: nextEnabled, batteryRefreshHz: nextHz };
});

async function applyBluelightShield(enabled, level) {
  const exe = getServiceExePath();
  if (!fs.existsSync(exe)) return { ok: false, error: userError('NH-SVC01', 'Hardware service files are missing. Please reinstall Nitro Hub.') };
  const pct = enabled ? Math.max(0, Math.min(80, Math.round(Number(level) || 35))) : 0;
  try {
    const { stdout } = await execFileAsync(exe, ['--bluelight', String(pct)], {
      windowsHide: true,
      timeout: 5000,
    });
    return { ok: !String(stdout || '').startsWith('FAIL'), appliedPercent: pct };
  } catch {
    return { ok: false, error: userError('NH-BLS01', 'Could not adjust Bluelight Shield on this display.') };
  }
}

ipcMain.handle('get-bluelight-config', async () => {
  const prefs = readPrefs();
  return {
    ok: true,
    enabled: Boolean(prefs.bluelightEnabled),
    level: Number.isFinite(Number(prefs.bluelightLevel)) ? Number(prefs.bluelightLevel) : 35,
  };
});

ipcMain.handle('set-bluelight-config', async (_event, payload = {}) => {
  const prefs = readPrefs();
  const nextEnabled = typeof payload.enabled === 'boolean' ? payload.enabled : Boolean(prefs.bluelightEnabled);
  const nextLevel = Number.isFinite(Number(payload.level))
    ? Math.max(10, Math.min(80, Math.round(Number(payload.level))))
    : (Number.isFinite(Number(prefs.bluelightLevel)) ? Number(prefs.bluelightLevel) : 35);
  writePrefs({ ...prefs, bluelightEnabled: nextEnabled, bluelightLevel: nextLevel });
  const res = await applyBluelightShield(nextEnabled, nextLevel);
  return { ok: res.ok !== false, enabled: nextEnabled, level: nextLevel, error: res.error };
});

const SUB_PROCESSOR = '54533251-82be-4824-96c1-47b60b740d00';
const PERF_BOOST_MODE = 'be337238-0d82-4146-a960-4f3749d470c7';

async function applyCpuBoostDisabled(disabled) {
  const val = disabled ? '0' : '2';
  await execFileAsync('powercfg.exe', ['/setacvalueindex', 'SCHEME_CURRENT', SUB_PROCESSOR, PERF_BOOST_MODE, val], { windowsHide: true });
  await execFileAsync('powercfg.exe', ['/setdcvalueindex', 'SCHEME_CURRENT', SUB_PROCESSOR, PERF_BOOST_MODE, val], { windowsHide: true });
  await execFileAsync('powercfg.exe', ['/setactive', 'SCHEME_CURRENT'], { windowsHide: true });
}

ipcMain.handle('get-cpu-boost-config', async () => {
  const prefs = readPrefs();
  let currentDisabled = Boolean(prefs.disableCpuBoost);
  try {
    const { stdout } = await execFileAsync('powercfg.exe', ['/query', 'SCHEME_CURRENT', SUB_PROCESSOR, PERF_BOOST_MODE], { windowsHide: true });
    const m = /Current AC Power Setting Index:\s*0x([0-9a-f]+)/i.exec(stdout);
    if (m) currentDisabled = parseInt(m[1], 16) === 0;
  } catch {}
  return { ok: true, disabled: currentDisabled };
});

ipcMain.handle('set-cpu-boost-config', async (_event, disabled) => {
  const next = Boolean(disabled);
  const prefs = readPrefs();
  writePrefs({ ...prefs, disableCpuBoost: next });
  try {
    await applyCpuBoostDisabled(next);
    return { ok: true, disabled: next };
  } catch {
    return { ok: false, disabled: next, error: userError('NH-CPU01', 'Could not change the processor boost setting.') };
  }
});

async function getRunningExeSet() {
  const { stdout } = await execFileAsync('tasklist.exe', ['/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 4000 });
  const set = new Set();
  for (const line of String(stdout).split(/\r?\n/)) {
    const m = /^"([^"]+)"/.exec(line.trim());
    if (m && m[1]) set.add(m[1].toLowerCase());
  }
  return set;
}

function buildRuleProfile(rule, base) {
  return {
    ...base,
    operatingMode: rule.operatingMode || base.operatingMode,
    mode: rule.fanMode || base.mode,
    manual: rule.manual ? { ...(base.manual || {}), ...rule.manual } : base.manual,
    curves: rule.curves ? { ...(base.curves || {}), ...rule.curves } : base.curves,
  };
}

async function pollAppProfiles() {
  const prefs = readPrefs();
  const rules = Array.isArray(prefs.appProfiles) ? prefs.appProfiles.filter(r => r && r.enabled && r.exe) : [];
  if (rules.length === 0) {
    if (activeAppRuleExe && savedPreAppProfile) {
      await service.setProfile(savedPreAppProfile).catch(() => {});
      activeAppRuleExe = null;
      savedPreAppProfile = null;
      sendToRenderer('nitro:active-app-profile', null);
    }
    return;
  }
  try {
    const running = await getRunningExeSet();
    const matched = rules.find(r => running.has(String(r.exe).toLowerCase()));
    if (matched) {
      const exeLower = String(matched.exe).toLowerCase();
      if (activeAppRuleExe !== exeLower) {
        const curProfile = latestSnapshot?.settings?.profile;
        if (!activeAppRuleExe && curProfile) {
          savedPreAppProfile = JSON.parse(JSON.stringify(curProfile));
        }
        activeAppRuleExe = exeLower;
        const base = savedPreAppProfile || curProfile || { mode: 'Auto', operatingMode: 'Balanced' };
        await service.setProfile(buildRuleProfile(matched, base)).catch(() => {});
        sendToRenderer('nitro:active-app-profile', { exe: matched.exe, name: matched.name || matched.exe });
      }
    } else if (activeAppRuleExe) {
      const restore = savedPreAppProfile;
      activeAppRuleExe = null;
      savedPreAppProfile = null;
      if (restore) {
        await service.setProfile(restore).catch(() => {});
      }
      sendToRenderer('nitro:active-app-profile', null);
    }
  } catch {}
}

function syncAppProfileWatcher() {
  const prefs = readPrefs();
  const hasEnabled = Array.isArray(prefs.appProfiles) && prefs.appProfiles.some(r => r && r.enabled && r.exe);
  if (hasEnabled && !appWatcherTimer) {
    appWatcherTimer = setInterval(() => { pollAppProfiles().catch(() => {}); }, 3000);
    pollAppProfiles().catch(() => {});
  } else if (!hasEnabled && appWatcherTimer) {
    clearInterval(appWatcherTimer);
    appWatcherTimer = null;
    if (activeAppRuleExe && savedPreAppProfile) {
      service.setProfile(savedPreAppProfile).catch(() => {});
      activeAppRuleExe = null;
      savedPreAppProfile = null;
      sendToRenderer('nitro:active-app-profile', null);
    }
  }
}

let artEnrichRunning = false;
function enrichMissingAppProfileArt() {
  if (artEnrichRunning) return;
  const prefs = readPrefs();
  const list = Array.isArray(prefs.appProfiles) ? prefs.appProfiles : [];
  if (!list.some(r => r && (!r.iconDataUrl || !r.coverUrl))) return;

  artEnrichRunning = true;
  (async () => {
    try {
      let changed = false;
      const latestPrefs = readPrefs();
      const curList = Array.isArray(latestPrefs.appProfiles) ? [...latestPrefs.appProfiles] : [];
      for (let i = 0; i < curList.length; i++) {
        const item = curList[i];
        if (!item || (item.iconDataUrl && item.coverUrl)) continue;
        const gameTitle = item.name || item.exe.replace(/\.exe$/i, '');
        let iconDataUrl = item.iconDataUrl || (item.exePath ? await extractExeIcon(item.exePath) : null);
        if (!iconDataUrl) {
          iconDataUrl = await fetchGameIcon(gameTitle);
        }
        const coverUrl = item.coverUrl || await fetchCoverArt(gameTitle);
        if (iconDataUrl || coverUrl) {
          curList[i] = { ...item, ...(iconDataUrl ? { iconDataUrl } : {}), ...(coverUrl ? { coverUrl } : {}) };
          changed = true;
        }
      }
      if (changed) {
        writePrefs({ ...readPrefs(), appProfiles: curList });
        sendToRenderer('nitro:app-profiles-updated', curList);
      }
    } finally {
      artEnrichRunning = false;
    }
  })().catch(() => { artEnrichRunning = false; });
}

ipcMain.handle('get-app-profiles', () => {
  const prefs = readPrefs();
  const profiles = Array.isArray(prefs.appProfiles) ? prefs.appProfiles : [];
  enrichMissingAppProfileArt();
  return { ok: true, profiles, activeExe: activeAppRuleExe };
});

ipcMain.handle('set-app-profiles', async (_event, profiles) => {
  const clean = Array.isArray(profiles) ? profiles.slice(0, 60) : [];
  const prefs = readPrefs();
  writePrefs({ ...prefs, appProfiles: clean });
  syncAppProfileWatcher();

  // Live-apply if the currently active app profile was edited, disabled, or removed
  if (activeAppRuleExe) {
    const activeRule = clean.find(r => r && r.enabled && String(r.exe).toLowerCase() === activeAppRuleExe);
    if (activeRule) {
      const base = savedPreAppProfile || latestSnapshot?.settings?.profile || { mode: 'Auto', operatingMode: 'Balanced' };
      await service.setProfile(buildRuleProfile(activeRule, base)).catch(() => {});
    } else {
      const restore = savedPreAppProfile;
      activeAppRuleExe = null;
      savedPreAppProfile = null;
      if (restore) await service.setProfile(restore).catch(() => {});
      sendToRenderer('nitro:active-app-profile', null);
    }
  }

  // Enrich any rules missing iconDataUrl or coverUrl in background (SteamGridDB / Steam Store)
  enrichMissingAppProfileArt();

  return { ok: true, profiles: clean };
});

ipcMain.handle('pick-app-exe', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Game or Application (.exe)',
    filters: [{ name: 'Executables', extensions: ['exe'] }],
    properties: ['openFile'],
  });
  if (res.canceled || !res.filePaths?.[0]) return { ok: false };
  const filePath = res.filePaths[0];
  const exe = path.basename(filePath);
  const name = exe.replace(/\.exe$/i, '');
  let iconDataUrl = await extractExeIcon(filePath);
  if (!iconDataUrl) iconDataUrl = await fetchGameIcon(name);
  const coverUrl = await fetchCoverArt(name);
  return { ok: true, exe, exePath: filePath, name, launcher: 'App', iconDataUrl, coverUrl };
});

ipcMain.handle('open-file-location', async (_e, filePath) => {
  try {
    if (!filePath || typeof filePath !== 'string') return { ok: false, error: 'No file path saved for this profile' };
    const normalized = path.normalize(filePath);
    if (path.extname(normalized).toLowerCase() !== '.exe') return { ok: false, error: 'Only .exe locations are allowed' };
    if (!fs.existsSync(normalized) || !fs.statSync(normalized).isFile()) return { ok: false, error: 'File no longer exists on disk' };
    shell.showItemInFolder(normalized);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('launch-game', async (_e, payload = {}) => {
  try {
    const {
      exePath,
      launcher,
      steamAppId,
      epicAppName,
      xboxAumid,
      riotProduct,
      riotPatchline,
      bnetProductCode,
      ubisoftGameId,
      gogGameId,
      name,
    } = payload || {};
    const l = String(launcher || '').toLowerCase();

    // 1. Steam
    if (l === 'steam' || Boolean(steamAppId)) {
      let appId = steamAppId ? String(steamAppId).replace(/\D/g, '') : '';
      if (!appId) appId = (await findSteamAppIdByGame({ exePath, name })) || '';
      if (appId) {
        await shell.openExternal(`steam://rungameid/${appId}`);
        return { ok: true, method: 'steam', appId };
      }
    }

    // 2. Riot Games
    if (l.includes('riot') || riotProduct) {
      let prod = riotProduct;
      let patch = riotPatchline || 'live';
      if (!prod && name) {
        const n = String(name).toLowerCase();
        if (n.includes('valorant')) prod = 'valorant';
        else if (n.includes('league')) prod = 'league_of_legends';
        else if (n.includes('runeterra')) prod = 'bacon';
        else if (n.includes('2xko')) prod = 'lion';
      }
      const rcPath = findRiotClientPath();
      if (rcPath && prod) {
        const normRc = path.normalize(rcPath);
        const child = spawn(normRc, [`--launch-product=${prod}`, `--launch-patchline=${patch}`], {
          cwd: path.dirname(normRc),
          detached: true,
          stdio: 'ignore',
        });
        child.unref();
        return { ok: true, method: 'riot', prod };
      }
    }

    // 3. Battle.net
    if (l.includes('battle') || bnetProductCode) {
      let code = bnetProductCode;
      if (code) {
        const up = String(code).toUpperCase();
        if (up === 'PROMETHEUS') code = 'Pro';
        else if (up === 'FENRIS') code = 'Fen';
        else if (up === 'PRO') code = 'Pro';
      }
      if (!code && name) {
        const n = String(name).toLowerCase();
        if (n.includes('call of duty')) code = 'AUKS';
        else if (n.includes('overwatch')) code = 'Pro';
        else if (n.includes('diablo iv')) code = 'Fen';
        else if (n.includes('diablo iii')) code = 'D3';
        else if (n.includes('hearthstone')) code = 'WTCG';
        else if (n.includes('warcraft') && n.includes('world')) code = 'WoW';
        else if (n.includes('starcraft ii')) code = 'S2';
        else if (n.includes('heroes')) code = 'Hero';
      }
      const bnetExe = await findBattleNetPath();
      if (bnetExe && code) {
        const normBnet = path.normalize(bnetExe);
        const child = spawn(normBnet, [`--exec="launch ${code}"`], {
          cwd: path.dirname(normBnet),
          detached: true,
          stdio: 'ignore',
          windowsVerbatimArguments: true,
        });
        child.unref();
        return { ok: true, method: 'battlenet', code };
      }
      if (code) {
        await shell.openExternal(`battlenet://${code}`);
        return { ok: true, method: 'battlenet-uri', code };
      }
    }

    // 4. Xbox / Microsoft Store
    if (l.includes('xbox') || xboxAumid) {
      let aumid = xboxAumid;
      if (!aumid && name) {
        try {
          const { stdout } = await execAsync(
            'powershell -NoProfile -NonInteractive -Command "Get-StartApps | Select-Object Name,AppID | ConvertTo-Json -Compress"',
            { windowsHide: true, timeout: 4000 }
          );
          const parsed = stdout ? JSON.parse(stdout.trim()) : [];
          const list = Array.isArray(parsed) ? parsed : [parsed];
          const target = String(name).trim().toLowerCase();
          const match = list.find(a => a?.Name && String(a.Name).trim().toLowerCase() === target);
          if (match?.AppID) aumid = match.AppID;
        } catch {}
      }
      if (aumid) {
        const child = spawn('explorer.exe', [`shell:AppsFolder\\${aumid}`], {
          detached: true,
          stdio: 'ignore',
        });
        child.unref();
        return { ok: true, method: 'xbox', aumid };
      }
    }

    // 5. Epic Games
    if (l.includes('epic') || epicAppName) {
      let appName = epicAppName;
      if (!appName && name) {
        const manifestDir = 'C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests';
        if (fs.existsSync(manifestDir)) {
          try {
            for (const f of fs.readdirSync(manifestDir)) {
              if (!f.endsWith('.item')) continue;
              const data = JSON.parse(fs.readFileSync(path.join(manifestDir, f), 'utf8'));
              if (data?.DisplayName && String(data.DisplayName).trim().toLowerCase() === String(name).trim().toLowerCase()) {
                appName = data.AppName;
                break;
              }
            }
          } catch {}
        }
      }
      if (appName) {
        await shell.openExternal(`com.epicgames.launcher://apps/${encodeURIComponent(appName)}?action=launch&silent=true`);
        return { ok: true, method: 'epic', appName };
      }
    }

    // 6. Ubisoft Connect
    if (l.includes('ubisoft') && ubisoftGameId) {
      await shell.openExternal(`uplay://launch/${ubisoftGameId}/0`);
      return { ok: true, method: 'ubisoft', ubisoftGameId };
    }

    // 7. GOG Galaxy
    if (l.includes('gog') && gogGameId) {
      const galaxyExe = await findGogGalaxyPath();
      if (galaxyExe) {
        const child = spawn(galaxyExe, ['/command=runGame', `/gameId=${gogGameId}`], {
          detached: true,
          stdio: 'ignore',
        });
        child.unref();
        return { ok: true, method: 'gog', gogGameId };
      }
    }

    // 8. Custom .exe / Fallback
    if (!exePath || typeof exePath !== 'string') {
      return { ok: false, error: 'No executable path saved for this game' };
    }
    const normalized = path.normalize(exePath);
    if (path.extname(normalized).toLowerCase() !== '.exe') {
      return { ok: false, error: 'Only .exe files can be launched directly' };
    }
    if (!fs.existsSync(normalized) || !fs.statSync(normalized).isFile()) {
      return { ok: false, error: 'Executable no longer exists on disk' };
    }
    const child = spawn(normalized, [], {
      cwd: path.dirname(normalized),
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
    return { ok: true, method: 'exe' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('pick-cover-image', async () => {
  try {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Custom Cover Image',
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths?.[0]) return { ok: false };
    const filePath = res.filePaths[0];
    const stat = fs.statSync(filePath);
    if (stat.size > 10 * 1024 * 1024) {
      return { ok: false, error: 'Image is larger than 10 MB' };
    }
    const ext = path.extname(filePath).toLowerCase().replace('.', '');
    const mime = ext === 'jpg' ? 'image/jpeg' : `image/${ext || 'png'}`;
    const b64 = fs.readFileSync(filePath).toString('base64');
    return { ok: true, dataUrl: `data:${mime};base64,${b64}` };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('list-running-apps', async () => {
  try {
    const { stdout } = await execAsync(
      'powershell -NoProfile -NonInteractive -Command "Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.ProcessName -ne \'Nitro Hub\' } | Select-Object -Unique ProcessName, MainWindowTitle, Path | ConvertTo-Json -Compress"',
      { windowsHide: true, timeout: 4000 }
    );
    const raw = stdout ? JSON.parse(stdout.trim()) : [];
    const arr = Array.isArray(raw) ? raw : (raw ? [raw] : []);
    const apps = [];
    for (const a of arr) {
      const exe = `${a.ProcessName}.exe`;
      const iconDataUrl = a.Path ? await extractExeIcon(a.Path) : null;
      apps.push({
        exe,
        exePath: a.Path || null,
        name: a.MainWindowTitle || a.ProcessName,
        launcher: 'App',
        iconDataUrl,
      });
    }
    return { ok: true, apps };
  } catch {
    return { ok: false, apps: [] };
  }
});

ipcMain.handle('scan-installed-games', async () => {
  try {
    const games = await scanInstalledGames();
    await Promise.all(
      games.map(async (g) => {
        if (!g.coverUrl) {
          g.coverUrl = await fetchCoverArt(g.name);
        }
        if (!g.iconDataUrl) {
          g.iconDataUrl = await fetchGameIcon(g.name);
        }
      })
    );
    return { ok: true, games };
  } catch {
    return { ok: false, games: [], error: userError('NH-GAME01', 'Could not scan installed games right now.') };
  }
});

ipcMain.handle('get-system-specs', async () => {
  const totalRamGb = Math.round(os.totalmem() / (1024 * 1024 * 1024));
  let totalStorageGb = null;
  let windowsName = `Windows ${os.release()}`;
  let serialNumber = null;
  let biosVersion = null;
  let model = null;
  try {
    const script = `
      $os = (Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue).Caption
      $bios = Get-CimInstance Win32_BIOS -ErrorAction SilentlyContinue | Select-Object SerialNumber, SMBIOSBIOSVersion
      $cs = Get-CimInstance Win32_ComputerSystem -ErrorAction SilentlyContinue | Select-Object Model
      $diskBytes = (Get-CimInstance Win32_DiskDrive -ErrorAction SilentlyContinue | Measure-Object -Property Size -Sum).Sum
      if (-not $diskBytes) {
        $diskBytes = (Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" -ErrorAction SilentlyContinue | Measure-Object -Property Size -Sum).Sum
      }
      @{
        os = $os
        diskBytes = $diskBytes
        serial = $bios.SerialNumber
        bios = $bios.SMBIOSBIOSVersion
        model = $cs.Model
      } | ConvertTo-Json -Compress
    `;
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const { stdout } = await execAsync(
      `powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand ${encoded}`,
      { windowsHide: true, timeout: 8000 }
    );
    if (stdout) {
      const parsed = JSON.parse(stdout.trim());
      if (parsed.os) windowsName = String(parsed.os).replace(/^Microsoft\s+/i, '').trim();
      if (parsed.diskBytes > 0) totalStorageGb = Math.round(parsed.diskBytes / 1000000000);
      if (parsed.serial) serialNumber = String(parsed.serial).trim() || null;
      if (parsed.bios) biosVersion = String(parsed.bios).trim() || null;
      if (parsed.model) model = String(parsed.model).trim() || null;
    }
  } catch {}
  return { totalRamGb, totalStorageGb, windowsName, serialNumber, biosVersion, model };
});

function compareSemver(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

async function checkAppUpdate({ notify = false } = {}) {
  const currentVersion = app.getVersion();
  try {
    const res = await fetch('https://api.github.com/repos/abhi0-tech/NItro-Hub/releases/latest', {
      headers: { 'User-Agent': 'Nitro-Hub', Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const latestVersion = String(data.tag_name || '').replace(/^v/i, '').trim();
    const updateAvailable = Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0);
    const exeAsset = Array.isArray(data.assets)
      ? data.assets.find(a => /\.exe$/i.test(a.name || '') && !/__uninstaller/i.test(a.name || ''))
      : null;
    const downloadUrl = exeAsset?.browser_download_url || data.html_url || 'https://github.com/abhi0-tech/NItro-Hub/releases/latest';
    const result = {
      ok: true,
      currentVersion,
      latestVersion: latestVersion || currentVersion,
      updateAvailable,
      downloadUrl,
      releaseUrl: data.html_url || 'https://github.com/abhi0-tech/NItro-Hub/releases/latest',
    };
    sendToRenderer('nitro:app-update', result);
    if (notify && updateAvailable && Notification.isSupported()) {
      const notif = new Notification({
        title: `Nitro Hub v${result.latestVersion} Available`,
        body: `A new update is ready (installed: v${currentVersion}). Click to download.`,
        icon: getAssetOnDisk('applogo.png'),
      });
      notif.on('click', () => {
        shell.openExternal(downloadUrl);
      });
      notif.show();
    }
    return result;
  } catch {
    return { ok: false, currentVersion, error: userError('NH-UP01', 'Could not check for app updates. Check your internet connection.') };
  }
}

ipcMain.handle('check-app-update', () => checkAppUpdate({ notify: false }));

ipcMain.handle('hackbgrt-check-update', async () => {
  let currentVersion = '2.6.0';
  try {
    const changelog = fs.readFileSync(path.join(getHackbgrtDir(), 'CHANGELOG.md'), 'utf8');
    const m = /^##\s+(\d+\.\d+\.\d+)/m.exec(changelog);
    if (m) currentVersion = m[1];
  } catch {}

  try {
    const res = await fetch('https://api.github.com/repos/Metabolix/HackBGRT/releases/latest', {
      headers: { 'User-Agent': 'Nitro-Hub', Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const latestVersion = String(data.tag_name || '').replace(/^v/i, '').trim();
    const cmp = (a, b) => {
      const pa = a.split('.').map(n => parseInt(n, 10) || 0);
      const pb = b.split('.').map(n => parseInt(n, 10) || 0);
      for (let i = 0; i < 3; i++) {
        if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
      }
      return 0;
    };
    const updateAvailable = Boolean(latestVersion && cmp(latestVersion, currentVersion) > 0);
    return {
      ok: true,
      currentVersion,
      latestVersion: latestVersion || currentVersion,
      updateAvailable,
      releaseUrl: data.html_url || 'https://github.com/Metabolix/HackBGRT/releases/latest',
    };
  } catch {
    return { ok: false, currentVersion, error: userError('NH-BGRT04', 'Could not check for HackBGRT updates.') };
  }
});

async function checkBitLockerStatus() {
  try {
    const script = `
      $ErrorActionPreference = 'SilentlyContinue'
      $vols = @(Get-BitLockerVolume | Where-Object { $_.ProtectionStatus -eq 'On' -or $_.ProtectionStatus -eq 1 })
      if ($vols.Count -gt 0) {
        $letters = @($vols | ForEach-Object { $_.MountPoint })
        @{ enabled = $true; volumes = $letters } | ConvertTo-Json -Compress
        exit 0
      }
      $bde = & manage-bde -status 2>$null | Out-String
      if ($bde -match 'Protection On') {
        @{ enabled = $true; volumes = @('System') } | ConvertTo-Json -Compress
        exit 0
      }
      @{ enabled = $false; volumes = @() } | ConvertTo-Json -Compress
    `;
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const { stdout } = await execAsync(
      `powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand ${encoded}`,
      { windowsHide: true, timeout: 8000 }
    );
    if (stdout && stdout.trim()) {
      const parsed = JSON.parse(stdout.trim());
      return { enabled: Boolean(parsed.enabled), volumes: Array.isArray(parsed.volumes) ? parsed.volumes : [] };
    }
  } catch {}
  return { enabled: false, volumes: [] };
}

function getRecommendedBootLogoSize() {
  try {
    const disp = screen.getPrimaryDisplay();
    const sf = disp.scaleFactor || 1;
    const w = Math.round((disp.size?.width || 1920) * sf);
    const h = Math.round((disp.size?.height || 1080) * sf);
    return `${w}×${h}`;
  } catch {
    return '1920×1080';
  }
}

function stageHackbgrtWorkDir(splashBmpBuffer = null) {
  const srcDir = getHackbgrtDir();
  const setupExe = path.join(srcDir, 'setup.exe');
  if (!fs.existsSync(setupExe)) {
    return { ok: false, msg: userError('NH-BGRT01', 'Boot logo tool files are missing. Please reinstall Nitro Hub.') };
  }
  const workDir = path.join(app.getPath('temp'), 'nitro-hub-hackbgrt');
  if (fs.existsSync(workDir)) fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(workDir, { recursive: true });
  fs.cpSync(srcDir, workDir, { recursive: true });
  if (splashBmpBuffer) {
    fs.writeFileSync(path.join(workDir, 'splash.bmp'), splashBmpBuffer);
  }
  return { ok: true, workDir };
}

ipcMain.handle('hackbgrt-status', async () => {
  const [bitlocker, recommendedSize] = await Promise.all([
    checkBitLockerStatus(),
    Promise.resolve(getRecommendedBootLogoSize()),
  ]);
  // Prefer NitroHubService (runs as LocalSystem, reads EFI partition with zero UAC prompt)
  try {
    const svcRes = await service.getHackbgrtStatus();
    if (svcRes?.ok) {
      return {
        installed: Boolean(svcRes.installed),
        bgrtEntry: Boolean(svcRes.bgrtEntry),
        hasSplash: Boolean(svcRes.hasSplash),
        splashDataUrl: svcRes.splashBase64 ? `data:image/bmp;base64,${svcRes.splashBase64}` : null,
        bitlockerEnabled: bitlocker.enabled,
        bitlockerVolumes: bitlocker.volumes,
        recommendedSize,
        error: svcRes.error || null,
      };
    }
  } catch {
    // Fallback to local check if service not yet connected
  }
  const workDir = 'C:\\ProgramData\\NitroHub';
  const tmpResult = path.join(workDir, 'hackbgrt_status.json');
  const script = `
$ErrorActionPreference = 'Stop'
$out = @{ installed = $false; hasSplash = $false; splashBase64 = $null; bgrtEntry = $false; error = $null }
try {
  $fw = & bcdedit /enum firmware 2>$null | Out-String
  if ($fw -match 'HackBGRT') { $out.bgrtEntry = $true }
  $used = (Get-PSDrive -PSProvider FileSystem | Select-Object -ExpandProperty Name)
  $letter = 'GHIJKLMNOPQRSTUVWXYZ'.ToCharArray() | Where-Object { $used -notcontains $_ } | Select-Object -First 1
  if ($letter) {
    mountvol "$($letter):" /S 2>&1 | Out-Null
    Start-Sleep -Milliseconds 350
    try {
      $hackDir = "$($letter):\\EFI\\HackBGRT"
      if (Test-Path $hackDir) {
        $out.installed = $true
        $splash = "$hackDir\\splash.bmp"
        if (Test-Path $splash) {
          $out.hasSplash = $true
          $out.splashBase64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($splash))
        }
      }
    } finally {
      mountvol "$($letter):" /D 2>&1 | Out-Null
    }
  }
} catch {
  $out.error = $_.Exception.Message
}
$out | ConvertTo-Json -Compress
`;
  try {
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const { stdout } = await execAsync(
      `powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand ${encoded}`,
      { windowsHide: true, timeout: 15000 }
    );
    if (!stdout) return { installed: false, hasSplash: false, error: 'No response' };
    const parsed = JSON.parse(stdout.trim());
    return {
      installed: Boolean(parsed.installed),
      bgrtEntry: Boolean(parsed.bgrtEntry),
      hasSplash: Boolean(parsed.hasSplash),
      splashDataUrl: parsed.splashBase64 ? `data:image/bmp;base64,${parsed.splashBase64}` : null,
      bitlockerEnabled: bitlocker.enabled,
      bitlockerVolumes: bitlocker.volumes,
      recommendedSize,
      error: parsed.error || null,
    };
  } catch (err) {
    return {
      installed: false,
      hasSplash: false,
      bitlockerEnabled: bitlocker.enabled,
      bitlockerVolumes: bitlocker.volumes,
      recommendedSize,
      error: err.message,
    };
  }
});

ipcMain.handle('install-hackbgrt', async () => {
  const bitlocker = await checkBitLockerStatus();
  if (bitlocker.enabled) {
    return {
      ok: false,
      bitlockerBlocked: true,
      msg: 'BitLocker is enabled on your drive. Disable BitLocker before installing HackBGRT.',
    };
  }
  try {
    const staged = stageHackbgrtWorkDir();
    if (!staged.ok) return staged;
    const svcRes = await service.installHackbgrt(staged.workDir).catch(() => null);
    if (svcRes) return svcRes;
    return { ok: false, msg: userError('NH-SVC02', 'Hardware service is not responding. Try restarting Nitro Hub.') };
  } catch {
    return { ok: false, msg: userError('NH-BGRT02', 'Could not install the boot logo tool.') };
  }
});

ipcMain.handle('uninstall-hackbgrt', async () => {
  try {
    const staged = stageHackbgrtWorkDir();
    const svcRes = await service.uninstallHackbgrt(staged.ok ? staged.workDir : null).catch(() => null);
    if (svcRes) return svcRes;
    return { ok: false, msg: userError('NH-SVC02', 'Hardware service is not responding. Try restarting Nitro Hub.') };
  } catch {
    return { ok: false, msg: userError('NH-BGRT03', 'Could not remove the custom boot logo.') };
  }
});

function encodeNativeImageToBmp24(img) {
  const { width, height } = img.getSize();
  if (!width || !height || width > 4096 || height > 4096) {
    throw new Error('Invalid image dimensions.');
  }
  const bgra = img.toBitmap();
  const rowSize = Math.floor((width * 3 + 3) / 4) * 4;
  const pixelArraySize = rowSize * height;
  const fileSize = 54 + pixelArraySize;
  const buf = Buffer.alloc(fileSize);

  // BITMAPFILEHEADER (14 bytes)
  buf.write('BM', 0, 2, 'ascii');
  buf.writeUInt32LE(fileSize, 2);
  buf.writeUInt32LE(54, 10);

  // BITMAPINFOHEADER (40 bytes)
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(height, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(24, 28);
  buf.writeUInt32LE(pixelArraySize, 34);

  // Bottom-up BGR rows
  for (let y = 0; y < height; y++) {
    const srcRow = (height - 1 - y) * width * 4;
    const dstRow = 54 + y * rowSize;
    for (let x = 0; x < width; x++) {
      const s = srcRow + x * 4;
      const d = dstRow + x * 3;
      buf[d] = bgra[s];         // B
      buf[d + 1] = bgra[s + 1]; // G
      buf[d + 2] = bgra[s + 2]; // R
    }
  }
  return buf;
}

ipcMain.handle('hackbgrt-apply', async (_event, payload) => {
  try {
    const bitlocker = await checkBitLockerStatus();
    if (bitlocker.enabled) {
      return {
        ok: false,
        bitlockerBlocked: true,
        msg: 'BitLocker is enabled on your drive. Disable BitLocker before applying a custom boot logo.',
      };
    }

    let bmpBuf = null;
    let img = null;
    if (payload && typeof payload === 'object' && typeof payload.dataBase64 === 'string') {
      const rawBuf = Buffer.from(payload.dataBase64, 'base64');
      if (rawBuf.length === 0 || rawBuf.length > 25 * 1024 * 1024) {
        return { ok: false, msg: 'Invalid image file size.' };
      }
      // If already an uncompressed 24-bit BMP, use directly
      if (rawBuf.length >= 54 && rawBuf[0] === 0x42 && rawBuf[1] === 0x4d && rawBuf.readUInt16LE(28) === 24 && rawBuf.readUInt32LE(30) === 0) {
        bmpBuf = rawBuf;
      } else {
        img = nativeImage.createFromBuffer(rawBuf);
      }
    } else if (typeof payload === 'string' && payload) {
      const resolved = path.resolve(payload);
      const ext = path.extname(resolved).toLowerCase();
      if (!['.png', '.jpg', '.jpeg', '.bmp'].includes(ext)) {
        return { ok: false, msg: 'Unsupported file type. Use PNG, JPG, or BMP.' };
      }
      const stat = fs.statSync(resolved);
      if (!stat.isFile() || stat.size <= 0 || stat.size > 25 * 1024 * 1024) {
        return { ok: false, msg: 'Invalid image file size.' };
      }
      img = nativeImage.createFromPath(resolved);
    } else {
      return { ok: false, msg: 'No image data provided.' };
    }

    if (!bmpBuf) {
      if (!img || img.isEmpty()) {
        return { ok: false, msg: 'Could not decode image file.' };
      }
      bmpBuf = encodeNativeImageToBmp24(img);
    }

    const status = await service.getHackbgrtStatus().catch(() => null);
    if (!status?.installed) {
      const staged = stageHackbgrtWorkDir(bmpBuf);
      if (!staged.ok) return staged;
      const instRes = await service.installHackbgrt(staged.workDir).catch(() => null);
      if (!instRes?.ok) {
        return instRes || { ok: false, msg: 'Silent HackBGRT installation failed.' };
      }
    }

    const svcRes = await service.applyHackbgrtSplash(bmpBuf.toString('base64'));
    if (svcRes) return svcRes;
    return { ok: false, msg: 'Hardware service did not respond.' };
  } catch (err) {
    return { ok: false, msg: `Error: ${err.message}` };
  }
});

// ── Installable Themes (GitHub Catalog + Offline userData/themes Storage) ──
const DEFAULT_THEMES_REPO_BASE = 'https://raw.githubusercontent.com/abhi0-tech/nitro-hub-themes/main';

function sanitizeThemeId(id) {
  return String(id || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');
}

function getUserThemesDir() {
  return path.join(app.getPath('userData'), 'themes');
}

function listInstalledThemes() {
  const dir = getUserThemesDir();
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const themeDir = path.join(dir, entry.name);
    const jsonPath = path.join(themeDir, 'theme.json');
    if (!fs.existsSync(jsonPath)) continue;
    try {
      const meta = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      const cssPath = path.join(themeDir, 'theme.css');
      const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : (meta.css || '');
      if (meta && meta.id) {
        results.push({ ...meta, css, installed: true, builtIn: false });
      }
    } catch {}
  }
  return results;
}

ipcMain.handle('themes:list-installed', async () => {
  try {
    return { ok: true, themes: listInstalledThemes() };
  } catch {
    return { ok: false, themes: [], error: userError('NH-THM02', 'Could not load installed themes.') };
  }
});

ipcMain.handle('themes:browse', async (_event, payload = {}) => {
  const base = String(payload?.repoBase || DEFAULT_THEMES_REPO_BASE).replace(/\/+$/, '');
  try {
    const res = await fetch(`${base}/catalog.json`, {
      cache: 'no-store',
      headers: { 'User-Agent': 'Nitro-Hub' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const list = Array.isArray(data) ? data : (Array.isArray(data?.themes) ? data.themes : []);
    const themes = list
      .filter(t => t && sanitizeThemeId(t.id) && sanitizeThemeId(t.id) !== 'default' && sanitizeThemeId(t.id) !== 'cyberpunk')
      .map(t => ({ ...t, id: sanitizeThemeId(t.id) }));
    return { ok: true, themes, repoBase: base };
  } catch {
    return { ok: false, themes: [], repoBase: base, error: userError('NH-THM01', 'Could not load online themes. Check your internet connection.') };
  }
});

ipcMain.handle('themes:download', async (_event, payload = {}) => {
  const rawTheme = payload?.theme || {};
  const safeId = sanitizeThemeId(rawTheme.id);
  if (!safeId || safeId === 'default' || safeId === 'cyberpunk') {
    return { ok: false, error: 'Invalid theme ID.' };
  }
  const base = String(payload?.repoBase || DEFAULT_THEMES_REPO_BASE).replace(/\/+$/, '');
  try {
    let meta = { ...rawTheme, id: safeId };
    try {
      const jsonRes = await fetch(`${base}/themes/${safeId}/theme.json`, {
        cache: 'no-store',
        headers: { 'User-Agent': 'Nitro-Hub' },
      });
      if (jsonRes.ok) {
        const fetchedMeta = await jsonRes.json();
        if (fetchedMeta && typeof fetchedMeta === 'object') {
          meta = { ...meta, ...fetchedMeta, id: safeId };
        }
      }
    } catch {}

    let cssText = typeof meta.css === 'string' ? meta.css : '';
    try {
      const cssRes = await fetch(`${base}/themes/${safeId}/theme.css`, {
        cache: 'no-store',
        headers: { 'User-Agent': 'Nitro-Hub' },
      });
      if (cssRes.ok) {
        cssText = await cssRes.text();
      }
    } catch {}

    const themeDir = path.join(getUserThemesDir(), safeId);
    fs.mkdirSync(themeDir, { recursive: true });
    const savedMeta = {
      ...meta,
      id: safeId,
      installedAt: new Date().toISOString(),
    };
    delete savedMeta.css;
    fs.writeFileSync(path.join(themeDir, 'theme.json'), JSON.stringify(savedMeta, null, 2), 'utf8');
    if (cssText) {
      fs.writeFileSync(path.join(themeDir, 'theme.css'), cssText, 'utf8');
    } else if (fs.existsSync(path.join(themeDir, 'theme.css'))) {
      fs.unlinkSync(path.join(themeDir, 'theme.css'));
    }

    return {
      ok: true,
      theme: { ...savedMeta, css: cssText, installed: true, builtIn: false },
      installed: listInstalledThemes(),
    };
  } catch {
    return { ok: false, error: userError('NH-THM03', 'Could not download this theme right now.') };
  }
});

ipcMain.handle('themes:delete', async (_event, themeId) => {
  const safeId = sanitizeThemeId(themeId);
  if (!safeId) return { ok: false, error: 'Invalid theme ID.' };
  try {
    const themeDir = path.join(getUserThemesDir(), safeId);
    if (fs.existsSync(themeDir)) {
      fs.rmSync(themeDir, { recursive: true, force: true });
    }
    return { ok: true, installed: listInstalledThemes() };
  } catch {
    return { ok: false, error: userError('NH-THM04', 'Could not delete this theme.') };
  }
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setAppUserModelId('com.nitrohub.app');
  app.on('second-instance', (_event, commandLine) => {
    if (Array.isArray(commandLine) && commandLine.includes('--startup')) return;
    showMainWindow();
  });
  app.whenReady().then(() => {
    createWindow();
    setTimeout(() => { checkAppUpdate({ notify: true }).catch(() => {}); }, 4000);
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) app.quit();
});

app.on('before-quit', () => {
  isQuitting = true;
  if (osdHideTimer) { clearTimeout(osdHideTimer); osdHideTimer = null; }
  if (osdHideFinishTimer) { clearTimeout(osdHideFinishTimer); osdHideFinishTimer = null; }
  if (osdWindow && !osdWindow.isDestroyed()) { osdWindow.destroy(); osdWindow = null; }
  if (appWatcherTimer) { clearInterval(appWatcherTimer); appWatcherTimer = null; }
  // NOTE: Do NOT stop the sense-hook here — it must survive app exit
  // so it can re-launch the app when the Nitro Sense key is pressed.
  if (unsubscribeService) unsubscribeService();
  if (tray) { tray.destroy(); tray = null; }
});

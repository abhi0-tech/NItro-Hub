import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { app } from 'electron';

const execFileAsync = promisify(execFile);

const REDIST_PATTERN = /\b(redistributable|redist|steamworks|proton|linux runtime|directx|vcredist|visual c\+\+|physx|openal|easyanticheat|battleye|punkbuster|dedicated server|sdk|tool|benchmark|soundtrack|artbook|wallpaper engine|lossless scaling|ubisoft connect|epic games launcher|battle\.net|riot client|riot vanguard|riotgamesapi|vanguard|ea app|gog galaxy|origin)\b/i;
const IGNORE_EXE_PATTERN = /^(unins\d*|setup|install|redist|vcredist|dxsetup|crashreport|unitycrashhandler\d*|ue4prereqsetup|easyanticheat|battleye|launcher_?helper|cefsubprocess|upc|uplay|battle\.net|eadesktop|riotclient|vgc|vgtray|riotclientservices)/i;

function isValidGameName(name) {
  return Boolean(name && typeof name === 'string' && name.trim().length > 1 && !REDIST_PATTERN.test(name));
}

function findMainExe(dir, gameName = '', maxDepth = 2) {
  if (!dir || !fs.existsSync(dir)) return null;
  const candidates = [];
  const walk = (cur, depth) => {
    if (depth > maxDepth) return;
    let entries;
    try { entries = fs.readdirSync(cur, { withFileTypes: true }); } catch { return; }
    for (const ent of entries) {
      if (ent.isFile() && /\.exe$/i.test(ent.name)) {
        if (IGNORE_EXE_PATTERN.test(ent.name)) continue;
        const full = path.join(cur, ent.name);
        try {
          const stat = fs.statSync(full);
          if (stat.size > 150 * 1024) {
            const base = ent.name.replace(/\.exe$/i, '').toLowerCase();
            const cleanGame = gameName.toLowerCase().replace(/[^a-z0-9]/g, '');
            const cleanExe = base.replace(/[^a-z0-9]/g, '');
            const nameMatch = cleanGame && cleanExe && (cleanGame.includes(cleanExe) || cleanExe.includes(cleanGame)) ? 10 : 0;
            const rootBonus = depth === 0 ? 5 : 0;
            candidates.push({ exe: ent.name, full, score: nameMatch + rootBonus + Math.log10(stat.size) });
          }
        } catch {}
      } else if (ent.isDirectory() && depth < maxDepth && !/^(redist|_commonredist|directx|__overlay|crash|logs|support|prereq)$/i.test(ent.name)) {
        walk(path.join(cur, ent.name), depth + 1);
      }
    }
  };
  walk(dir, 0);
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] || null;
}

async function regQueryValue(keyPath, valueName) {
  try {
    const { stdout } = await execFileAsync('reg.exe', ['query', keyPath, '/v', valueName], { windowsHide: true, timeout: 2500 });
    const m = new RegExp(`${valueName}\\s+REG_\\w+\\s+(.+)`, 'i').exec(stdout);
    return m ? m[1].trim() : null;
  } catch {
    return null;
  }
}

async function regListSubkeys(keyPath) {
  try {
    const { stdout } = await execFileAsync('reg.exe', ['query', keyPath], { windowsHide: true, timeout: 3000 });
    return stdout.split(/\r?\n/).map(l => l.trim()).filter(l => l.startsWith('HKEY_'));
  } catch {
    return [];
  }
}

function findAllSteamAppsDirs(steamPath) {
  const dirs = new Set();
  const addIfSteamApps = (p) => {
    if (!p) return;
    const norm = path.normalize(p);
    try {
      if (fs.existsSync(norm) && fs.statSync(norm).isDirectory()) dirs.add(norm);
    } catch {}
  };

  if (steamPath && fs.existsSync(steamPath)) {
    addIfSteamApps(path.join(steamPath, 'steamapps'));
    const vdfPath = path.join(steamPath, 'steamapps', 'libraryfolders.vdf');
    if (fs.existsSync(vdfPath)) {
      try {
        const vdf = fs.readFileSync(vdfPath, 'utf8');
        for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/gi)) {
          const p = m[1].replace(/\\\\/g, '\\');
          addIfSteamApps(path.join(p, 'steamapps'));
        }
      } catch {}
    }
  }

  const skipDirs = new Set([
    'windows', '$recycle.bin', 'system volume information', 'recovery',
    'perflogs', 'programdata', 'users', 'msocache', 'intel', 'amd', 'nvidia',
  ]);
  for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
    const drive = `${letter}:\\`;
    if (!fs.existsSync(drive)) continue;
    for (const rel of [
      'Steam\\steamapps',
      'SteamLibrary\\steamapps',
      'Games\\Steam\\steamapps',
      'Games\\SteamLibrary\\steamapps',
      'Program Files (x86)\\Steam\\steamapps',
      'Program Files\\Steam\\steamapps',
    ]) {
      addIfSteamApps(path.join(drive, rel));
    }
    let topEntries;
    try { topEntries = fs.readdirSync(drive, { withFileTypes: true }); } catch { continue; }
    for (const ent of topEntries) {
      if (!ent.isDirectory()) continue;
      if (skipDirs.has(ent.name.toLowerCase()) || ent.name.startsWith('.')) continue;
      const lvl1 = path.join(drive, ent.name);
      addIfSteamApps(path.join(lvl1, 'steamapps'));
      let subEntries;
      try { subEntries = fs.readdirSync(lvl1, { withFileTypes: true }); } catch { continue; }
      for (const sub of subEntries) {
        if (!sub.isDirectory() || sub.name.startsWith('.')) continue;
        addIfSteamApps(path.join(lvl1, sub.name, 'steamapps'));
      }
    }
  }
  return Array.from(dirs);
}

function getLocalSteamAssets(steamPath, appid) {
  let localCover = null;
  let localHeader = null;
  if (!steamPath || !appid) return { localCover, localHeader };
  const cacheDir = path.join(steamPath, 'appcache', 'librarycache', String(appid));
  if (!fs.existsSync(cacheDir)) return { localCover, localHeader };
  try {
    const portraitCandidates = ['library_600x900.jpg', 'library_600x900_2x.jpg', 'library_capsule.jpg'];
    for (const file of portraitCandidates) {
      const p = path.join(cacheDir, file);
      if (fs.existsSync(p)) {
        localCover = `file:///${p.replace(/\\/g, '/')}`;
        break;
      }
    }
    const headerCandidates = ['header.jpg', 'library_hero.jpg'];
    for (const file of headerCandidates) {
      const p = path.join(cacheDir, file);
      if (fs.existsSync(p)) {
        localHeader = `file:///${p.replace(/\\/g, '/')}`;
        break;
      }
    }
  } catch {}
  return { localCover, localHeader };
}

async function scanSteamGames() {
  const games = [];
  let steamPath = await regQueryValue('HKCU\\Software\\Valve\\Steam', 'SteamPath');
  if (!steamPath) steamPath = await regQueryValue('HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath');

  const steamAppsDirs = findAllSteamAppsDirs(steamPath);
  const seenAppIds = new Set();

  for (const appsDir of steamAppsDirs) {
    let files;
    try { files = fs.readdirSync(appsDir); } catch { continue; }
    for (const f of files) {
      if (!/^appmanifest_(\d+)\.acf$/i.test(f)) continue;
      try {
        const raw = fs.readFileSync(path.join(appsDir, f), 'utf8');
        const appid = /"appid"\s+"(\d+)"/i.exec(raw)?.[1];
        const name = /"name"\s+"([^"]+)"/i.exec(raw)?.[1];
        const installdir = /"installdir"\s+"([^"]+)"/i.exec(raw)?.[1];
        if (!appid || seenAppIds.has(appid) || !isValidGameName(name) || !installdir || appid === '228980') continue;
        const fullDir = path.join(appsDir, 'common', installdir);
        const found = findMainExe(fullDir, name, 3);
        if (!found) continue;
        seenAppIds.add(appid);
        const { localCover, localHeader } = getLocalSteamAssets(steamPath, appid);
        const remoteCover = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appid}/library_600x900.jpg`;
        const remoteHeader = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appid}/header.jpg`;
        games.push({
          id: `steam-${appid}`,
          steamAppId: appid,
          name,
          exe: found.exe,
          exePath: found.full,
          launcher: 'Steam',
          coverUrl: localCover || remoteCover,
          fallbackCoverUrl: localHeader || remoteHeader,
        });
      } catch {}
    }
  }
  return games;
}

function scanEpicGames() {
  const games = [];
  const seenExe = new Set();
  const pushEpic = (name, installDir, launchExe, appName, catalogItemId) => {
    if (!isValidGameName(name) || !installDir || !fs.existsSync(installDir)) return;
    let exePath = launchExe ? path.join(installDir, launchExe) : null;
    let exeName = exePath ? path.basename(exePath) : null;
    if (!exePath || !fs.existsSync(exePath)) {
      const found = findMainExe(installDir, name, 3);
      if (!found) return;
      exePath = found.full;
      exeName = found.exe;
    }
    const key = exePath.toLowerCase();
    if (seenExe.has(key)) return;
    seenExe.add(key);
    games.push({
      id: `epic-${catalogItemId || appName || exeName}`,
      epicAppName: appName || null,
      name,
      exe: exeName,
      exePath,
      launcher: 'Epic Games',
    });
  };

  const manifestDir = 'C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests';
  if (fs.existsSync(manifestDir)) {
    try {
      for (const f of fs.readdirSync(manifestDir)) {
        if (!f.endsWith('.item')) continue;
        try {
          const data = JSON.parse(fs.readFileSync(path.join(manifestDir, f), 'utf8'));
          pushEpic(data.DisplayName, data.InstallLocation, data.LaunchExecutable, data.AppName, data.CatalogItemId);
        } catch {}
      }
    } catch {}
  }

  const installedDat = 'C:\\ProgramData\\Epic\\UnrealEngineLauncher\\LauncherInstalled.dat';
  if (fs.existsSync(installedDat)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(installedDat, 'utf8'));
      for (const item of parsed?.InstallationList || []) {
        const appName = item.AppName;
        const loc = item.InstallLocation;
        const folderName = loc ? path.basename(loc.replace(/[\\/]+$/, '')) : appName;
        pushEpic(folderName, loc, null, appName, item.ItemId);
      }
    } catch {}
  }
  return games;
}

async function scanGogGames() {
  const games = [];
  for (const sub of await regListSubkeys('HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\Games')) {
    const [name, exePath, dir] = await Promise.all([
      regQueryValue(sub, 'gameName'),
      regQueryValue(sub, 'exe'),
      regQueryValue(sub, 'path'),
    ]);
    if (!isValidGameName(name)) continue;
    const validExe = exePath && fs.existsSync(exePath) ? exePath : findMainExe(dir, name)?.full;
    if (!validExe) continue;
    const gogGameId = path.basename(sub);
    games.push({ id: `gog-${gogGameId}`, gogGameId, name, exe: path.basename(validExe), exePath: validExe, launcher: 'GOG' });
  }
  return games;
}

async function scanUbisoftGames() {
  const games = [];
  for (const sub of await regListSubkeys('HKLM\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs')) {
    const dir = await regQueryValue(sub, 'InstallDir');
    if (!dir || !fs.existsSync(dir)) continue;
    const folderName = path.basename(dir.replace(/[\\/]+$/, ''));
    if (!isValidGameName(folderName)) continue;
    const found = findMainExe(dir, folderName);
    if (!found) continue;
    const ubisoftGameId = path.basename(sub);
    games.push({ id: `ubisoft-${ubisoftGameId}`, ubisoftGameId, name: folderName, exe: found.exe, exePath: found.full, launcher: 'Ubisoft' });
  }
  return games;
}

const BNET_UID_TO_CODE = {
  prometheus: 'Pro',
  pro: 'Pro',
  viper: 'VIPR',
  fenris: 'Fen',
  auks: 'AUKS',
  odin: 'ODIN',
  lazr: 'LAZR',
  zeus: 'ZEUS',
  fore: 'FORE',
  hero: 'Hero',
  osi: 'OSI',
  s2: 'S2',
  w3: 'W3',
  d3: 'D3',
  wtcg: 'WTCG',
  rtro: 'RTRO',
  anbs: 'ANBS',
  gryphon: 'GRYPHON',
  wow: 'WoW',
};

function parseBnetCode(uninstallString, installLoc, name) {
  const m = /--uid=([a-z0-9_]+)/i.exec(uninstallString || '');
  if (m) {
    const uid = m[1].toLowerCase();
    return BNET_UID_TO_CODE[uid] || uid.toUpperCase();
  }
  if (installLoc && fs.existsSync(path.join(installLoc, '.build.info'))) {
    try {
      const info = fs.readFileSync(path.join(installLoc, '.build.info'), 'utf8');
      const lines = info.split(/\r?\n/).filter(Boolean);
      if (lines.length >= 2) {
        const headers = lines[0].split('|');
        const vals = lines[1].split('|');
        const idx = headers.findIndex(h => h.startsWith('Product!'));
        if (idx >= 0 && vals[idx]) {
          const p = vals[idx].trim().toLowerCase();
          return BNET_UID_TO_CODE[p] || p.toUpperCase();
        }
      }
    } catch {}
  }
  if (/call of duty/i.test(name || '')) return 'AUKS';
  return null;
}

async function scanEaAndBattlenetGames() {
  const games = [];
  try {
    // Single fast PowerShell query across Uninstall keys instead of hundreds of reg.exe spawns
    const psCmd = "Get-ItemProperty 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object { $_.Publisher -match 'Blizzard|Activision|Electronic Arts' -and $_.DisplayName -and $_.InstallLocation } | Select-Object DisplayName,Publisher,InstallLocation,UninstallString,DisplayIcon | ConvertTo-Json -Compress";
    const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psCmd], { windowsHide: true, timeout: 4500 });
    const trimmed = stdout.trim();
    if (trimmed) {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of list) {
        const name = item.DisplayName;
        const pub = item.Publisher || '';
        const loc = item.InstallLocation;
        if (!isValidGameName(name) || !loc || !fs.existsSync(loc)) continue;
        const launcher = /blizzard|activision/i.test(pub) ? 'Battle.net' : 'EA App';
        const found = findMainExe(loc, name, 3);
        if (!found) continue;
        const bnetProductCode = launcher === 'Battle.net' ? parseBnetCode(item.UninstallString, loc, name) : null;
        games.push({
          id: `${launcher.toLowerCase()}-${found.exe}`,
          name,
          exe: found.exe,
          exePath: found.full,
          launcher,
          ...(bnetProductCode ? { bnetProductCode } : {}),
        });
      }
    }
  } catch {}

  for (const root of ['HKLM\\SOFTWARE\\Electronic Arts', 'HKLM\\SOFTWARE\\WOW6432Node\\Electronic Arts', 'HKLM\\SOFTWARE\\WOW6432Node\\EA Games']) {
    for (const sub of await regListSubkeys(root)) {
      const dir = await regQueryValue(sub, 'Install Dir');
      const name = path.basename(sub);
      if (!dir || !fs.existsSync(dir) || !isValidGameName(name)) continue;
      const found = findMainExe(dir, name, 3);
      if (!found) continue;
      games.push({ id: `ea-${name}`, name, exe: found.exe, exePath: found.full, launcher: 'EA App' });
    }
  }
  return games;
}

function scanRiotGames() {
  const games = [];
  const metaRoot = 'C:\\ProgramData\\Riot Games\\Metadata';
  if (fs.existsSync(metaRoot)) {
    try {
      for (const dir of fs.readdirSync(metaRoot, { withFileTypes: true })) {
        if (!dir.isDirectory()) continue;
        if (/riot client|riotgamesapi|vanguard/i.test(dir.name)) continue;
        const subPath = path.join(metaRoot, dir.name);
        let yamlFile = null;
        try {
          yamlFile = fs.readdirSync(subPath).find(f => f.endsWith('.product_settings.yaml'));
        } catch {}
        if (!yamlFile) continue;

        const yaml = fs.readFileSync(path.join(subPath, yamlFile), 'utf8');
        const fullPathMatch = /product_install_full_path:\s*"([^"]+)"/i.exec(yaml);
        const shortcutMatch = /shortcut_name:\s*"([^"]+)\.lnk"/i.exec(yaml);
        const rawName = shortcutMatch?.[1] || dir.name.replace(/\.live$/i, '').replace(/[_-]+/g, ' ');
        const name = rawName.toUpperCase() === 'VALORANT' ? 'VALORANT' : rawName;
        const installDir = fullPathMatch?.[1] ? path.normalize(fullPathMatch[1]) : null;
        if (!installDir || !fs.existsSync(installDir) || !isValidGameName(name)) continue;

        const [riotProduct, riotPatchline] = dir.name.split('.');
        const found = findMainExe(installDir, name, 4);
        if (found) {
          games.push({
            id: `riot-${dir.name}`,
            riotProduct: riotProduct || dir.name,
            riotPatchline: riotPatchline || 'live',
            name,
            exe: found.exe,
            exePath: found.full,
            launcher: 'Riot Games',
          });
        }
      }
    } catch {}
  }
  return games;
}

function parseMicrosoftGameConfig(configPath) {
  try {
    const xml = fs.readFileSync(configPath, 'utf8');
    const exeMatch = /<Executable\b[^>]*\bName="([^"]+\.exe)"/i.exec(xml);
    const exeIdMatch = /<Executable\b[^>]*\bId="([^"]+)"/i.exec(xml);
    const titleMatch = /<ShellVisuals\b[^>]*\bDefaultDisplayName="([^"]+)"/i.exec(xml);
    const logoMatch = /<ShellVisuals\b[^>]*\b(?:Square150x150Logo|Square44x44Logo|StoreLogo)="([^"]+)"/i.exec(xml);
    return {
      exeRel: exeMatch?.[1] || null,
      exeId: exeIdMatch?.[1] || null,
      title: titleMatch?.[1] || null,
      logoRel: logoMatch?.[1] || null,
    };
  } catch {
    return { exeRel: null, exeId: null, title: null, logoRel: null };
  }
}

function readLocalImageDataUrl(baseDir, relPath) {
  if (!baseDir || !relPath) return null;
  try {
    const full = path.join(baseDir, relPath);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
    const ext = path.extname(full).toLowerCase().replace('.', '');
    const mime = ext === 'jpg' ? 'image/jpeg' : `image/${ext || 'png'}`;
    return `data:${mime};base64,${fs.readFileSync(full).toString('base64')}`;
  } catch {
    return null;
  }
}

async function getXboxStartAppMap() {
  const map = new Map();
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-Command', 'Get-StartApps | Select-Object Name,AppID | ConvertTo-Json -Compress'],
      { windowsHide: true, timeout: 4500 }
    );
    const trimmed = stdout.trim();
    if (!trimmed) return map;
    const parsed = JSON.parse(trimmed);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    for (const item of list) {
      if (item?.Name && item?.AppID) {
        map.set(String(item.Name).trim().toLowerCase(), String(item.AppID).trim());
      }
    }
  } catch {}
  return map;
}

async function scanXboxGames() {
  const games = [];
  const candidateRoots = new Set();

  for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
    const drive = `${letter}:\\`;
    const gamingRootFile = path.join(drive, '.GamingRoot');
    if (fs.existsSync(gamingRootFile)) {
      try {
        const buf = fs.readFileSync(gamingRootFile);
        if (buf.length > 8) {
          const rel = buf.slice(8).toString('utf16le').replace(/\0/g, '').trim();
          if (rel) candidateRoots.add(path.join(drive, rel));
        }
      } catch {}
    }
    const defaultXboxDir = path.join(drive, 'XboxGames');
    if (fs.existsSync(defaultXboxDir)) candidateRoots.add(defaultXboxDir);
  }

  const startAppMap = await getXboxStartAppMap();
  const seenDirs = new Set();
  for (const root of candidateRoots) {
    if (!fs.existsSync(root)) continue;
    let dirs;
    try { dirs = fs.readdirSync(root, { withFileTypes: true }); } catch { continue; }
    for (const d of dirs) {
      if (!d.isDirectory()) continue;
      const gameRoot = path.join(root, d.name);
      const contentDir = path.join(gameRoot, 'Content');
      const cfgInContent = path.join(contentDir, 'MicrosoftGame.config');
      const cfgInRoot = path.join(gameRoot, 'MicrosoftGame.config');
      const hasConfig = fs.existsSync(cfgInContent) || fs.existsSync(cfgInRoot);
      const isXboxDir = /xboxgames/i.test(root) || hasConfig || fs.existsSync(contentDir);
      if (!isXboxDir) continue;

      const cfgPath = fs.existsSync(cfgInContent) ? cfgInContent : (fs.existsSync(cfgInRoot) ? cfgInRoot : null);
      const cfg = cfgPath ? parseMicrosoftGameConfig(cfgPath) : { exeRel: null, exeId: null, title: null, logoRel: null };
      const name = cfg.title && !/^ms-resource:/i.test(cfg.title) ? cfg.title : d.name;
      if (!isValidGameName(name)) continue;

      const searchDir = fs.existsSync(contentDir) ? contentDir : gameRoot;
      if (seenDirs.has(searchDir.toLowerCase())) continue;
      seenDirs.add(searchDir.toLowerCase());

      let exePath = cfg.exeRel ? path.join(searchDir, cfg.exeRel) : null;
      let exeName = exePath ? path.basename(exePath) : null;
      if (!exePath || !fs.existsSync(exePath)) {
        const found = findMainExe(searchDir, name, 3);
        if (!found) continue;
        exePath = found.full;
        exeName = found.exe;
      }
      const xboxAumid = startAppMap.get(name.trim().toLowerCase()) || startAppMap.get(d.name.trim().toLowerCase()) || null;
      const localIconDataUrl = readLocalImageDataUrl(searchDir, cfg.logoRel);
      games.push({
        id: `xbox-${d.name}`,
        name,
        exe: exeName,
        exePath,
        launcher: 'Xbox',
        ...(xboxAumid ? { xboxAumid } : {}),
        ...(localIconDataUrl ? { iconDataUrl: localIconDataUrl } : {}),
      });
    }
  }

  // Also check installed Store/Xbox Appx packages that contain MicrosoftGame.config
  try {
    const psCmd = "Get-AppxPackage | Where-Object { -not $_.IsFramework -and $_.InstallLocation -and (Test-Path (Join-Path $_.InstallLocation 'MicrosoftGame.config')) } | Select-Object Name,PackageFamilyName,InstallLocation | ConvertTo-Json -Compress";
    const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psCmd], { windowsHide: true, timeout: 4500 });
    const trimmed = stdout.trim();
    if (trimmed) {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const pkg of list) {
        const loc = pkg.InstallLocation;
        if (!loc || seenDirs.has(loc.toLowerCase()) || !fs.existsSync(loc)) continue;
        const cfg = parseMicrosoftGameConfig(path.join(loc, 'MicrosoftGame.config'));
        const name = (cfg.title && !/^ms-resource:/i.test(cfg.title)) ? cfg.title : pkg.Name;
        if (!isValidGameName(name)) continue;
        let exePath = cfg.exeRel ? path.join(loc, cfg.exeRel) : null;
        let exeName = exePath ? path.basename(exePath) : null;
        if (!exePath || !fs.existsSync(exePath)) {
          const found = findMainExe(loc, name, 3);
          if (!found) continue;
          exePath = found.full;
          exeName = found.exe;
        }
        const xboxAumid = startAppMap.get(name.trim().toLowerCase())
          || (pkg.PackageFamilyName && cfg.exeId ? `${pkg.PackageFamilyName}!${cfg.exeId}` : null)
          || (pkg.PackageFamilyName ? `${pkg.PackageFamilyName}!App` : null);
        const localIconDataUrl = readLocalImageDataUrl(loc, cfg.logoRel);
        games.push({
          id: `xbox-${pkg.Name}`,
          name,
          exe: exeName,
          exePath,
          launcher: 'Xbox',
          ...(xboxAumid ? { xboxAumid } : {}),
          ...(localIconDataUrl ? { iconDataUrl: localIconDataUrl } : {}),
        });
      }
    }
  } catch {}

  return games;
}

export async function extractExeIcon(exePath) {
  if (!exePath || !fs.existsSync(exePath)) return null;
  try {
    const img = await app.getFileIcon(exePath, { size: 'large' });
    if (img && !img.isEmpty()) return img.toDataURL();
  } catch {}
  return null;
}

async function querySteamGridDb(gameName, assetType = 'grid', dimensions = ['600x900']) {
  const body = { term: gameName, asset_type: assetType };
  if (Array.isArray(dimensions) && dimensions.length > 0) {
    body.dimensions = dimensions;
  }
  const res = await fetch('https://www.steamgriddb.com/api/public/search/main/games', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Nitro-Hub/1.2',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(4500),
  });
  if (!res.ok) return null;
  const json = await res.json();
  const games = json?.data?.games;
  if (!Array.isArray(games) || games.length === 0) return null;

  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const targetNorm = norm(gameName);
  const sortedGames = [...games].sort((a, b) => {
    const aExact = norm(a?.game?.name) === targetNorm ? 1 : 0;
    const bExact = norm(b?.game?.name) === targetNorm ? 1 : 0;
    return bExact - aExact;
  });

  for (const entry of sortedGames) {
    const assets = Array.isArray(entry?.assets) ? entry.assets : [];
    const valid = assets.filter(a => a?.url && !a.nsfw && !a.epilepsy && !a.is_deleted && !a.processing);
    if (valid.length === 0) continue;
    const preferred =
      valid.find(a => !a.is_animated && a.width === 600 && a.height === 900)
      || valid.find(a => !a.is_animated && a.height > a.width)
      || valid.find(a => !a.is_animated)
      || valid[0];
    if (preferred?.url) return preferred.url;
  }
  return null;
}

export async function fetchCoverArt(gameName) {
  if (!gameName) return null;
  const cleanName = String(gameName).trim();
  if (!cleanName) return null;

  // 1. Query SteamGridDB directly (portrait 600x900 first, then any grid)
  try {
    const portrait = await querySteamGridDb(cleanName, 'grid', ['600x900']);
    if (portrait) return portrait;
    const anyGrid = await querySteamGridDb(cleanName, 'grid', null);
    if (anyGrid) return anyGrid;
  } catch {}

  // 2. Fallback to Steam Store search
  try {
    const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(cleanName)}&l=english&cc=US`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Nitro-Hub/1.2' },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const first = data?.items?.[0];
    if (first?.id) {
      return `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${first.id}/library_600x900.jpg`;
    }
    return first?.tiny_image || null;
  } catch {
    return null;
  }
}

export async function fetchGameIcon(gameName) {
  if (!gameName) return null;
  const cleanName = String(gameName).trim();
  if (!cleanName) return null;
  try {
    return await querySteamGridDb(cleanName, 'icon', null);
  } catch {
    return null;
  }
}

export function findRiotClientPath() {
  const installsJson = 'C:\\ProgramData\\Riot Games\\RiotClientInstalls.json';
  if (fs.existsSync(installsJson)) {
    try {
      const data = JSON.parse(fs.readFileSync(installsJson, 'utf8'));
      const candidates = [data.rc_live, data.rc_default, data.rc_beta, ...Object.values(data.associated_client || {})];
      for (const c of candidates) {
        if (typeof c === 'string' && fs.existsSync(c)) return c;
      }
    } catch {}
  }
  const fallback = 'C:\\Riot Games\\Riot Client\\RiotClientServices.exe';
  return fs.existsSync(fallback) ? fallback : null;
}

export async function findBattleNetPath() {
  const regPath = await regQueryValue('HKLM\\SOFTWARE\\WOW6432Node\\Blizzard Entertainment\\Battle.net\\Capabilities', 'ApplicationIcon');
  if (regPath) {
    const exe = regPath.split(',')[0].replace(/^"|"$/g, '').trim();
    if (exe && fs.existsSync(exe)) return exe;
  }
  for (const p of [
    'C:\\Program Files (x86)\\Battle.net\\Battle.net.exe',
    'C:\\Program Files\\Battle.net\\Battle.net.exe',
  ]) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export async function findGogGalaxyPath() {
  const regPath = await regQueryValue('HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\GalaxyClient\\paths', 'client');
  if (regPath) {
    const exe = path.join(regPath, 'GalaxyClient.exe');
    if (fs.existsSync(exe)) return exe;
  }
  const fallback = 'C:\\Program Files (x86)\\GOG Galaxy\\GalaxyClient.exe';
  return fs.existsSync(fallback) ? fallback : null;
}

export async function findSteamAppIdByGame({ exePath, name } = {}) {
  try {
    let steamPath = await regQueryValue('HKCU\\Software\\Valve\\Steam', 'SteamPath');
    if (!steamPath) steamPath = await regQueryValue('HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath');
    const steamAppsDirs = findAllSteamAppsDirs(steamPath);

    const normExe = exePath ? path.normalize(exePath).toLowerCase() : '';
    const normName = name ? String(name).trim().toLowerCase() : '';

    for (const appsDir of steamAppsDirs) {
      let files;
      try { files = fs.readdirSync(appsDir); } catch { continue; }
      for (const f of files) {
        if (!/^appmanifest_(\d+)\.acf$/i.test(f)) continue;
        try {
          const raw = fs.readFileSync(path.join(appsDir, f), 'utf8');
          const appid = /"appid"\s+"(\d+)"/i.exec(raw)?.[1];
          const appName = /"name"\s+"([^"]+)"/i.exec(raw)?.[1];
          const installdir = /"installdir"\s+"([^"]+)"/i.exec(raw)?.[1];
          if (!appid || !installdir) continue;
          const gameDir = path.normalize(path.join(appsDir, 'common', installdir)).toLowerCase();
          if (normExe && (normExe === gameDir || normExe.startsWith(gameDir + path.sep))) {
            return appid;
          }
          if (normName && appName && appName.trim().toLowerCase() === normName) {
            return appid;
          }
        } catch {}
      }
    }
  } catch {}
  return null;
}

export async function scanInstalledGames() {
  const [steam, epic, gog, ubisoft, eaBnet, riot, xbox] = await Promise.all([
    scanSteamGames(),
    Promise.resolve(scanEpicGames()),
    scanGogGames(),
    scanUbisoftGames(),
    scanEaAndBattlenetGames(),
    Promise.resolve(scanRiotGames()),
    scanXboxGames(),
  ]);

  const all = [...steam, ...epic, ...xbox, ...ubisoft, ...eaBnet, ...gog, ...riot];
  const seenExe = new Set();
  const unique = [];
  for (const g of all) {
    const key = g.exe.toLowerCase();
    if (seenExe.has(key)) continue;
    seenExe.add(key);
    unique.push(g);
  }

  const enriched = await Promise.all(
    unique.map(async (g) => {
      const iconDataUrl = g.iconDataUrl || await extractExeIcon(g.exePath);
      return { ...g, iconDataUrl };
    })
  );
  enriched.sort((a, b) => a.name.localeCompare(b.name));
  return enriched;
}

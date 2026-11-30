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

async function scanSteamGames() {
  const games = [];
  let steamPath = await regQueryValue('HKCU\\Software\\Valve\\Steam', 'SteamPath');
  if (!steamPath) steamPath = await regQueryValue('HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath');
  if (!steamPath || !fs.existsSync(steamPath)) return games;

  const libraries = new Set([path.normalize(steamPath)]);
  const vdfPath = path.join(steamPath, 'steamapps', 'libraryfolders.vdf');
  if (fs.existsSync(vdfPath)) {
    try {
      const vdf = fs.readFileSync(vdfPath, 'utf8');
      for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/gi)) {
        const p = m[1].replace(/\\\\/g, '\\');
        if (fs.existsSync(p)) libraries.add(path.normalize(p));
      }
    } catch {}
  }

  for (const lib of libraries) {
    const appsDir = path.join(lib, 'steamapps');
    if (!fs.existsSync(appsDir)) continue;
    let files;
    try { files = fs.readdirSync(appsDir); } catch { continue; }
    for (const f of files) {
      if (!/^appmanifest_(\d+)\.acf$/i.test(f)) continue;
      try {
        const raw = fs.readFileSync(path.join(appsDir, f), 'utf8');
        const appid = /"appid"\s+"(\d+)"/i.exec(raw)?.[1];
        const name = /"name"\s+"([^"]+)"/i.exec(raw)?.[1];
        const installdir = /"installdir"\s+"([^"]+)"/i.exec(raw)?.[1];
        if (!appid || !isValidGameName(name) || !installdir || appid === '228980') continue;
        const fullDir = path.join(appsDir, 'common', installdir);
        const found = findMainExe(fullDir, name);
        if (!found) continue;
        games.push({
          id: `steam-${appid}`,
          name,
          exe: found.exe,
          exePath: found.full,
          launcher: 'Steam',
          coverUrl: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appid}/library_600x900.jpg`,
          fallbackCoverUrl: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appid}/header.jpg`,
        });
      } catch {}
    }
  }
  return games;
}

function scanEpicGames() {
  const games = [];
  const manifestDir = 'C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests';
  if (!fs.existsSync(manifestDir)) return games;
  let files;
  try { files = fs.readdirSync(manifestDir); } catch { return games; }
  for (const f of files) {
    if (!f.endsWith('.item')) continue;
    try {
      const data = JSON.parse(fs.readFileSync(path.join(manifestDir, f), 'utf8'));
      const name = data.DisplayName;
      const installDir = data.InstallLocation;
      const launchExe = data.LaunchExecutable;
      if (!isValidGameName(name) || !installDir) continue;
      let exePath = launchExe ? path.join(installDir, launchExe) : null;
      let exeName = exePath ? path.basename(exePath) : null;
      if (!exePath || !fs.existsSync(exePath)) {
        const found = findMainExe(installDir, name);
        if (!found) continue;
        exePath = found.full;
        exeName = found.exe;
      }
      games.push({
        id: `epic-${data.CatalogItemId || exeName}`,
        name,
        exe: exeName,
        exePath,
        launcher: 'Epic Games',
      });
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
    games.push({ id: `gog-${path.basename(sub)}`, name, exe: path.basename(validExe), exePath: validExe, launcher: 'GOG' });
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
    games.push({ id: `ubisoft-${path.basename(sub)}`, name: folderName, exe: found.exe, exePath: found.full, launcher: 'Ubisoft' });
  }
  return games;
}

async function scanEaAndBattlenetGames() {
  const games = [];
  try {
    // Single fast PowerShell query across Uninstall keys instead of hundreds of reg.exe spawns
    const psCmd = "Get-ItemProperty 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object { $_.Publisher -match 'Blizzard|Activision|Electronic Arts' -and $_.DisplayName -and $_.InstallLocation } | Select-Object DisplayName,Publisher,InstallLocation | ConvertTo-Json -Compress";
    const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psCmd], { windowsHide: true, timeout: 4000 });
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
        const found = findMainExe(loc, name);
        if (!found) continue;
        games.push({ id: `${launcher.toLowerCase()}-${found.exe}`, name, exe: found.exe, exePath: found.full, launcher });
      }
    }
  } catch {}

  for (const root of ['HKLM\\SOFTWARE\\Electronic Arts', 'HKLM\\SOFTWARE\\WOW6432Node\\Electronic Arts', 'HKLM\\SOFTWARE\\WOW6432Node\\EA Games']) {
    for (const sub of await regListSubkeys(root)) {
      const dir = await regQueryValue(sub, 'Install Dir');
      const name = path.basename(sub);
      if (!dir || !fs.existsSync(dir) || !isValidGameName(name)) continue;
      const found = findMainExe(dir, name);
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

        const found = findMainExe(installDir, name, 4);
        if (found) {
          games.push({ id: `riot-${dir.name}`, name, exe: found.exe, exePath: found.full, launcher: 'Riot Games' });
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
    const titleMatch = /<ShellVisuals\b[^>]*\bDefaultDisplayName="([^"]+)"/i.exec(xml);
    return {
      exeRel: exeMatch?.[1] || null,
      title: titleMatch?.[1] || null,
    };
  } catch {
    return { exeRel: null, title: null };
  }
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
      const cfg = cfgPath ? parseMicrosoftGameConfig(cfgPath) : { exeRel: null, title: null };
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
      games.push({ id: `xbox-${d.name}`, name, exe: exeName, exePath, launcher: 'Xbox' });
    }
  }

  // Also check installed Store/Xbox Appx packages that contain MicrosoftGame.config
  try {
    const psCmd = "Get-AppxPackage | Where-Object { -not $_.IsFramework -and $_.InstallLocation -and (Test-Path (Join-Path $_.InstallLocation 'MicrosoftGame.config')) } | Select-Object Name,InstallLocation | ConvertTo-Json -Compress";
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
        games.push({ id: `xbox-${pkg.Name}`, name, exe: exeName, exePath, launcher: 'Xbox' });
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

export async function fetchCoverArt(gameName) {
  if (!gameName) return null;
  try {
    const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(gameName)}&l=english&cc=US`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Nitro-Hub/1.1' },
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
      const iconDataUrl = await extractExeIcon(g.exePath);
      return { ...g, iconDataUrl };
    })
  );
  enriched.sort((a, b) => a.name.localeCompare(b.name));
  return enriched;
}

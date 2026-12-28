const { app, BrowserWindow, Menu, Tray, ipcMain, screen, globalShortcut, powerMonitor, nativeImage, shell } = require('electron');
const path = require('path'), fs = require('fs'), { spawn } = require('child_process');

// A click-through overlay needs X11 on Linux; under Wayland this runs through XWayland.
if (process.platform === 'linux' && !process.argv.some(a => a.startsWith('--ozone-platform'))) {
  app.relaunch({ args: [...process.argv.slice(1), '--ozone-platform=x11'] });
  app.exit(0);
}
app.commandLine.appendSwitch('enable-unsafe-swiftshader'); // draw properly on machines without a graphics card
if (!app.requestSingleInstanceLock()) app.exit(0);

const UI = path.join(__dirname, '..', 'ui', 'index.html'), KEY = 'Control+Alt+P';
const TYPES = {
  Home: ['cat', 'dog', 'bunny', 'hamster', 'mouse'],
  Wild: ['fox', 'bear', 'panda', 'tiger', 'lion', 'koala', 'raccoon', 'deer', 'hedgehog', 'monkey', 'capybara', 'owl'],
  Farm: ['pig', 'cow', 'sheep', 'duck'],
  Water: ['frog', 'penguin', 'turtle', 'axolotl', 'octopus'],
  Magic: ['dragon', 'unicorn', 'ghost', 'slime'],
  Objects: ['arrow', 'hand', 'pencil', 'wand', 'rocket', 'plane'],
};
const native = require('./native')();
native.show(); // clean up after any earlier crash

let settings = {}, prefs = { hide: native.canHide, login: false, full: true, front: true, apps: [] }, win, tray, overlays = [], locked = false, hidden = false, dog, quitting = false;
const file = () => path.join(app.getPath('userData'), 'settings.json');
const load = () => { try { const o = JSON.parse(fs.readFileSync(file(), 'utf8')); settings = o.settings || {}; prefs = { ...prefs, ...o.prefs }; if (!Array.isArray(prefs.apps)) prefs.apps = []; } catch {} };
let timer, beat = 0; // when an overlay last said it was drawing; the real pointer is only hidden while that is recent
const write = () => { clearTimeout(timer); timer = null; try { fs.writeFileSync(file() + '.tmp', JSON.stringify({ settings, prefs })); fs.renameSync(file() + '.tmp', file()); } catch (e) { console.error(e.message); } };
const store = () => { clearTimeout(timer); timer = setTimeout(write, 300); };

let busy = false, over = false, away = 0, lastApp = ''; // busy: a full-screen or listed app is in front. over: near a Windows menu
const resting = () => settings.pause || busy;
const isHidden = () => native.canHide && prefs.hide && !resting() && !locked && !quitting && overlays.some(o => o.ready) && Date.now() - beat < 3000;
function apply() { // make the real pointer match the settings, then tell every window
  const want = isHidden();
  if (want !== hidden) {
    if (want && process.platform === 'win32' && !dog) {
      dog = spawn(process.execPath, [path.join(__dirname, 'watchdog.js')], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['pipe', 'ignore', 'ignore'], detached: true, windowsHide: true });
      dog.on('error', () => { dog = null; }).on('exit', () => { dog = null; }); dog.unref();
    }
    want ? native.hide() : native.show();
    hidden = want;
  }
  const json = JSON.stringify(settings);
  for (const w of [win, ...overlays.map(o => o.w)]) if (w && !w.isDestroyed()) w.webContents.send('settings', json, hidden);
  for (const o of overlays) if (o.ready) resting() ? o.w.hide() : o.w.showInactive();
  menu();
}

const web = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' };
function guard(w) {
  w.webContents.on('will-navigate', e => e.preventDefault());
  w.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
}
function open() {
  if (win) { win.show(); win.focus(); return; }
  win = new BrowserWindow({ width: 1180, height: 820, minWidth: 420, minHeight: 600, title: 'Pawnter', icon: path.join(__dirname, '..', 'build', 'tray.png'), autoHideMenuBar: true, webPreferences: web });
  guard(win); win.loadFile(UI);
  win.on('close', e => { if (!quitting && tray) { e.preventDefault(); win.hide(); } });
  win.on('closed', () => { win = null; if (!tray && !quitting) app.quit(); });
}

function build() { // one see-through, click-through window per screen
  const old = overlays; overlays = [];
  for (const d of screen.getAllDisplays()) {
    const w = new BrowserWindow({ ...d.bounds, show: false, frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false, resizable: false, movable: false, focusable: false, skipTaskbar: true, fullscreenable: false, enableLargerThanScreen: true, alwaysOnTop: true, title: 'Pawnter overlay', type: process.platform === 'linux' ? 'notification' : undefined, webPreferences: { ...web, backgroundThrottling: false } });
    const o = { w, b: d.bounds, ready: false, last: '' };
    try { native.keepTaskbar?.(w); } catch (e) { console.error(e.message); } // must happen before the window is first shown
    w.setIgnoreMouseEvents(true); w.setAlwaysOnTop(true, 'screen-saver'); w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    guard(w); w.loadFile(UI);
    w.webContents.on('did-finish-load', () => { if (w.isDestroyed()) return; o.ready = true; w.setBounds(d.bounds); o.last = ''; apply(); });
    // if an overlay ever dies, give the real pointer back first, then rebuild
    w.webContents.on('render-process-gone', () => { o.ready = false; native.show(); hidden = false; if (!quitting) setTimeout(build, 1500); });
    overlays.push(o);
  }
  for (const o of old) if (!o.w.isDestroyed()) o.w.destroy();
}
const raise = () => { if (!resting()) for (const o of overlays) if (o.ready && !o.w.isDestroyed()) o.w.moveTop(); };

// Windows only: notice the app in front, and rest while it fills the screen or is on the list
const SELF = /^(explorer|StartMenuExperienceHost|SearchHost|ShellExperienceHost|LockApp|ApplicationFrameHost)\.exe$/i;
// Full-screen video is different from a game: stay, and slip away only while the player hides its pointer
const VIDEO = /^(chrome|msedge|firefox|opera|opera_gx|brave|vivaldi|arc|zen|librewolf|waterfox|thorium|chromium|duckduckgo|vlc|mpv|mpvnet|mpc-hc(64)?|mpc-be(64)?|potplayer(mini)?(64)?|wmplayer|kmplayer(64)?|gom|smplayer|microsoft\.media\.player|video\.ui|netflix|plex|plex htpc|stremio|kodi|disneyplus|primevideo|spotify)\.exe$/i;
let film = false;
function lookAround() {
  if (!native.front || settings.pause) return;
  const a = native.front(); if (!a || a.pid === process.pid) { film = false; if (busy) { busy = false; apply(); } return; }
  if (a.exe && !SELF.test(a.exe) && a.exe !== lastApp) { lastApp = a.exe; tellDesk(); }
  film = a.full && VIDEO.test(a.exe);
  const b = prefs.full && a.full && !film && !SELF.test(a.exe) || prefs.apps.includes(a.exe.toLowerCase()); if (b !== busy) { busy = b; apply(); }
}
const tellDesk = () => { if (win && !win.isDestroyed()) win.webContents.send('desk', { apps: prefs.apps, last: lastApp }); };

let wasDown = false, turn = 0, shape = 'arrow', keys = 0, wheel = 0, spot = '';
function poll() {
  if (resting()) return;
  const p = screen.getCursorScreenPoint(), down = native.down();
  // For the reactions: count key presses and wheel turns while the pointer is still. Which key it was is never kept
  const off = settings.off || [], at = `${p.x},${p.y}`, moved = at !== spot || down !== wasDown; spot = at;
  if (native.input && !(off.includes('type') && off.includes('read'))) try { const n = native.input(moved); if (n === 1) keys++; else if (n === 2) wheel++; } catch (e) { console.error(e.message); native.input = null; }
  if (down !== wasDown) { wasDown = down; setTimeout(raise, 30); setTimeout(raise, 180); } // menus open on click: stay above them
  if (hidden && native.shape && !(turn++ & 1)) shape = native.shape();
  if (hidden && native.covered && prefs.front && !(turn & 7)) {
    const near = native.covered(Math.round((settings.size || 12) * 6 * screen.getDisplayNearestPoint(p).scaleFactor)); away = near ? 0 : away + 1;
    if (near) over = true; else if (over && away > 2) { over = false; native.unpaint(); }
  } else if (over && (!hidden || !prefs.front)) { over = false; if (hidden) native.unpaint(); }
  for (const o of overlays) if (o.ready && !o.w.isDestroyed()) {
    const x = p.x - o.b.x, y = p.y - o.b.y, inside = x >= 0 && y >= 0 && x < o.b.width && y < o.b.height, rolls = inside && x > 0 && y > 0 && x < o.b.width - 1 && y < o.b.height - 1 ? wheel : o.wheel || 0, k = `${x},${y},${down},${shape},${over},${film},${keys},${rolls}`; o.wheel = rolls; // pushing against the edge of the screen looks like scrolling
    if (k !== o.last) { o.last = k; o.w.webContents.send('pointer', x, y, down, inside, shape, over, film && hidden && shape === 'none', keys, rolls); }
  }
}

const set = p => { settings = { ...settings, ...p }; store(); apply(); };
let shown = '', words = {};
const say = s => words[s] || s; // the tray speaks the language picked in the settings
function menu() {
  if (!tray) return;
  const k = `${settings.pause}|${settings.type}`; if (k === shown) return; shown = k;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: say('Personalise'), click: open },
    { label: say(settings.pause ? 'Resume' : 'Pause and use my normal pointer'), accelerator: KEY, click: () => set({ pause: !settings.pause }) },
    { label: say('Cursor'), submenu: Object.entries(TYPES).map(([group, list]) => ({ label: say(group), submenu: list.map(t => ({ label: say(t === 'plane' ? 'Paper plane' : t[0].toUpperCase() + t.slice(1)), type: 'checkbox', checked: (settings.type || 'cat') === t, click: () => { shown = ''; set({ type: t }); } })) })) },
    { type: 'separator' }, { label: say('Quit'), click: () => app.quit() }
  ]));
}

// Put a normal icon on the desktop and in the Start menu, once (the installer makes its own). If it is deleted later, it stays deleted.
function shortcuts() {
  if (process.platform !== 'win32' || process.defaultApp || process.env.PORTABLE_EXECUTABLE_FILE || __dirname.includes('app.asar') || prefs.icons) return;
  const link = { target: process.execPath, cwd: path.dirname(process.execPath), icon: path.join(__dirname, '..', 'build', 'icon.ico'), iconIndex: 0, description: 'Pawnter cursor', appUserModelId: 'app.pawnter.desktop' };
  for (const d of [app.getPath('desktop'), path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')]) try { shell.writeShortcutLink(path.join(d, 'Pawnter.lnk'), 'create', link); } catch (e) { console.error(e.message); }
  prefs.icons = true; store();
}

const mine = e => e.senderFrame?.url.startsWith('file://');
ipcMain.on('boot', e => {
  const canLogin = app.isPackaged && process.platform !== 'linux';
  e.returnValue = {
    overlay: overlays.some(o => !o.w.isDestroyed() && o.w.webContents === e.sender), settings, prefs, hidden, canHide: native.canHide, canLogin, windows: !!native.front, desk: { apps: prefs.apps, last: lastApp },
    keys: `${process.platform === 'darwin' ? 'Control+Option' : 'Ctrl+Alt'}+P`, version: app.getVersion()
  };
});
ipcMain.on('save', (e, json) => { if (!mine(e) || e.sender !== win?.webContents || json.length > 20000) return; try { settings = JSON.parse(json); store(); apply(); } catch {} });
ipcMain.on('words', (e, w) => { if (!mine(e) || !w || typeof w !== 'object') return; words = Object.fromEntries(Object.entries(w).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, v.slice(0, 80)])); shown = ''; menu(); });
ipcMain.on('drawn', e => { if (!overlays.some(o => !o.w.isDestroyed() && o.w.webContents === e.sender)) return; beat = Date.now(); if (isHidden() !== hidden) apply(); });
ipcMain.on('paint', (e, px, w, h, hx, hy) => { // the pet and pointer as one picture, for use above Windows menus
  if (!over || !hidden || !(w > 0 && w <= 256 && h > 0 && h <= 256) || px?.length !== w * h * 4 || !overlays.some(o => !o.w.isDestroyed() && o.w.webContents === e.sender)) return;
  try { if (!native.paint(px, w, h, hx, hy)) throw new Error('Windows refused the picture'); } catch (x) { console.error(x.message); prefs.front = false; over = false; native.unpaint(); }
});
ipcMain.on('app', (e, name, on) => { if (!mine(e) || typeof name !== 'string' || name.length > 200) return; const n = name.toLowerCase(); prefs.apps = prefs.apps.filter(a => a !== n); if (on) prefs.apps = [...prefs.apps, n].slice(-40); store(); tellDesk(); });
ipcMain.on('pref', (e, k, on) => {
  if (!mine(e) || !(k in prefs) || typeof on !== 'boolean') return;
  prefs[k] = on; if (k === 'login') app.setLoginItemSettings({ openAtLogin: on, path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath, args: ['--hidden'] });
  store(); apply();
});

if (process.platform === 'win32') app.setAppUserModelId('app.pawnter.desktop');
app.on('second-instance', open);
app.on('activate', open);
app.on('window-all-closed', () => {});
app.on('before-quit', () => { quitting = true; native.show(); hidden = false; if (timer) write(); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => app.quit());
process.on('uncaughtException', e => { console.error(e); native.show(); app.exit(1); });

app.whenReady().then(() => {
  load();
  if (process.platform === 'darwin') app.dock?.hide();
  try { tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', 'build', 'tray.png')).resize({ width: process.platform === 'darwin' ? 18 : 32 })); tray.setToolTip('Pawnter'); tray.on('click', open); } catch (e) { console.error(e.message); }
  build(); menu(); shortcuts();
  if (!process.argv.includes('--hidden')) open();
  globalShortcut.register(KEY, () => set({ pause: !settings.pause }));
  let t; for (const n of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(n, () => { clearTimeout(t); t = setTimeout(build, 400); });
  const lock = v => () => { locked = v; apply(); };
  powerMonitor.on('lock-screen', lock(true)); powerMonitor.on('unlock-screen', lock(false)); powerMonitor.on('suspend', lock(true)); powerMonitor.on('resume', lock(false));
  setInterval(poll, 8); setInterval(lookAround, 400); setInterval(() => { raise(); if (isHidden() !== hidden) apply(); }, 1000);
});

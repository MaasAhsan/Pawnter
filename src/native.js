// The few system calls Electron does not offer: hiding the real pointer, reading the mouse button, and noticing that someone is typing or scrolling.
// input() answers 0 for nothing, 1 for a key press, 2 for the wheel. It never says which key, and nothing here stores or logs keys.
const NONE = { canHide: false, hide() {}, show() {}, down: () => false };

// RGBA pixels to the cursor format Windows reads: hot spot, bitmap header, rows bottom to top in BGRA, then an empty mask
function cursorImage(rgba, w, h, hx, hy) {
  const mask = ((w + 31) >> 5) * 4 * h, b = Buffer.alloc(44 + w * h * 4 + mask);
  b.writeUInt16LE(hx, 0); b.writeUInt16LE(hy, 2); b.writeUInt32LE(40, 4); b.writeInt32LE(w, 8); b.writeInt32LE(h * 2, 12); b.writeUInt16LE(1, 16); b.writeUInt16LE(32, 18); b.writeUInt32LE(w * h * 4 + mask, 24);
  for (let y = 0, o = 44; y < h; y++) for (let x = 0, i = (h - 1 - y) * w * 4; x < w; x++, i += 4, o += 4) { b[o] = rgba[i + 2]; b[o + 1] = rgba[i + 1]; b[o + 2] = rgba[i]; b[o + 3] = rgba[i + 3]; }
  return b;
}

function windows() { // Windows' BOOL is a 4-byte int, not a 1-byte bool
  const koffi = require('koffi'), user = koffi.load('user32.dll');
  const CreateCursor = user.func('void * __stdcall CreateCursor(void *inst, int hotX, int hotY, int w, int h, const void *and, const void *xor)');
  const SetSystemCursor = user.func('int __stdcall SetSystemCursor(void *cursor, uint32_t id)');
  const SystemParametersInfoW = user.func('int __stdcall SystemParametersInfoW(uint32_t action, uint32_t p, void *v, uint32_t flags)');
  const GetAsyncKeyState = user.func('int16_t __stdcall GetAsyncKeyState(int key)');
  const SetPropW = user.func('int __stdcall SetPropW(intptr_t hwnd, const char16_t *name, intptr_t value)');
  const H = 'intptr_t', f = (ret, name, args, lib = user) => lib.func(`${ret} __stdcall ${name}(${args})`);
  const LoadCursorW = f(H, 'LoadCursorW', `${H} inst, uintptr_t id`), GetCursorInfo = f('int', 'GetCursorInfo', 'void *info');
  const CreateIconFromResourceEx = f('void *', 'CreateIconFromResourceEx', 'const void *bits, uint32_t size, int icon, uint32_t ver, int w, int h, uint32_t flags');
  koffi.struct('PawnterPoint', { x: 'int32_t', y: 'int32_t' });
  const WindowFromPoint = f(H, 'WindowFromPoint', 'PawnterPoint p'), GetAncestor = f(H, 'GetAncestor', `${H} w, uint32_t k`), GetCursorPos = f('int', 'GetCursorPos', 'void *p');
  const GetForegroundWindow = f(H, 'GetForegroundWindow', ''), GetClassNameW = f('int', 'GetClassNameW', `${H} w, void *s, int n`), GetWindowRect = f('int', 'GetWindowRect', `${H} w, void *r`);
  const GetWindowLongW = f('int32_t', 'GetWindowLongW', `${H} w, int i`), MonitorFromWindow = f(H, 'MonitorFromWindow', `${H} w, uint32_t k`), GetMonitorInfoW = f('int', 'GetMonitorInfoW', `${H} m, void *i`);
  const GetWindowThreadProcessId = f('uint32_t', 'GetWindowThreadProcessId', `${H} w, void *pid`), kernel = koffi.load('kernel32.dll');
  const OpenProcess = f(H, 'OpenProcess', 'uint32_t a, int inherit, uint32_t pid', kernel), CloseHandle = f('int', 'CloseHandle', `${H} h`, kernel);
  const QueryFullProcessImageNameW = f('int', 'QueryFullProcessImageNameW', `${H} p, uint32_t k, void *s, void *n`, kernel);
  let GetWindowBand = null; try { GetWindowBand = f('int', 'GetWindowBand', `${H} w, void *b`); } catch {} // not documented, so it is optional
  const GetSystemMetrics = user.func('int __stdcall GetSystemMetrics(int i)');
  // arrow, text, wait, cross, up, resize x5, no, hand, app starting, help
  const IDS = [32512, 32513, 32514, 32515, 32516, 32642, 32643, 32644, 32645, 32646, 32648, 32649, 32650, 32651];
  const GetLastInputInfo = f('int', 'GetLastInputInfo', 'void *p'), info = Buffer.alloc(8); let tick = 0, held = false;
  const quiet = v => v < 7 || v >= 0x10 && v <= 0x12 || v === 0x5B || v === 0x5C || v >= 0xA0 && v <= 0xB7; // mouse buttons, Shift, Ctrl, Alt, Windows, media keys
  const SHAPES = { 32512: 'arrow', 32513: 'text', 32514: 'wait', 32515: 'cross', 32516: 'up', 32642: 'nwse', 32643: 'nesw', 32644: 'we', 32645: 'ns', 32646: 'all', 32648: 'no', 32649: 'hand', 32650: 'busy', 32651: 'help' };
  const blank = id => SetSystemCursor(CreateCursor(null, 0, 0, 32, 32, Buffer.alloc(128, 0xff), Buffer.alloc(128, 0)), id); // Windows takes ownership of the cursor
  let ids = new Map(), matched = false, showing = 32512; const painted = new Set();
  const learn = () => { ids = new Map(IDS.map(id => [String(LoadCursorW(0, id)), id])); };
  const cls = w => { const b = Buffer.alloc(256), n = GetClassNameW(w, b, 128); return b.toString('utf16le', 0, n * 2); };
  // Start, Search, notifications and similar live in a layer that no ordinary window can cover
  const SHELL = /^(Windows\.UI\.Core\.CoreWindow|XamlExplorerHostIslandWindow|TopLevelWindowForOverflowXamlIsland|ControlCenterWindow|Shell_InputSwitchTopLevelWindow)$/;
  const above = (x, y) => { let w = WindowFromPoint({ x, y }); if (!Number(w)) return false; w = GetAncestor(w, 2) || w; const b = Buffer.alloc(4); return GetWindowBand && GetWindowBand(w, b) && b.readUInt32LE(0) > 2 || SHELL.test(cls(w)); };
  return {
    canHide: true,
    // which pointer the app underneath is asking for: a name from SHAPES, 'own' for an app's custom pointer, 'none' when it is hidden
    shape() {
      const b = Buffer.alloc(24); b.writeUInt32LE(24, 0); if (!GetCursorInfo(b)) return 'arrow';
      const id = ids.get(String(b.readBigInt64LE(8))); if (id) { matched = true; showing = id; }
      if (!matched) return 'arrow'; // never seen a pointer we know, so don't trust the rest either
      return !(b.readUInt32LE(4) & 1) || !b.readBigInt64LE(8) ? 'none' : id ? SHAPES[id] : 'own';
    },
    // is a Windows menu under the pointer, or close enough to cut into the pet?
    covered(r) {
      const b = Buffer.alloc(8); if (!GetCursorPos(b)) return false; const x = b.readInt32LE(0), y = b.readInt32LE(4), q = Math.round(r * 0.7);
      return [[0, 0], [r, 0], [-r, 0], [0, -r], [0, r >> 1], [q, -q], [-q, -q]].some(([i, j]) => above(x + i, y + j));
    },
    // draw a picture as the real pointer: the only thing that shows above those menus
    paint(rgba, w, h, hx, hy) {
      const res = cursorImage(rgba, w, h, hx, hy), c = CreateIconFromResourceEx(res, res.length, 0, 0x00030000, w, h, 0);
      if (!c) return false; painted.add(showing); return SetSystemCursor(c, showing) !== 0;
    },
    unpaint() { for (const id of painted) blank(id); painted.clear(); },
    // the app in front: its window, file name, and whether it fills the screen without a title bar
    front() {
      const w = GetForegroundWindow(); if (!Number(w)) return null; const c = cls(w), r = Buffer.alloc(16), m = Buffer.alloc(40), pid = Buffer.alloc(4); m.writeUInt32LE(40, 0);
      GetWindowThreadProcessId(w, pid); const id = pid.readUInt32LE(0); let exe = '';
      const p = OpenProcess(0x1000, 0, id); if (Number(p)) { const s = Buffer.alloc(1040), n = Buffer.alloc(4); n.writeUInt32LE(520, 0); if (QueryFullProcessImageNameW(p, 0, s, n)) exe = s.toString('utf16le', 0, n.readUInt32LE(0) * 2).split('\\').pop(); CloseHandle(p); }
      const big = GetWindowRect(w, r) && GetMonitorInfoW(MonitorFromWindow(w, 2), m) && r.readInt32LE(0) <= m.readInt32LE(4) && r.readInt32LE(4) <= m.readInt32LE(8) && r.readInt32LE(8) >= m.readInt32LE(12) && r.readInt32LE(12) >= m.readInt32LE(16);
      return { pid: id, exe, full: !!big && (GetWindowLongW(w, -16) & 0xC00000) !== 0xC00000 && !SHELL.test(c) && !/^(#32769|Progman|WorkerW|Shell_TrayWnd|MultitaskingViewFrame|ForegroundStaging)$/.test(c) };
    },
    // A window as big as the screen makes Windows drop the taskbar behind other apps. This documented property opts out.
    keepTaskbar(w) { return SetPropW(w.getNativeWindowHandle().readBigInt64LE(0), 'NonRudeHWND', 1); },
    hide() {
      painted.clear(); const ok = IDS.map(blank).every(Boolean); learn(); return ok;
    },
    input(moved) {
      info.writeUInt32LE(8, 0); if (!GetLastInputInfo(info)) return 0; const t = info.readUInt32LE(4); if (t === tick) return 0; tick = t;
      let key = false, other = held; held = false;
      for (let v = 1; v < 255; v++) { const s = GetAsyncKeyState(v); if (s < 0) held = true; if (s < 0 || s & 1) quiet(v) ? other = true : key = true; }
      return moved ? 0 : key ? 1 : other ? 0 : 2; // no key, no button and no movement: that leaves the wheel or a two-finger scroll
    },
    show() { return SystemParametersInfoW(0x0057, 0, null, 0); }, // SPI_SETCURSORS: reload the user's own scheme
    down: () => (GetAsyncKeyState(GetSystemMetrics(23) ? 2 : 1) & 0x8000) !== 0 // 23: buttons swapped
  };
}

function x11() {
  const koffi = require('koffi'), X = koffi.load('libX11.so.6'), F = koffi.load('libXfixes.so.3');
  const dpy = X.func('void *XOpenDisplay(const char *name)')(null);
  if (!dpy) return NONE;
  const root = X.func('unsigned long XDefaultRootWindow(void *d)')(dpy), flush = X.func('int XFlush(void *d)');
  const query = X.func('int XQueryPointer(void *d, unsigned long w, _Out_ unsigned long *r, _Out_ unsigned long *c, _Out_ int *rx, _Out_ int *ry, _Out_ int *wx, _Out_ int *wy, _Out_ unsigned int *mask)');
  const major = [0], minor = [0], ev = [0], er = [0];
  const ok = F.func('int XFixesQueryExtension(void *d, _Out_ int *a, _Out_ int *b)')(dpy, ev, er) && F.func('int XFixesQueryVersion(void *d, _Out_ int *a, _Out_ int *b)')(dpy, major, minor) && major[0] >= 4;
  const hideC = F.func('void XFixesHideCursor(void *d, unsigned long w)'), showC = F.func('void XFixesShowCursor(void *d, unsigned long w)');
  const keymap = X.func('int XQueryKeymap(void *d, void *map)'), code = X.func('uint8_t XKeysymToKeycode(void *d, unsigned long sym)'), mods = Buffer.alloc(32); let old = null;
  for (let s = 0xFFE1; s <= 0xFFEE; s++) { const c = code(dpy, s); if (c) mods[c >> 3] |= 1 << (c & 7); } // Shift, Ctrl, Alt and the like
  let off = false; // the X server undoes this by itself if the app dies
  return {
    canHide: !!ok,
    hide() { if (ok && !off) { hideC(dpy, root); flush(dpy); off = true; } return true; },
    show() { if (off) { showC(dpy, root); flush(dpy); off = false; } return true; },
    input() { // X11 has no way to see the wheel from here
      const now = Buffer.alloc(32); keymap(dpy, now); const fresh = old && now.some((b, i) => b & ~old[i] & ~mods[i]); old = now; return fresh ? 1 : 0;
    },
    down() { const m = [0]; query(dpy, root, [0], [0], [0], [0], [0], [0], m); return (m[0] & 256) !== 0; }
  };
}

function mac() {
  const koffi = require('koffi'), cg = koffi.load('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics');
  const state = cg.func('bool CGEventSourceButtonState(int32_t source, uint32_t button)');
  let count = null; try { count = cg.func('uint32_t CGEventSourceCounterForEventType(int32_t source, uint32_t type)'); } catch {} // totals only: 10 is key down, 22 is the wheel
  let k = 0, w = 0; const input = moved => { const a = count(0, 10), b = count(0, 22), r = a !== k ? 1 : b !== w ? 2 : 0; k = a; w = b; return moved ? 0 : r; };
  return { ...NONE, ...(count && { input }), down: () => state(0, 0) }; // macOS has no public call to hide the pointer over other apps
}

module.exports = Object.assign(() => {
  try { return { win32: windows, linux: x11, darwin: mac }[process.platform]?.() || NONE; }
  catch (e) { console.error('System pointer access is unavailable:', e.message); return NONE; }
}, { cursorImage });

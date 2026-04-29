// ==============================================================================
// Electron Main Process — Smart Frame
// Starts the Express server then opens a BrowserWindow pointing at it.
// The app is also accessible from other devices at http://<machine-ip>:PORT
// ==============================================================================

// NODE_OPTIONS inherited from dev shells (e.g. --max-old-space-size) triggers
// a harmless Electron warning in packaged mode. Clear it early so it is not
// passed to any child processes (the warning itself is printed before this JS
// runs and cannot be suppressed from here).
delete process.env.NODE_OPTIONS;

const { app, BrowserWindow, Menu, globalShortcut } = require('electron');
const path = require('path');

// Disable the default menu bar
Menu.setApplicationMenu(null);

const PORT = process.env.PORT || 3000;

// ---------------------------------------------------------------------------
// In a packaged build, set env vars so server.js resolves paths correctly:
//   • PHOTOS_DIR / MUSIC_DIR / BROWSE_SCRIPT → app.asar.unpacked/ (real disk,
//     required for chokidar fs.watch and PowerShell script execution)
//   • DRIVE_CACHE_DIR → userData/ (writable even in per-user NSIS install)
//
// In development (npm run electron), app.isPackaged is false so env vars stay
// unset and server.js falls back to __dirname-relative paths as normal.
// ---------------------------------------------------------------------------
if (app.isPackaged) {
    // Unpacked assets live alongside app.asar, in app.asar.unpacked/
    const appUnpacked = path.join(path.dirname(app.getAppPath()), 'app.asar.unpacked');
    process.env.PHOTOS_DIR    = path.join(appUnpacked, 'photos');
    process.env.MUSIC_DIR     = path.join(appUnpacked, 'music');
    process.env.BROWSE_SCRIPT = path.join(appUnpacked, 'browse-folder.ps1');
    // Drive cache must be writable; use Electron's userData (%AppData%\Smart Frame)
    process.env.DRIVE_CACHE_DIR = path.join(app.getPath('userData'), 'drive-cache');
}

let win = null;

// ---------------------------------------------------------------------------
// Start Express server by requiring server.js.
// Returns a promise that resolves once the server is listening.
// ---------------------------------------------------------------------------
function startExpressServer() {
    return new Promise((resolve, reject) => {
        let resolved = false;

        const { server } = require('./server.js');

        // server.js calls app.listen() synchronously at module load.
        // If the 'listening' event fires before our handler is attached, check now.
        if (server.listening) {
            return resolve();
        }

        server.on('listening', () => {
            if (!resolved) { resolved = true; resolve(); }
        });

        server.on('error', (err) => {
            if (err.code === 'EADDRINUSE') {
                // Another instance is already running — just open a window on it
                if (!resolved) { resolved = true; resolve(); }
            } else {
                reject(err);
            }
        });
    });
}

// ---------------------------------------------------------------------------
// Create the main window
// ---------------------------------------------------------------------------
function createWindow() {
    win = new BrowserWindow({
        width: 1280,
        height: 800,
        backgroundColor: '#000000',
        title: 'Smart Frame',
        autoHideMenuBar: true,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
        },
    });

    win.loadURL(`http://localhost:${PORT}`);

    // F11 — toggle fullscreen
    win.webContents.on('before-input-event', (_event, input) => {
        if (input.key === 'F11' && input.type === 'keyDown') {
            win.setFullScreen(!win.isFullScreen());
        }
    });

    win.on('closed', () => { win = null; });
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------
app.whenReady().then(async () => {
    try {
        await startExpressServer();
        createWindow();
    } catch (err) {
        console.error('Failed to start server:', err.message);
        app.quit();
    }
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
    if (!win) createWindow();
});

app.on('will-quit', () => {
    globalShortcut.unregisterAll();
});

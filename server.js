// ==============================================================================
// Rama Foto Inteligenta — Server Principal
// Autor: Atanasiu Stefan, 331AA
// ==============================================================================

require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const chokidar = require('chokidar');
const { execSync } = require('child_process');
const { DriveSync } = require('./drive/driveSync');

const app = express();
const PORT = process.env.PORT || 3000;

// --- Middleware ---
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- Paths (env vars set by electron-main.js in packaged builds) ---
// PHOTOS_DIR / MUSIC_DIR / BROWSE_SCRIPT → app.asar.unpacked/ (real disk)
// DRIVE_CACHE_DIR → userData/ (writable in all install scenarios)
const PHOTOS_DIR      = process.env.PHOTOS_DIR      || path.join(__dirname, 'photos');
const MUSIC_DIR       = process.env.MUSIC_DIR        || path.join(__dirname, 'music');
const BROWSE_SCRIPT   = process.env.BROWSE_SCRIPT    || path.join(__dirname, 'browse-folder.ps1');
const DRIVE_CACHE_DIR = process.env.DRIVE_CACHE_DIR  || path.join(__dirname, 'drive-cache');

// --- State ---
const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp'];
const AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a', '.flac', '.aac'];
let currentFolder = PHOTOS_DIR;
let imageList = [];
let watcher = null;
const driveSync = new DriveSync(DRIVE_CACHE_DIR);

// --- Utilities ---
function isImageFile(filename) {
    const ext = path.extname(filename).toLowerCase();
    return IMAGE_EXTENSIONS.includes(ext);
}

function isAudioFile(filename) {
    const ext = path.extname(filename).toLowerCase();
    return AUDIO_EXTENSIONS.includes(ext);
}

// Prevent path traversal: ensure resolved filePath stays inside baseDir
function isSafePath(filePath, baseDir) {
    const resolvedBase = path.resolve(baseDir) + path.sep;
    const resolvedFile = path.resolve(filePath);
    return resolvedFile.startsWith(resolvedBase) || resolvedFile === path.resolve(baseDir);
}

function scanFolder(folderPath) {
    try {
        if (!fs.existsSync(folderPath)) {
            fs.mkdirSync(folderPath, { recursive: true });
            return [];
        }
        const files = fs.readdirSync(folderPath);
        return files
            .filter(f => isImageFile(f))
            .map(f => {
                const stats = fs.statSync(path.join(folderPath, f));
                return {
                    name: f,
                    path: `/api/images/${encodeURIComponent(f)}`,
                    size: stats.size,
                    modified: stats.mtime.toISOString()
                };
            })
            .sort((a, b) => a.name.localeCompare(b.name));
    } catch (err) {
        console.error('Error scanning folder:', err.message);
        return [];
    }
}

function scanAudioFiles(folderPath) {
    try {
        if (!fs.existsSync(folderPath)) return [];
        const files = fs.readdirSync(folderPath);
        return files
            .filter(f => isAudioFile(f))
            .map(f => ({
                name: f,
                path: `/api/audio/${encodeURIComponent(f)}`
            }));
    } catch (err) {
        console.error('Error scanning audio files:', err.message);
        return [];
    }
}

function startWatcher(folderPath) {
    if (watcher) {
        watcher.close();
    }
    
    imageList = scanFolder(folderPath);
    console.log(`📂 Watching folder: ${folderPath} (${imageList.length} images found)`);
    
    watcher = chokidar.watch(folderPath, {
        ignored: /(^|[\/\\])\../,
        persistent: true,
        ignoreInitial: true,
        awaitWriteFinish: {
            stabilityThreshold: 1000,
            pollInterval: 200
        }
    });

    watcher.on('add', (filePath) => {
        const filename = path.basename(filePath);
        if (isImageFile(filename)) {
            const stats = fs.statSync(filePath);
            const entry = {
                name: filename,
                path: `/api/images/${encodeURIComponent(filename)}`,
                size: stats.size,
                modified: stats.mtime.toISOString()
            };
            // Avoid duplicates
            if (!imageList.find(img => img.name === filename)) {
                imageList.push(entry);
                imageList.sort((a, b) => a.name.localeCompare(b.name));
                console.log(`✅ Image added: ${filename}`);
            }
        }
    });

    watcher.on('unlink', (filePath) => {
        const filename = path.basename(filePath);
        imageList = imageList.filter(img => img.name !== filename);
        console.log(`❌ Image removed: ${filename}`);
    });
}

// --- API Routes ---

// Get image list
app.get('/api/images', (req, res) => {
    res.json({
        folder: currentFolder,
        count: imageList.length,
        images: imageList
    });
});

// Serve an image from current folder
app.get('/api/images/:filename', (req, res) => {
    const filename = decodeURIComponent(req.params.filename);
    const filePath = path.join(currentFolder, filename);

    if (!isSafePath(filePath, currentFolder) || !fs.existsSync(filePath) || !isImageFile(filename)) {
        return res.status(404).json({ error: 'Image not found' });
    }

    res.sendFile(filePath);
});

// Serve an image from drive cache (subfolder based)
app.get('/api/drive-images/:folder/:filename', (req, res) => {
    const folder = decodeURIComponent(req.params.folder);
    const filename = decodeURIComponent(req.params.filename);
    const driveCache = DRIVE_CACHE_DIR;
    const filePath = path.join(driveCache, folder, filename);

    if (!isSafePath(filePath, driveCache) || !fs.existsSync(filePath) || !isImageFile(filename)) {
        return res.status(404).json({ error: 'Image not found' });
    }

    res.sendFile(filePath);
});

// Get audio files from music folder
app.get('/api/audio', (req, res) => {
    const musicFolder = MUSIC_DIR;
    const audioFiles = scanAudioFiles(musicFolder);
    res.json({ audio: audioFiles });
});

// Serve an audio file from music folder
app.get('/api/audio/:filename', (req, res) => {
    const filename = decodeURIComponent(req.params.filename);
    const musicFolder = MUSIC_DIR;
    const filePath = path.join(musicFolder, filename);

    if (!isSafePath(filePath, musicFolder) || !fs.existsSync(filePath) || !isAudioFile(filename)) {
        return res.status(404).json({ error: 'Audio file not found' });
    }

    res.sendFile(filePath);
});

// Change folder
app.post('/api/settings/folder', (req, res) => {
    const { folder } = req.body;
    
    if (!folder) {
        return res.status(400).json({ error: 'Folder path is required' });
    }
    
    const resolvedPath = path.resolve(folder);
    
    if (!fs.existsSync(resolvedPath)) {
        return res.status(400).json({ error: 'Folder does not exist' });
    }
    
    currentFolder = resolvedPath;
    startWatcher(currentFolder);
    
    res.json({
        success: true,
        folder: currentFolder,
        count: imageList.length
    });
});

// Get current folder
app.get('/api/settings/folder', (req, res) => {
    res.json({ folder: currentFolder });
});

// Browse folder (native Windows dialog)
app.post('/api/browse-folder', (req, res) => {
    try {
        const scriptPath = BROWSE_SCRIPT;
        const selected = execSync(
            `powershell -STA -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}"`,
            { encoding: 'utf8', timeout: 120000 }
        ).trim();

        if (selected) {
            currentFolder = selected;
            startWatcher(currentFolder);
            res.json({ success: true, folder: selected, count: imageList.length });
        } else {
            res.json({ success: false, cancelled: true });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- Google Drive Routes ---

// Sync status
app.get('/api/drive/status', (req, res) => {
    res.json({
        syncing: driveSync.isSyncing,
        lastSync: driveSync.lastSync,
        filesDownloaded: driveSync.filesDownloaded,
        totalCachedFiles: driveSync.totalCachedFiles,
        folderName: driveSync.currentFolderName
    });
});

// Sync from link — extract folder ID from URL and sync
app.post('/api/drive/sync', async (req, res) => {
    const { link } = req.body;
    try {
        const folderId = DriveSync.extractFolderId(link);
        if (!folderId) {
            return res.status(400).json({ error: 'Link invalid. Folosește un link de folder Google Drive.' });
        }
        const result = await driveSync.syncFolder(folderId);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get sync status (for polling)
app.get('/api/drive/sync-status', (req, res) => {
    res.json({
        syncing: driveSync.isSyncing,
        lastSync: driveSync.lastSync,
        filesDownloaded: driveSync.filesDownloaded,
        totalCachedFiles: driveSync.totalCachedFiles,
        folderName: driveSync.currentFolderName
    });
});

// --- Start Server ---
startWatcher(currentFolder);

const server = app.listen(PORT, () => {
    console.log('');
    console.log('╔═══════════════════════════════════════════════════╗');
    console.log('║       🖼️  Rama Foto Inteligentă                   ║');
    console.log('║       Autor: Atanasiu Stefan, 331AA               ║');
    console.log('╠═══════════════════════════════════════════════════╣');
    console.log(`║  🌐 Server: http://localhost:${PORT}                 ║`);
    console.log(`║  📂 Folder: ${currentFolder.substring(0, 37).padEnd(37)} ║`);
    console.log(`║  🖼️  Images: ${String(imageList.length).padEnd(36)} ║`);
    console.log('╚═══════════════════════════════════════════════════╝');
    console.log('');
});

module.exports = { server, app };

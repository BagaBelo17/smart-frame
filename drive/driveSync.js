// ==============================================================================
// Google Drive Sync — Public Folder Download
// Works with any Google account. No API key or OAuth required.
// The Drive folder must be shared as "Anyone with the link can view".
// ==============================================================================

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp'];

class DriveSync {
    constructor(cacheFolder) {
        this.cacheFolder = cacheFolder;
        this.isSyncing = false;
        this.lastSync = null;
        this.filesDownloaded = 0;
        this.totalCachedFiles = 0;
        this.currentFolderName = '';
    }

    // Always "authenticated" — no credentials needed for public folders
    isAuthenticated() {
        return true;
    }

    // Extract folder ID from a Google Drive share link or raw ID
    static extractFolderId(input) {
        if (!input) return null;
        input = input.trim();
        // https://drive.google.com/drive/folders/FOLDER_ID?...
        const match = input.match(/\/folders\/([a-zA-Z0-9_-]+)/);
        if (match) return match[1];
        // Raw ID — long alphanumeric string
        if (/^[a-zA-Z0-9_-]{25,}$/.test(input)) return input;
        return null;
    }

    // Get the local cache path for a folder name (sanitized)
    getCachePath(folderName) {
        const safeName = path.basename(folderName || 'default') || 'default';
        return path.join(this.cacheFolder, safeName);
    }

    // Count locally cached image files
    countCachedFiles(folderName) {
        const cachePath = this.getCachePath(folderName);
        if (!fs.existsSync(cachePath)) return 0;
        return fs.readdirSync(cachePath)
            .filter(f => IMAGE_EXTENSIONS.includes(path.extname(f).toLowerCase()))
            .length;
    }

    // Low-level HTTP(S) GET with redirect following (returns text body)
    _fetchText(url, maxRedirects = 5) {
        return new Promise((resolve, reject) => {
            const doRequest = (targetUrl, remaining) => {
                if (remaining <= 0) return reject(new Error('Too many redirects'));
                const parsedUrl = new URL(targetUrl);
                const lib = parsedUrl.protocol === 'https:' ? https : http;
                const options = {
                    hostname: parsedUrl.hostname,
                    port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
                    path: parsedUrl.pathname + parsedUrl.search,
                    method: 'GET',
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                        'Accept-Language': 'en-US,en;q=0.5',
                    }
                };
                const req = lib.request(options, (res) => {
                    if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
                        const next = new URL(res.headers.location, targetUrl).href;
                        res.resume(); // drain
                        return doRequest(next, remaining - 1);
                    }
                    const chunks = [];
                    res.on('data', c => chunks.push(c));
                    res.on('end', () => resolve({
                        statusCode: res.statusCode,
                        headers: res.headers,
                        body: Buffer.concat(chunks).toString('utf8')
                    }));
                    res.on('error', reject);
                });
                req.on('error', reject);
                req.setTimeout(30000, () => { req.destroy(); reject(new Error('Timeout fetching ' + targetUrl)); });
                req.end();
            };
            doRequest(url, maxRedirects);
        });
    }

    // Download binary file (image) to destPath, handling Drive's virus-scan confirmation
    _downloadBinary(url, destPath, maxRedirects = 8) {
        return new Promise((resolve, reject) => {
            const doRequest = (targetUrl, remaining) => {
                if (remaining <= 0) return reject(new Error('Too many redirects'));
                const parsedUrl = new URL(targetUrl);
                const lib = parsedUrl.protocol === 'https:' ? https : http;
                const options = {
                    hostname: parsedUrl.hostname,
                    port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
                    path: parsedUrl.pathname + parsedUrl.search,
                    method: 'GET',
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                        'Accept': 'image/*,*/*;q=0.8',
                    }
                };
                const req = lib.request(options, (res) => {
                    if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
                        const next = new URL(res.headers.location, targetUrl).href;
                        res.resume();
                        return doRequest(next, remaining - 1);
                    }

                    const ct = res.headers['content-type'] || '';

                    // If we got HTML, this is Google's virus-scan confirmation page
                    if (ct.includes('text/html')) {
                        const chunks = [];
                        res.on('data', c => chunks.push(c));
                        res.on('end', () => {
                            const html = Buffer.concat(chunks).toString('utf8');
                            // Extract the confirmation token from the warning page
                            const confirmMatch = html.match(/confirm=([a-zA-Z0-9_-]+)/);
                            if (confirmMatch) {
                                const confirmUrl = new URL(targetUrl);
                                confirmUrl.searchParams.set('confirm', confirmMatch[1]);
                                return doRequest(confirmUrl.href, remaining - 1);
                            }
                            reject(new Error('Got HTML instead of file data (folder may be private or file deleted)'));
                        });
                        res.on('error', reject);
                        return;
                    }

                    // Stream binary data to file
                    const dest = fs.createWriteStream(destPath);
                    res.pipe(dest);
                    dest.on('finish', resolve);
                    dest.on('error', reject);
                    res.on('error', reject);
                });
                req.on('error', reject);
                req.setTimeout(120000, () => { req.destroy(); reject(new Error('Download timeout')); });
                req.end();
            };
            doRequest(url, maxRedirects);
        });
    }

    // List image files in a public Google Drive folder using embeddedfolderview
    async listFolderImages(folderId) {
        const url = `https://drive.google.com/embeddedfolderview?id=${folderId}&sort=2&direction=a&chrome=false`;
        const { statusCode, body } = await this._fetchText(url);

        if (statusCode !== 200) {
            throw new Error(`HTTP ${statusCode} fetching folder. Make sure it's shared as "Anyone with the link can view".`);
        }

        // Detect sign-in redirect (private folder)
        if (body.includes('accounts.google.com') || body.includes('ServiceLogin') || body.includes('Sign in')) {
            throw new Error('This folder is private. In Google Drive, right-click the folder → Share → set to "Anyone with the link can view".');
        }

        // Extract folder name from page title
        const titleMatch = body.match(/<title>([^<]*)<\/title>/i);
        const folderName = (titleMatch
            ? titleMatch[1].replace(/\s*[-–]\s*Google\s*Drive\s*$/i, '').trim()
            : '') || folderId;

        // Extract file IDs from links: href="https://drive.google.com/file/d/FILE_ID/view..."
        const fileIds = [...body.matchAll(/href="https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{20,})\/view/g)]
            .map(m => m[1]);

        // Extract filenames from entry title divs
        const fileNames = [...body.matchAll(/<div[^>]+class="flip-entry-title"[^>]*>([^<]+)<\/div>/g)]
            .map(m => m[1].trim());

        const count = Math.min(fileIds.length, fileNames.length);
        const files = [];
        for (let i = 0; i < count; i++) {
            const name = fileNames[i];
            if (IMAGE_EXTENSIONS.includes(path.extname(name).toLowerCase())) {
                files.push({ id: fileIds[i], name });
            }
        }

        return { folderName, files };
    }

    async syncFolder(folderId) {
        if (this.isSyncing) return { message: 'Sync already in progress', syncing: true };
        if (!folderId) throw new Error('No folder ID provided');

        this.isSyncing = true;
        let downloaded = 0;

        try {
            const { folderName, files } = await this.listFolderImages(folderId);
            this.currentFolderName = folderName;

            const localFolder = this.getCachePath(folderName);
            if (!fs.existsSync(localFolder)) {
                fs.mkdirSync(localFolder, { recursive: true });
            }

            const existingFiles = new Set(fs.readdirSync(localFolder));
            console.log(`🔄 Drive Sync: Found ${files.length} images in "${folderName}"`);

            for (const file of files) {
                const safeFilename = path.basename(file.name);
                if (!safeFilename) continue;
                if (existingFiles.has(safeFilename)) continue; // already cached

                const localPath = path.join(localFolder, safeFilename);
                const downloadUrl = `https://drive.google.com/uc?export=download&id=${file.id}`;

                try {
                    await this._downloadBinary(downloadUrl, localPath);
                    downloaded++;
                    console.log(`  📥 Downloaded: ${file.name}`);
                } catch (dlErr) {
                    console.error(`  ❌ Failed to download ${file.name}:`, dlErr.message);
                    // Remove partial file if it exists
                    if (fs.existsSync(localPath)) fs.unlinkSync(localPath);
                }
            }

            this.totalCachedFiles = this.countCachedFiles(folderName);
            this.lastSync = new Date().toISOString();
            this.filesDownloaded = downloaded;
            this.isSyncing = false;

            return {
                success: true,
                folderName,
                localPath: localFolder,
                totalCloudFiles: files.length,
                totalCachedFiles: this.totalCachedFiles,
                newDownloaded: downloaded,
                lastSync: this.lastSync
            };
        } catch (err) {
            this.isSyncing = false;
            throw err;
        }
    }
}

module.exports = { DriveSync };

// ==============================================================================
// Google Drive Sync Module
// Descarca imagini din Google Drive intr-un folder local cache
// ==============================================================================

const { google } = require('googleapis');
const fs = require('fs');
const path = require('path');

const SCOPES = ['https://www.googleapis.com/auth/drive.readonly'];
const TOKEN_PATH = path.join(__dirname, '..', 'drive-token.json');
const CREDENTIALS_PATH = path.join(__dirname, '..', 'credentials.json');

class DriveSync {
    constructor(cacheFolder) {
        this.cacheFolder = cacheFolder;
        this.oAuth2Client = null;
        this.drive = null;
        this.isSyncing = false;
        this.lastSync = null;
        this.filesDownloaded = 0;
        this.totalCachedFiles = 0;
        this.currentFolderName = '';
        this._initClient();
    }

    _initClient() {
        try {
            if (fs.existsSync(CREDENTIALS_PATH)) {
                const credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf8'));
                const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web || {};
                
                if (client_id && client_secret) {
                    this.oAuth2Client = new google.auth.OAuth2(
                        client_id,
                        client_secret,
                        redirect_uris ? redirect_uris[0] : 'http://localhost:3000/api/drive/callback'
                    );

                    // Try to load saved token
                    if (fs.existsSync(TOKEN_PATH)) {
                        const token = JSON.parse(fs.readFileSync(TOKEN_PATH, 'utf8'));
                        this.oAuth2Client.setCredentials(token);
                        this.drive = google.drive({ version: 'v3', auth: this.oAuth2Client });
                        console.log('🔗 Google Drive: Authenticated from saved token');
                    }
                }
            } else {
                console.log('📝 Google Drive: No credentials.json found. Drive sync disabled.');
                console.log('   To enable, create a project at https://console.cloud.google.com/');
                console.log('   Enable Drive API, create OAuth2 credentials, and save as credentials.json');
            }
        } catch (err) {
            console.log('⚠️  Google Drive init error:', err.message);
        }
    }

    getAuthUrl() {
        if (!this.oAuth2Client) {
            throw new Error('Google Drive credentials not configured. Place credentials.json in project root.');
        }
        return this.oAuth2Client.generateAuthUrl({
            access_type: 'offline',
            scope: SCOPES,
            prompt: 'consent'
        });
    }

    async handleAuthCode(code) {
        if (!this.oAuth2Client) {
            throw new Error('Google Drive credentials not configured.');
        }
        const { tokens } = await this.oAuth2Client.getToken(code);
        this.oAuth2Client.setCredentials(tokens);
        this.drive = google.drive({ version: 'v3', auth: this.oAuth2Client });
        
        // Save token for future use
        fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens));
        console.log('✅ Google Drive: Successfully authenticated and token saved');
    }

    isAuthenticated() {
        return this.drive !== null;
    }

    logout() {
        if (fs.existsSync(TOKEN_PATH)) {
            fs.unlinkSync(TOKEN_PATH);
        }

        if (this.oAuth2Client) {
            this.oAuth2Client.setCredentials({});
        }

        this.drive = null;
        this.isSyncing = false;
        this.lastSync = null;
        this.filesDownloaded = 0;
        this.totalCachedFiles = 0;
        this.currentFolderName = '';
        console.log('Google Drive: Logged out and local token removed');
    }

    // Extract folder ID from a Google Drive link or raw ID
    static extractFolderId(input) {
        if (!input) return null;
        input = input.trim();

        // Pattern: https://drive.google.com/drive/folders/FOLDER_ID?...
        const match = input.match(/\/folders\/([a-zA-Z0-9_-]+)/);
        if (match) return match[1];

        // Pattern: https://drive.google.com/drive/u/0/folders/FOLDER_ID
        const match2 = input.match(/folders\/([a-zA-Z0-9_-]+)/);
        if (match2) return match2[1];

        // If it looks like a raw ID (no slashes, reasonable length)
        if (/^[a-zA-Z0-9_-]{10,}$/.test(input)) return input;

        return null;
    }

    // Get folder name from folder ID
    async getFolderName(folderId) {
        if (!this.drive) throw new Error('Not authenticated');
        try {
            const response = await this.drive.files.get({
                fileId: folderId,
                fields: 'name'
            });
            return response.data.name || folderId;
        } catch (err) {
            console.warn('Could not get folder name:', err.message);
            return folderId;
        }
    }

    // Get the local cache path for a specific folder
    getCachePath(folderName) {
        return path.join(this.cacheFolder, folderName || 'default');
    }

    // Count cached files
    countCachedFiles(folderName) {
        const cachePath = this.getCachePath(folderName);
        if (!fs.existsSync(cachePath)) return 0;
        const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp'];
        return fs.readdirSync(cachePath)
            .filter(f => IMAGE_EXTENSIONS.includes(path.extname(f).toLowerCase()))
            .length;
    }

    async syncFolder(folderId) {
        if (!this.drive) throw new Error('Not authenticated with Google Drive');
        if (this.isSyncing) return { message: 'Sync already in progress', syncing: true };
        if (!folderId) throw new Error('No folder ID provided');

        this.isSyncing = true;
        let downloaded = 0;

        try {
            // Get folder name for local directory
            const folderName = await this.getFolderName(folderId);
            this.currentFolderName = folderName;
            const localFolder = this.getCachePath(folderName);

            // Ensure local folder exists
            if (!fs.existsSync(localFolder)) {
                fs.mkdirSync(localFolder, { recursive: true });
            }

            // Query: images inside this folder
            const query = `mimeType contains 'image/' and trashed=false and '${folderId}' in parents`;

            const response = await this.drive.files.list({
                q: query,
                fields: 'files(id, name, mimeType, size, modifiedTime)',
                orderBy: 'modifiedTime desc',
                pageSize: 200
            });

            const cloudFiles = response.data.files || [];
            console.log(`🔄 Drive Sync: Found ${cloudFiles.length} images in "${folderName}"`);

            // Check which files we already have
            const existingFiles = fs.existsSync(localFolder) 
                ? new Set(fs.readdirSync(localFolder)) 
                : new Set();

            for (const file of cloudFiles) {
                const localPath = path.join(localFolder, file.name);
                
                // Skip if already exists with same size
                if (existingFiles.has(file.name)) {
                    try {
                        const localStats = fs.statSync(localPath);
                        if (file.size && localStats.size === parseInt(file.size)) {
                            continue;
                        }
                    } catch (e) {
                        // File might have been deleted, re-download
                    }
                }

                // Download
                try {
                    const dest = fs.createWriteStream(localPath);
                    const dlResponse = await this.drive.files.get(
                        { fileId: file.id, alt: 'media' },
                        { responseType: 'stream' }
                    );

                    await new Promise((resolve, reject) => {
                        dlResponse.data
                            .on('end', resolve)
                            .on('error', reject)
                            .pipe(dest);
                    });

                    downloaded++;
                    console.log(`  📥 Downloaded: ${file.name}`);
                } catch (dlErr) {
                    console.error(`  ❌ Failed to download ${file.name}:`, dlErr.message);
                }
            }

            this.totalCachedFiles = this.countCachedFiles(folderName);
            this.lastSync = new Date().toISOString();
            this.filesDownloaded = downloaded;
            this.isSyncing = false;

            return {
                success: true,
                folderName,
                totalCloudFiles: cloudFiles.length,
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

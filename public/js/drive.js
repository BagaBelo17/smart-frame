// ==============================================================================
// Drive UI Module
// Public folder sync — no OAuth, no credentials.json required.
// ==============================================================================

const DriveUI = (() => {
    const linkInput = document.getElementById('drive-link-input');
    const syncBtn = document.getElementById('drive-sync-btn');
    const autoSyncSelect = document.getElementById('drive-autosync-select');
    const syncStatus = document.getElementById('drive-sync-status');
    const folderNameEl = document.getElementById('drive-folder-name');
    const filesCountEl = document.getElementById('drive-files-count');

    let autoSyncTimer = null;
    let savedLink = '';

    // --- Sync ---
    async function syncNow() {
        const link = linkInput.value.trim() || savedLink;
        if (!link) {
            alert('Introdu un link de folder Google Drive!');
            return;
        }

        savedLink = link;
        try { localStorage.setItem('ramaFoto_driveLink', link); } catch (e) {}

        syncBtn.textContent = '⏳ Se sincronizează...';
        syncBtn.disabled = true;
        syncStatus.textContent = 'Sincronizare în curs...';
        folderNameEl.textContent = '';
        filesCountEl.textContent = '';

        try {
            const res = await fetch('/api/drive/sync', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ link })
            });
            const data = await res.json();

            if (data.success) {
                updateSyncInfo(data);

                // Switch slideshow to the downloaded folder
                if (data.localPath) {
                    try {
                        await fetch('/api/settings/folder', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ folder: data.localPath })
                        });
                    } catch (e) {
                        console.warn('Could not switch folder to drive cache:', e.message);
                    }
                }

                document.dispatchEvent(new CustomEvent('folderChanged'));
            } else if (data.syncing) {
                syncStatus.textContent = 'Sync deja în curs...';
            } else {
                syncStatus.textContent = '❌ ' + (data.error || 'Eroare la sync');
            }
        } catch (err) {
            syncStatus.textContent = '❌ ' + err.message;
        }

        syncBtn.textContent = '🔄 Sync Acum';
        syncBtn.disabled = false;
    }

    function updateSyncInfo(data) {
        const time = data.lastSync
            ? new Date(data.lastSync).toLocaleTimeString('ro-RO')
            : '';
        syncStatus.textContent = `✅ Ultima sincronizare: ${time}`;
        if (data.folderName) folderNameEl.textContent = `📁 ${data.folderName}`;
        const cached = data.totalCachedFiles || 0;
        const newDl = data.newDownloaded || 0;
        filesCountEl.textContent = `📷 ${cached} imagini` + (newDl > 0 ? ` (+${newDl} noi)` : '');
    }

    // --- Auto-Sync ---
    function startAutoSync(intervalMs) {
        stopAutoSync();
        if (!intervalMs) return;
        autoSyncTimer = setInterval(() => {
            if (savedLink) syncNow();
        }, intervalMs);
    }

    function stopAutoSync() {
        if (autoSyncTimer) { clearInterval(autoSyncTimer); autoSyncTimer = null; }
    }

    return {
        init() {
            // Restore saved link
            try {
                savedLink = localStorage.getItem('ramaFoto_driveLink') || '';
                if (savedLink) linkInput.value = savedLink;
            } catch (e) {}

            // Restore last sync display from status endpoint
            fetch('/api/drive/status')
                .then(r => r.json())
                .then(data => { if (data.lastSync) updateSyncInfo(data); })
                .catch(() => {});

            syncBtn.addEventListener('click', (e) => { e.stopPropagation(); syncNow(); });

            autoSyncSelect.addEventListener('change', (e) => {
                e.stopPropagation();
                const ms = parseInt(autoSyncSelect.value, 10);
                startAutoSync(ms);
                try { localStorage.setItem('ramaFoto_driveAutoSync', autoSyncSelect.value); } catch (e) {}
            });

            // Restore auto-sync state
            try {
                const saved = localStorage.getItem('ramaFoto_driveAutoSync');
                if (saved && saved !== '0') {
                    autoSyncSelect.value = saved;
                    startAutoSync(parseInt(saved, 10));
                }
            } catch (e) {}

            linkInput.addEventListener('change', () => {
                savedLink = linkInput.value.trim();
                try { localStorage.setItem('ramaFoto_driveLink', savedLink); } catch (e) {}
            });
        }
    };
})();

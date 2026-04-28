// ==============================================================================
// Drive UI Module
// Gestioneaza interfata Google Drive: auth, link input, sync, auto-sync
// ==============================================================================

const DriveUI = (() => {
    // --- DOM ---
    const notConfigured = document.getElementById('drive-not-configured');
    const configured = document.getElementById('drive-configured');
    const authBtn = document.getElementById('drive-auth-btn');
    const linkInput = document.getElementById('drive-link-input');
    const syncBtn = document.getElementById('drive-sync-btn');
    const logoutBtn = document.getElementById('drive-logout-btn');
    const autoSyncToggle = document.getElementById('drive-autosync-toggle');
    const syncStatus = document.getElementById('drive-sync-status');
    const folderNameEl = document.getElementById('drive-folder-name');
    const filesCountEl = document.getElementById('drive-files-count');

    let autoSyncTimer = null;
    let savedLink = '';
    const AUTO_SYNC_INTERVAL = 10000; // 10 seconds

    // --- Check auth status on init ---
    async function checkStatus() {
        try {
            const res = await fetch('/api/drive/status');
            const data = await res.json();

            if (data.authenticated) {
                notConfigured.style.display = 'none';
                configured.style.display = 'block';
                
                if (data.lastSync) {
                    updateSyncInfo(data);
                }
            } else {
                notConfigured.style.display = 'block';
                configured.style.display = 'none';
                syncStatus.textContent = 'Niciun sync efectuat';
                folderNameEl.textContent = '';
                filesCountEl.textContent = '';
            }
        } catch (err) {
            console.log('Drive status check failed:', err.message);
        }
    }

    // --- Auth flow ---
    async function startAuth() {
        try {
            authBtn.textContent = 'Se conectează...';
            authBtn.disabled = true;

            const res = await fetch('/api/drive/auth-url');
            const data = await res.json();

            if (data.error) {
                alert('⚠️ Nu se poate conecta la Google Drive.\n\n' + data.error + 
                    '\n\nAsigură-te că fișierul credentials.json este în folderul proiectului.');
                authBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7.71 3.5L1.15 15l3.44 5.96h6.57L17.73 9.5 11.15 3.5H7.71zm.57 1.73h2.72l5.3 5.27-4.25 7.36H6.59l-2.3-3.98L7.71 5.5l.57-.27z"/></svg> Conectează Google Drive`;
                authBtn.disabled = false;
                return;
            }

            if (data.url) {
                // Open Google auth page
                window.open(data.url, 'driveAuth', 'width=600,height=700');

                // Show the input section instead of a blocked prompt
                const codeSection = document.getElementById('drive-code-section');
                const codeInput = document.getElementById('drive-code-input');
                const codeSubmit = document.getElementById('drive-code-submit');
                
                if (codeSection) {
                    codeSection.style.display = 'block';
                    authBtn.innerHTML = `1. Copiază codul din fereastra Google`;
                    
                    codeSubmit.onclick = () => {
                        const code = codeInput.value.trim();
                        if (code) {
                            codeSection.style.display = 'none';
                            submitAuthCode(code);
                            authBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7.71 3.5L1.15 15l3.44 5.96h6.57L17.73 9.5 11.15 3.5H7.71zm.57 1.73h2.72l5.3 5.27-4.25 7.36H6.59l-2.3-3.98L7.71 5.5l.57-.27z"/></svg> Conectează Google Drive`;
                            authBtn.disabled = false;
                            codeInput.value = '';
                        }
                    };
                }
            }
        } catch (err) {
            alert('Eroare la conectare: ' + err.message);
            authBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7.71 3.5L1.15 15l3.44 5.96h6.57L17.73 9.5 11.15 3.5H7.71zm.57 1.73h2.72l5.3 5.27-4.25 7.36H6.59l-2.3-3.98L7.71 5.5l.57-.27z"/></svg> Conectează Google Drive`;
            authBtn.disabled = false;
        }
    }

    async function submitAuthCode(code) {
        try {
            const res = await fetch('/api/drive/auth-callback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code })
            });
            const data = await res.json();

            if (data.success) {
                checkStatus();
            } else {
                alert('Autorizare eșuată: ' + (data.error || 'Eroare necunoscută'));
            }
        } catch (err) {
            alert('Eroare: ' + err.message);
        }
    }

    async function logout() {
        if (!confirm('Vrei să te deconectezi de la Google Drive?')) return;

        logoutBtn.textContent = 'Se deconectează...';
        logoutBtn.disabled = true;

        try {
            const res = await fetch('/api/drive/logout', { method: 'POST' });
            const data = await res.json();

            if (data.success) {
                stopAutoSync();
                savedLink = '';
                linkInput.value = '';
                autoSyncToggle.checked = false;
                syncStatus.textContent = 'Niciun sync efectuat';
                folderNameEl.textContent = '';
                filesCountEl.textContent = '';
                try {
                    localStorage.removeItem('ramaFoto_driveLink');
                    localStorage.setItem('ramaFoto_driveAutoSync', 'false');
                } catch(e) {}
                checkStatus();
            } else {
                alert('Delogare eșuată: ' + (data.error || 'Eroare necunoscută'));
            }
        } catch (err) {
            alert('Eroare la delogare: ' + err.message);
        }

        logoutBtn.textContent = 'Deconectează';
        logoutBtn.disabled = false;
    }

    // --- Sync ---
    async function syncNow() {
        const link = linkInput.value.trim() || savedLink;
        if (!link) {
            alert('Introdu un link de folder Google Drive!');
            return;
        }

        savedLink = link;
        // Save link to localStorage
        try { localStorage.setItem('ramaFoto_driveLink', link); } catch(e) {}

        syncBtn.textContent = '⏳ Se sincronizează...';
        syncBtn.disabled = true;
        syncStatus.textContent = 'Sincronizare în curs...';

        try {
            const res = await fetch('/api/drive/sync', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ link })
            });
            const data = await res.json();

            if (data.success) {
                updateSyncInfo(data);
                
                // Refresh slideshow images
                document.dispatchEvent(new CustomEvent('folderChanged'));
            } else if (data.syncing) {
                syncStatus.textContent = 'Sync deja în curs...';
            } else {
                syncStatus.textContent = '❌ ' + (data.error || 'Eroare la sync');
            }
        } catch (err) {
            syncStatus.textContent = '❌ Eroare: ' + err.message;
        }

        syncBtn.textContent = '🔄 Sync Acum';
        syncBtn.disabled = false;
    }

    function updateSyncInfo(data) {
        const time = data.lastSync 
            ? new Date(data.lastSync).toLocaleTimeString('ro-RO') 
            : '';
        
        syncStatus.textContent = `✅ Ultima sincronizare: ${time}`;
        
        if (data.folderName) {
            folderNameEl.textContent = `📁 ${data.folderName}`;
        }
        
        const cached = data.totalCachedFiles || data.totalCloudFiles || 0;
        const newDl = data.newDownloaded || 0;
        filesCountEl.textContent = `📷 ${cached} imagini` + (newDl > 0 ? ` (+${newDl} noi)` : '');
    }

    // --- Auto-Sync ---
    function startAutoSync() {
        stopAutoSync();
        autoSyncTimer = setInterval(() => {
            if (savedLink) {
                console.log('🔄 Auto-sync triggered');
                syncNow();
            }
        }, AUTO_SYNC_INTERVAL);
    }

    function stopAutoSync() {
        if (autoSyncTimer) {
            clearInterval(autoSyncTimer);
            autoSyncTimer = null;
        }
    }

    return {
        init() {
            // Load saved link
            try {
                savedLink = localStorage.getItem('ramaFoto_driveLink') || '';
                if (savedLink) linkInput.value = savedLink;
            } catch(e) {}

            // Check status
            checkStatus();

            // Auth button
            authBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                startAuth();
            });

            // Sync button
            syncBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                syncNow();
            });

            // Logout button
            logoutBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                logout();
            });

            // Auto-sync toggle
            autoSyncToggle.addEventListener('change', () => {
                if (autoSyncToggle.checked) {
                    startAutoSync();
                } else {
                    stopAutoSync();
                }
                try { localStorage.setItem('ramaFoto_driveAutoSync', autoSyncToggle.checked); } catch(e) {}
            });

            // Restore auto-sync state
            try {
                const autoSync = localStorage.getItem('ramaFoto_driveAutoSync');
                if (autoSync === 'true') {
                    autoSyncToggle.checked = true;
                    startAutoSync();
                }
            } catch(e) {}

            // Save link on change
            linkInput.addEventListener('change', () => {
                savedLink = linkInput.value.trim();
                try { localStorage.setItem('ramaFoto_driveLink', savedLink); } catch(e) {}
            });
        }
    };
})();

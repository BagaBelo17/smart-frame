// ==============================================================================
// Settings Module
// Panel de setari cu persistenta in localStorage
// ==============================================================================

const Settings = (() => {
    const STORAGE_KEY = 'ramaFoto_settings';

    // --- Defaults ---
    const defaults = {
        slideInterval: 5,
        transitionSpeed: 1,
        transitionType: 'fade',
        fitMode: 'cover',
        shuffle: false,
        kenBurns: false,
        overlayVisible: true,
        timeFormat: '24h',
        audioEnabled: false,
        audioVolume: 50,
        folderPath: '',
        driveAutoSync: false,
        driveSyncInterval: 60,
        driveFolderId: ''
    };

    let current = { ...defaults };

    // --- DOM ---
    const panel = document.getElementById('settings-panel');
    const backdrop = document.getElementById('settings-backdrop');
    const settingsBtn = document.getElementById('settings-btn');
    const closeBtn = document.getElementById('settings-close');

    // Controls
    const slideIntervalInput = document.getElementById('slide-interval');
    const slideIntervalValue = document.getElementById('slide-interval-value');
    const transitionSpeedInput = document.getElementById('transition-speed');
    const transitionSpeedValue = document.getElementById('transition-speed-value');
    const transitionTypeSelect = document.getElementById('transition-type');
    const fitModeSelect = document.getElementById('fit-mode');
    const shuffleToggle = document.getElementById('shuffle-toggle');
    const kenBurnsToggle = document.getElementById('kenburns-toggle');
    const overlayToggle = document.getElementById('overlay-toggle');
    const timeFormatSelect = document.getElementById('time-format');
    const audioToggle = document.getElementById('audio-toggle');
    const audioVolumeInput = document.getElementById('audio-volume');
    const audioVolumeValue = document.getElementById('audio-volume-value');
    const folderBrowseBtn = document.getElementById('folder-browse-btn');
    const currentFolderPath = document.getElementById('current-folder-path');

    // --- Persistence ---
    function save() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
        } catch (e) {
            console.warn('Could not save settings:', e.message);
        }
    }

    function load() {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored) {
                const parsed = JSON.parse(stored);
                current = { ...defaults, ...parsed };
            }
        } catch (e) {
            console.warn('Could not load settings:', e.message);
        }
    }

    // --- Apply settings to UI controls ---
    function applyToUI() {
        slideIntervalInput.value = current.slideInterval;
        slideIntervalValue.textContent = `${current.slideInterval}s`;
        
        transitionSpeedInput.value = current.transitionSpeed;
        transitionSpeedValue.textContent = `${current.transitionSpeed.toFixed(1)}s`;
        
        transitionTypeSelect.value = current.transitionType;
        fitModeSelect.value = current.fitMode;
        shuffleToggle.checked = current.shuffle;
        kenBurnsToggle.checked = current.kenBurns;
        overlayToggle.checked = current.overlayVisible;
        timeFormatSelect.value = current.timeFormat;
        audioToggle.checked = current.audioEnabled;
        audioVolumeInput.value = current.audioVolume;
        audioVolumeValue.textContent = `${current.audioVolume}%`;
    }

    // --- Push settings to other modules ---
    function pushToModules() {
        Slideshow.updateSettings({
            interval: current.slideInterval * 1000,
            transitionSpeed: current.transitionSpeed,
            transitionType: current.transitionType,
            fitMode: current.fitMode,
            shuffle: current.shuffle,
            kenBurns: current.kenBurns
        });

        Overlay.setVisible(current.overlayVisible);
        Overlay.setFormat(current.timeFormat === '24h');

        // Audio
        const audio = document.getElementById('bg-audio');
        audio.volume = current.audioVolume / 100;
    }

    // --- Open/Close Panel ---
    function openPanel() {
        panel.classList.add('open');
        backdrop.classList.add('visible');
        // Prevent hiding UI while settings open
        document.body.classList.add('ui-visible');
    }

    function closePanel() {
        panel.classList.remove('open');
        backdrop.classList.remove('visible');
    }

    // --- Folder Change ---
    async function applyFolder() {
        const folderPath = folderInput.value.trim();
        if (!folderPath) return;

        try {
            const res = await fetch('/api/settings/folder', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ folder: folderPath })
            });
            const data = await res.json();

            if (data.success) {
                current.folderPath = folderPath;
                currentFolderPath.textContent = folderPath;
                folderInput.value = '';
                save();

                // Refresh images
                document.dispatchEvent(new CustomEvent('folderChanged'));
            } else {
                alert('Eroare: ' + (data.error || 'Folder invalid'));
            }
        } catch (err) {
            alert('Eroare la conectarea cu serverul: ' + err.message);
        }
    }

    // --- Reset ---
    function resetSettings() {
        if (!confirm('Ești sigur că vrei să resetezi toate setările?')) return;
        current = { ...defaults };
        save();
        applyToUI();
        pushToModules();
    }

    // --- Event Binding ---
    function bindEvents() {
        // Open/Close
        settingsBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (panel.classList.contains('open')) {
                closePanel();
            } else {
                openPanel();
            }
        });
        closeBtn.addEventListener('click', (e) => { e.stopPropagation(); closePanel(); });
        backdrop.addEventListener('click', closePanel);

        // Prevent clicks inside panel from closing it
        panel.addEventListener('click', (e) => e.stopPropagation());

        // Slide interval
        slideIntervalInput.addEventListener('input', () => {
            current.slideInterval = parseInt(slideIntervalInput.value);
            slideIntervalValue.textContent = `${current.slideInterval}s`;
            save();
            pushToModules();
        });

        // Transition speed
        transitionSpeedInput.addEventListener('input', () => {
            current.transitionSpeed = parseFloat(transitionSpeedInput.value);
            transitionSpeedValue.textContent = `${current.transitionSpeed.toFixed(1)}s`;
            save();
            pushToModules();
        });

        // Transition type
        transitionTypeSelect.addEventListener('change', () => {
            current.transitionType = transitionTypeSelect.value;
            save();
            pushToModules();
        });

        // Fit mode
        fitModeSelect.addEventListener('change', () => {
            current.fitMode = fitModeSelect.value;
            save();
            pushToModules();
        });

        // Shuffle
        shuffleToggle.addEventListener('change', () => {
            current.shuffle = shuffleToggle.checked;
            save();
            pushToModules();
        });

        // Zoom In (Ken Burns)
        kenBurnsToggle.addEventListener('change', () => {
            current.kenBurns = kenBurnsToggle.checked;
            save();
            pushToModules();
        });

        // Overlay
        overlayToggle.addEventListener('change', () => {
            current.overlayVisible = overlayToggle.checked;
            save();
            pushToModules();
        });

        // Time format
        timeFormatSelect.addEventListener('change', () => {
            current.timeFormat = timeFormatSelect.value;
            save();
            pushToModules();
        });

        // Audio toggle
        audioToggle.addEventListener('change', () => {
            current.audioEnabled = audioToggle.checked;
            save();
            document.dispatchEvent(new CustomEvent('audioSettingChanged', {
                detail: { enabled: current.audioEnabled }
            }));
        });

        // Audio volume
        audioVolumeInput.addEventListener('input', () => {
            current.audioVolume = parseInt(audioVolumeInput.value);
            audioVolumeValue.textContent = `${current.audioVolume}%`;
            const audio = document.getElementById('bg-audio');
            audio.volume = current.audioVolume / 100;
            save();
        });

        // Browse folder
        folderBrowseBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            folderBrowseBtn.textContent = 'Se deschide...';
            folderBrowseBtn.disabled = true;
            try {
                const res = await fetch('/api/browse-folder');
                const data = await res.json();
                if (data.success) {
                    current.folderPath = data.folder;
                    currentFolderPath.textContent = data.folder;
                    save();
                    document.dispatchEvent(new CustomEvent('folderChanged'));
                }
            } catch (err) {
                alert('Eroare: ' + err.message);
            }
            folderBrowseBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg> Browse...`;
            folderBrowseBtn.disabled = false;
        });

        // Sync toggle when mute button is pressed in control bar
        document.addEventListener('audioMuteToggled', (e) => {
            current.audioEnabled = !e.detail.muted;
            audioToggle.checked = current.audioEnabled;
            save();
        });

    }

    return {
        init() {
            load();
            applyToUI();
            bindEvents();
            // Push initial settings after a small delay for other modules
            setTimeout(() => pushToModules(), 100);
        },

        get(key) {
            return current[key];
        },

        set(key, value) {
            current[key] = value;
            save();
        },

        setFolderDisplay(folderPath) {
            currentFolderPath.textContent = folderPath;
        },

        isOpen() {
            return panel.classList.contains('open');
        }
    };
})();

// ==============================================================================
// App.js — Orchestrator Principal
// Rama Foto Inteligenta
// Autor: Atanasiu Stefan, 331AA
// ==============================================================================

const App = (() => {
    // --- State ---
    let uiVisible = false;
    let hideTimer = null;
    const UI_HIDE_DELAY = 3000; // 3 seconds of inactivity
    let refreshTimer = null;
    const REFRESH_INTERVAL = 10000; // 10 seconds
    let audioFiles = [];
    let currentAudioIndex = 0;

    // --- UI Visibility ---
    function showUI() {
        uiVisible = true;
        document.body.classList.add('ui-visible');
        resetHideTimer();
    }

    function hideUI() {
        // Don't hide if settings panel is open
        if (Settings.isOpen()) return;
        
        uiVisible = false;
        document.body.classList.remove('ui-visible');
    }

    function resetHideTimer() {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(hideUI, UI_HIDE_DELAY);
    }

    // --- Fetch Images from Server ---
    async function fetchImages() {
        try {
            const res = await fetch('/api/images');
            const data = await res.json();
            
            if (data.images && data.images.length > 0) {
                Slideshow.setImages(data.images);
                
                // Update folder display
                if (data.folder) {
                    Settings.setFolderDisplay(data.folder);
                }
            } else {
                Slideshow.setImages([]);
            }
            
            return data;
        } catch (err) {
            console.error('Failed to fetch images:', err.message);
            return null;
        }
    }

    // --- Fetch Audio Files ---
    async function fetchAudio() {
        try {
            const res = await fetch('/api/audio');
            const data = await res.json();
            audioFiles = data.audio || [];
            updateAudioUI();
        } catch (err) {
            console.log('No audio files available');
        }
    }

    function updateAudioUI() {
        const audioList = document.getElementById('audio-file-list');
        audioList.innerHTML = '';

        if (audioFiles.length === 0) {
            audioList.innerHTML = '<span style="color: var(--text-muted); font-size: 0.75rem;">Niciun fișier audio găsit</span>';
            return;
        }

        audioFiles.forEach((file, index) => {
            const item = document.createElement('div');
            item.className = 'audio-file-item';
            item.textContent = `🎵 ${file.name}`;
            item.addEventListener('click', () => playAudioFile(index));
            audioList.appendChild(item);
        });
    }

    function playAudioFile(index) {
        if (index < 0 || index >= audioFiles.length) return;
        
        currentAudioIndex = index;
        const audio = document.getElementById('bg-audio');
        audio.src = audioFiles[index].path;
        audio.play().catch(e => console.log('Audio autoplay blocked:', e.message));

        // Update UI
        const items = document.querySelectorAll('.audio-file-item');
        items.forEach((item, i) => {
            item.classList.toggle('playing', i === index);
        });
    }

    // --- Auto-Refresh (poll for new images) ---
    function startRefresh() {
        refreshTimer = setInterval(async () => {
            const oldCount = Slideshow.getImages().length;
            const data = await fetchImages();
            if (data && data.images && data.images.length > oldCount) {
                console.log(`🔄 Refresh: ${data.images.length - oldCount} new images added`);
            }
        }, REFRESH_INTERVAL);
    }

    // --- Event Handlers ---
    function setupEventListeners() {
        // Mouse movement shows UI
        document.addEventListener('mousemove', () => {
            showUI();
        });

        // Click shows UI
        document.addEventListener('click', (e) => {
            // Don't trigger if clicking settings panel or controls
            if (e.target.closest('.settings-panel') || 
                e.target.closest('.control-bar') ||
                e.target.closest('.settings-btn')) return;
            
            showUI();
        });

        // Touch events for mobile
        document.addEventListener('touchstart', () => {
            showUI();
        }, { passive: true });

        // Folder changed event
        document.addEventListener('folderChanged', async () => {
            await fetchImages();
        });

        // Audio setting changed
        document.addEventListener('audioSettingChanged', (e) => {
            const audio = document.getElementById('bg-audio');
            if (e.detail.enabled) {
                if (audioFiles.length > 0 && !audio.src) {
                    playAudioFile(0);
                } else if (audio.src) {
                    audio.play().catch(err => console.log('Audio play blocked:', err.message));
                }
            } else {
                audio.pause();
            }
        });

        // Audio ended — play next
        const audio = document.getElementById('bg-audio');
        audio.addEventListener('ended', () => {
            if (audioFiles.length > 1) {
                currentAudioIndex = (currentAudioIndex + 1) % audioFiles.length;
                playAudioFile(currentAudioIndex);
            }
        });
    }

    // --- Init ---
    return {
        async init() {
            console.log('🖼️ Rama Foto Inteligentă — Inițializare...');

            // Initialize modules
            Slideshow.init();
            Overlay.init();
            Controls.init();
            Settings.init();
            DriveUI.init();

            // Fetch initial data
            await fetchImages();
            await fetchAudio();

            // Setup events
            setupEventListeners();

            // Start auto-refresh
            startRefresh();

            // Auto-start slideshow
            setTimeout(() => {
                Slideshow.play();
            }, 500);

            // Show UI briefly on load
            showUI();

            console.log('✅ Inițializare completă!');
        }
    };
})();

// --- Start App ---
document.addEventListener('DOMContentLoaded', () => {
    App.init();
});

// ==============================================================================
// Controls Module
// Bara de control: prev, play/pause, next, mute, fullscreen
// ==============================================================================

const Controls = (() => {
    // --- DOM ---
    const prevBtn = document.getElementById('prev-btn');
    const playBtn = document.getElementById('play-btn');
    const nextBtn = document.getElementById('next-btn');
    const muteBtn = document.getElementById('mute-btn');
    const fullscreenBtn = document.getElementById('fullscreen-btn');
    const playIcon = document.getElementById('play-icon');
    const pauseIcon = document.getElementById('pause-icon');
    const muteIconOn = document.getElementById('mute-icon-on');
    const muteIconOff = document.getElementById('mute-icon-off');
    const imageCounter = document.getElementById('image-counter');

    let isMuted = false;

    // --- Button Handlers ---
    function onPrev() {
        Slideshow.previous();
    }

    function onNext() {
        Slideshow.next();
    }

    function onPlayPause() {
        Slideshow.toggle();
    }

    function onMute() {
        isMuted = !isMuted;
        const audio = document.getElementById('bg-audio');
        
        if (isMuted) {
            audio.pause();
        } else {
            audio.play().catch(() => {});
        }
        
        muteBtn.classList.toggle('muted', isMuted);
        muteIconOn.style.display = isMuted ? 'none' : 'block';
        muteIconOff.style.display = isMuted ? 'block' : 'none';

        // Sync with settings toggle
        document.dispatchEvent(new CustomEvent('audioMuteToggled', {
            detail: { muted: isMuted }
        }));
    }

    function isFullscreen() {
        return !!(document.fullscreenElement || document.webkitFullscreenElement ||
                  document.mozFullScreenElement || document.msFullscreenElement);
    }

    function onFullscreen() {
        const el = document.documentElement;
        if (isFullscreen()) {
            // Exit fullscreen — try all vendor prefixes
            if (document.exitFullscreen) {
                document.exitFullscreen();
            } else if (document.webkitExitFullscreen) {
                document.webkitExitFullscreen();
            } else if (document.mozCancelFullScreen) {
                document.mozCancelFullScreen();
            } else if (document.msExitFullscreen) {
                document.msExitFullscreen();
            }
        } else {
            // Enter fullscreen — try all vendor prefixes
            const requestFS = el.requestFullscreen || el.webkitRequestFullscreen ||
                              el.mozRequestFullScreen || el.msRequestFullscreen;
            if (requestFS) {
                requestFS.call(el).catch(err => {
                    console.warn('Fullscreen error:', err.message);
                });
            }
        }
    }

    function updatePlayButton(playing) {
        playIcon.style.display = playing ? 'none' : 'block';
        pauseIcon.style.display = playing ? 'block' : 'none';
    }

    function updateCounter(index, total) {
        if (total > 0) {
            imageCounter.textContent = `${index + 1} / ${total}`;
        } else {
            imageCounter.textContent = '';
        }
    }

    // --- Keyboard Shortcuts ---
    function onKeyDown(e) {
        // Don't capture if settings panel is open or input is focused
        if (document.querySelector('.settings-panel.open') && 
            (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;

        switch(e.key) {
            case ' ':
            case 'Space':
                e.preventDefault();
                onPlayPause();
                break;
            case 'ArrowLeft':
                e.preventDefault();
                onPrev();
                break;
            case 'ArrowRight':
                e.preventDefault();
                onNext();
                break;
            case 'f':
            case 'F':
                if (e.target.tagName !== 'INPUT') {
                    e.preventDefault();
                    onFullscreen();
                }
                break;
            case 'm':
            case 'M':
                if (e.target.tagName !== 'INPUT') {
                    e.preventDefault();
                    onMute();
                }
                break;
            case 's':
            case 'S':
                if (e.target.tagName !== 'INPUT') {
                    e.preventDefault();
                    document.getElementById('settings-btn').click();
                }
                break;
            case 'Escape':
                const panel = document.getElementById('settings-panel');
                if (panel.classList.contains('open')) {
                    e.preventDefault();
                    panel.classList.remove('open');
                    document.getElementById('settings-backdrop').classList.remove('visible');
                }
                break;
        }
    }

    return {
        init() {
            // Button events
            prevBtn.addEventListener('click', (e) => { e.stopPropagation(); onPrev(); });
            nextBtn.addEventListener('click', (e) => { e.stopPropagation(); onNext(); });
            playBtn.addEventListener('click', (e) => { e.stopPropagation(); onPlayPause(); });
            muteBtn.addEventListener('click', (e) => { e.stopPropagation(); onMute(); });
            fullscreenBtn.addEventListener('click', (e) => { e.stopPropagation(); onFullscreen(); });

            // Keyboard
            document.addEventListener('keydown', onKeyDown);

            // Listen for slideshow events
            document.addEventListener('playStateChanged', (e) => {
                updatePlayButton(e.detail.playing);
            });

            document.addEventListener('slideChanged', (e) => {
                updateCounter(e.detail.index, e.detail.total);
            });

            // Sync mute button when settings audio toggle changes
            document.addEventListener('audioSettingChanged', (e) => {
                isMuted = !e.detail.enabled;
                muteBtn.classList.toggle('muted', isMuted);
                muteIconOn.style.display = isMuted ? 'none' : 'block';
                muteIconOff.style.display = isMuted ? 'block' : 'none';
            });
        },

        setMuted(muted) {
            isMuted = muted;
            const audio = document.getElementById('bg-audio');
            audio.muted = muted;
            muteBtn.classList.toggle('muted', muted);
            muteIconOn.style.display = muted ? 'none' : 'block';
            muteIconOff.style.display = muted ? 'block' : 'none';
        }
    };
})();

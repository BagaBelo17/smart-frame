// ==============================================================================
// Slideshow Engine
// Motor principal: timing, tranzitii, preloading, navigare
// ==============================================================================

const Slideshow = (() => {
    // --- State ---
    let images = [];
    let currentIndex = 0;
    let isPlaying = false;
    let timer = null;
    let progressTimer = null;
    let progressStart = 0;
    let shuffledOrder = [];
    let transitioning = false;

    // --- DOM ---
    // We alternate between two layers: layers[0] and layers[1]
    const slide0 = document.getElementById('slide-current');
    const slide1 = document.getElementById('slide-next');
    const layers = [slide0, slide1];
    let frontLayer = 0; // index of the currently visible layer
    const container = document.getElementById('slideshow-container');
    const noImagesState = document.getElementById('no-images-state');
    const progressBar = document.getElementById('progress-bar');

    // --- Settings (defaults, overridden by Settings module) ---
    let settings = {
        interval: 5000,
        transitionSpeed: 1,
        transitionType: 'fade',
        fitMode: 'cover',
        shuffle: false,
        autoRotate: false,
        kenBurns: false
    };

    // --- Private Methods ---

    function generateShuffledOrder() {
        shuffledOrder = [...Array(images.length).keys()];
        for (let i = shuffledOrder.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffledOrder[i], shuffledOrder[j]] = [shuffledOrder[j], shuffledOrder[i]];
        }
    }

    function getEffectiveIndex(index) {
        if (settings.shuffle && shuffledOrder.length === images.length) {
            return shuffledOrder[index % shuffledOrder.length];
        }
        return index % images.length;
    }

    function preloadImage(src) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = src;
        });
    }

    function applyFitMode(imgEl) {
        imgEl.style.objectFit = settings.fitMode;
    }

    function applyAutoRotate(imgEl) {
        if (!settings.autoRotate) {
            imgEl.style.transform = '';
            return;
        }
        if (imgEl.naturalWidth && imgEl.naturalHeight) {
            const imgIsPortrait = imgEl.naturalHeight > imgEl.naturalWidth;
            const screenIsPortrait = window.innerHeight > window.innerWidth;
            if (imgIsPortrait !== screenIsPortrait) {
                imgEl.style.transform = 'rotate(90deg) scale(1.4)';
            } else {
                imgEl.style.transform = '';
            }
        }
    }

    function setTransitionClass() {
        container.classList.remove(
            'transition-fade', 'transition-slide-left', 'transition-slide-right',
            'transition-zoom', 'transition-blur', 'transition-none'
        );
        container.classList.add(`transition-${settings.transitionType}`);
    }

    function setKenBurns() {
        container.classList.toggle('kenburns', settings.kenBurns);
    }

    function updateTransitionSpeed() {
        document.documentElement.style.setProperty('--transition-speed', `${settings.transitionSpeed}s`);
    }

    function startProgress() {
        progressStart = Date.now();
        if (progressTimer) cancelAnimationFrame(progressTimer);

        function updateProgress() {
            const elapsed = Date.now() - progressStart;
            const pct = Math.min((elapsed / settings.interval) * 100, 100);
            progressBar.style.width = `${pct}%`;
            if (pct < 100 && isPlaying) {
                progressTimer = requestAnimationFrame(updateProgress);
            }
        }
        progressTimer = requestAnimationFrame(updateProgress);
    }

    function resetProgress() {
        if (progressTimer) cancelAnimationFrame(progressTimer);
        progressBar.style.width = '0%';
    }

    async function showSlide(index) {
        if (images.length === 0 || transitioning) return;

        const effectiveIdx = getEffectiveIndex(index);
        const imageData = images[effectiveIdx];

        // Preload the image before transitioning
        try {
            await preloadImage(imageData.path);
        } catch (e) {
            console.warn('Failed to preload image:', imageData.name);
        }

        transitioning = true;

        // The back layer is the one NOT currently in front
        const backIndex = 1 - frontLayer;
        const backLayer = layers[backIndex];
        const frontEl = layers[frontLayer];

        // Prepare the back layer with the new image (invisible, behind)
        backLayer.src = imageData.path;
        applyFitMode(backLayer);
        backLayer.onload = () => applyAutoRotate(backLayer);

        // Force a reflow so the browser registers the back layer's non-active state
        // before we start the transition
        void backLayer.offsetHeight;

        // Now swap: deactivate front, activate back
        frontEl.classList.remove('active');
        backLayer.classList.add('active');

        // Update which layer is now in front
        frontLayer = backIndex;
        currentIndex = index;

        // After the transition finishes, mark as done
        setTimeout(() => {
            transitioning = false;

            // Preload the next image in the queue
            const nextNextIdx = getEffectiveIndex(index + 1);
            if (images[nextNextIdx]) {
                preloadImage(images[nextNextIdx].path).catch(() => {});
            }
        }, settings.transitionSpeed * 1000 + 50);

        // Dispatch event
        document.dispatchEvent(new CustomEvent('slideChanged', {
            detail: {
                index: effectiveIdx,
                total: images.length,
                image: imageData
            }
        }));
    }

    function scheduleNext() {
        clearTimeout(timer);
        resetProgress();

        if (!isPlaying || images.length <= 1) return;

        startProgress();
        timer = setTimeout(() => {
            const nextIndex = (currentIndex + 1) % images.length;
            showSlide(nextIndex);
            scheduleNext();
        }, settings.interval);
    }

    // --- Public API ---
    return {
        init() {
            setTransitionClass();
            setKenBurns();
            updateTransitionSpeed();
        },

        setImages(newImages) {
            const hadImages = images.length > 0;
            images = newImages;

            if (images.length === 0) {
                noImagesState.classList.add('visible');
                layers[0].style.opacity = '0';
                layers[1].style.opacity = '0';
                return;
            }

            noImagesState.classList.remove('visible');

            if (settings.shuffle) {
                generateShuffledOrder();
            }

            // If first load, show the first image immediately on frontLayer
            if (!hadImages) {
                currentIndex = 0;
                const effectiveIdx = getEffectiveIndex(0);
                const front = layers[frontLayer];
                front.src = images[effectiveIdx].path;
                applyFitMode(front);
                front.classList.add('active');
                front.onload = () => applyAutoRotate(front);

                document.dispatchEvent(new CustomEvent('slideChanged', {
                    detail: { index: effectiveIdx, total: images.length, image: images[effectiveIdx] }
                }));
            }
        },

        play() {
            if (images.length <= 1) return;
            isPlaying = true;
            scheduleNext();
            document.dispatchEvent(new CustomEvent('playStateChanged', { detail: { playing: true } }));
        },

        pause() {
            isPlaying = false;
            clearTimeout(timer);
            resetProgress();
            document.dispatchEvent(new CustomEvent('playStateChanged', { detail: { playing: false } }));
        },

        toggle() {
            if (isPlaying) this.pause();
            else this.play();
        },

        next() {
            const nextIndex = (currentIndex + 1) % images.length;
            showSlide(nextIndex);
            if (isPlaying) scheduleNext();
        },

        previous() {
            const prevIndex = (currentIndex - 1 + images.length) % images.length;
            showSlide(prevIndex);
            if (isPlaying) scheduleNext();
        },

        updateSettings(newSettings) {
            const oldShuffle = settings.shuffle;
            Object.assign(settings, newSettings);

            setTransitionClass();
            setKenBurns();
            updateTransitionSpeed();

            applyFitMode(layers[0]);
            applyFitMode(layers[1]);

            if (newSettings.shuffle !== undefined && newSettings.shuffle !== oldShuffle) {
                if (newSettings.shuffle) generateShuffledOrder();
            }

            if (isPlaying) scheduleNext();
        },

        isPlaying() {
            return isPlaying;
        },

        getImages() {
            return images;
        },

        getCurrentIndex() {
            return getEffectiveIndex(currentIndex);
        }
    };
})();

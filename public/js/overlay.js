// ==============================================================================
// Overlay Module
// Afiseaza ora si data in coltul dreapta-jos
// ==============================================================================

const Overlay = (() => {
    const overlayEl = document.getElementById('overlay');
    const timeEl = document.getElementById('overlay-time');
    const dateEl = document.getElementById('overlay-date');
    let intervalId = null;
    let format24h = true;
    let visible = true;

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function update() {
        const now = new Date();
        
        let hours = now.getHours();
        let suffix = '';
        
        if (!format24h) {
            suffix = hours >= 12 ? ' PM' : ' AM';
            hours = hours % 12 || 12;
        }

        timeEl.textContent = `${pad(hours)}:${pad(now.getMinutes())}${suffix}`;
        dateEl.textContent = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`;
    }

    return {
        init() {
            update();
            intervalId = setInterval(update, 1000);
        },

        setVisible(isVisible) {
            visible = isVisible;
            overlayEl.classList.toggle('hidden', !isVisible);
        },

        setFormat(is24h) {
            format24h = is24h;
            update();
        },

        isVisible() {
            return visible;
        },

        destroy() {
            if (intervalId) clearInterval(intervalId);
        }
    };
})();

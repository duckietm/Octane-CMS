(() => {
    if (!document.documentElement.classList.contains('hitty-mobile-app')) return;
    let sent = false;
    let loaderSent = false;
    const started = Date.now();
    const check = () => {
        if (sent) return;
        if (!loaderSent && document.querySelector('.nitro-loading')) {
            loaderSent = true;
            parent.postMessage({ type: 'hitty:client-loader-visible' }, '*');
        }
        for (const canvas of document.querySelectorAll('canvas')) {
            if (canvas.width < 100 || canvas.height < 100) continue;
            try {
                // A blank WebGL surface compresses to a very small PNG. Once
                // Nitro paints the room, the encoded canvas is substantially larger.
                if (canvas.toDataURL('image/png').length > 5000) {
                    sent = true;
                    parent.postMessage({ type: 'hitty:client-visual-ready' }, '*');
                    return;
                }
            } catch (_) {
                // Keep polling; WebGL may be between context initialization frames.
            }
        }
        if (Date.now() - started < 30000) requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
})();

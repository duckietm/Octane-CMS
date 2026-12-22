export function mountVoltRewardTrack() {
    document.addEventListener('hitty:reward-track', async () => {
        try {
            const {openVoltPanel} = await import('/assets/volt-panels/panels.js?v=9');
            await openVoltPanel('track');
        } catch (error) {
            const message = document.createElement('p');
            message.className = 'hitty-volt-load-error';
            message.setAttribute('role','alert');
            message.textContent = error.message;
            document.body.append(message);
            setTimeout(() => message.remove(), 5500);
        }
    });
}

/* Hitty build: hitty-reward-track-2026.12.12 */

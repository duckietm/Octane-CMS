(() => {
    // Same selection as HABBO_STICKERS in the native Friends chat. Room chat
    // accepts Unicode, not the private messenger's [sticker:id] payloads.
    const emojis = [
        ['👋', 'Frank'], ['🦆', 'Patito'], ['🗯️', 'Bobba'], ['🏆', 'Trofeo'],
        ['❤️', 'Amor'], ['💀', 'Calavera'], ['😊', 'Sonrisa'], ['💎', 'Diamante'],
        ['🔥', 'Fuego'], ['🎉', 'Fiesta'], ['🍕', 'Pizza'], ['👑', 'Corona'],
        ['👻', 'Fantasma'], ['😎', 'Gafas'], ['😂', 'Risa'], ['⭐', 'Estrella'],
    ];

    function insertEmoji(emoji) {
        const input = document.querySelector('.nitro-chat-input-container input.chat-input');
        if (!input || input.disabled) return;
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? start;
        const value = input.value.slice(0, start) + emoji + input.value.slice(end);
        if (input.maxLength > 0 && value.length > input.maxLength) return;
        // Notify the existing controlled React input without bypassing its state.
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
        input.setSelectionRange(start + emoji.length, start + emoji.length);
        document.querySelector('.nitro-chat-input-container .icon-emoji')?.click();
    }

    function syncPickers() {
        if (!document.documentElement.classList.contains('hitty-mobile-app')) return;
        document.querySelectorAll('.hub-emoji-picker.chat-input-picker').forEach(picker => {
            if (picker.querySelector('.hitty-room-emojis')) return;
            const panel = document.createElement('div');
            panel.className = 'hitty-room-emojis emoji-parent';
            const heading = document.createElement('div');
            heading.className = 'hitty-room-emojis-heading emoji-parent';
            heading.textContent = 'Emojis de Amigos';
            const close = document.createElement('button');
            close.type = 'button';
            close.textContent = '×';
            close.setAttribute('aria-label', 'Cerrar emojis');
            close.onclick = event => {
                event.stopPropagation();
                document.querySelector('.nitro-chat-input-container .icon-emoji')?.click();
            };
            heading.append(close);
            const grid = document.createElement('div');
            grid.className = 'hitty-room-emojis-grid emoji-parent';
            emojis.forEach(([emoji, label]) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.textContent = emoji;
                button.title = label;
                button.setAttribute('aria-label', label);
                button.onpointerdown = event => event.preventDefault();
                button.onclick = event => { event.stopPropagation(); insertEmoji(emoji); };
                grid.append(button);
            });
            panel.append(heading, grid);
            // Keep React-owned children mounted; CSS hides only the old picker UI.
            picker.append(panel);
        });
    }
    new MutationObserver(syncPickers).observe(document.documentElement, { childList: true, subtree: true });
    syncPickers();
})();

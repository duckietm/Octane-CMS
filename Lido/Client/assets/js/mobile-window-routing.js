(() => {
    if (!document.documentElement.classList.contains('hitty-mobile-app')) return;
    const sync = () => {
        document.querySelectorAll('.nitro-help button').forEach(button => {
            if (/Centro de atención|Contacter le support|Contact.*support/i.test(button.textContent)) {
                button.textContent = 'Crear un ticket de ayuda';
            }
        });
        document.querySelectorAll('.nitro-notification, .nitro-notification-alert, .nitro-alert, .nitropedia').forEach(card => {
            const welcome = /Te damos la bienvenida a Habboworld|Bienvenid[oa] a Habboworld|Bienvenue sur Habboworld/i.test(card.textContent);
            card.classList.toggle('hitty-suppressed-welcome', welcome);
        });
    };
    document.addEventListener('click', event => {
        const button = event.target.closest('button, a');
        if (!button || !button.closest('.nitro-help')) return;
        if (button.textContent.trim() !== 'Crear un ticket de ayuda') return;
        event.preventDefault();
        event.stopImmediatePropagation();
        window.ReactNativeWebView?.postMessage(JSON.stringify({type:'hitty:open-support'}));
    }, true);
    new MutationObserver(sync).observe(document.documentElement, {childList:true, subtree:true});
    sync();
})();

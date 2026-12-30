// Game page: the games in a window over the client (Game.svelte). The page is loaded the first time the window opens
// and stays loaded, so a game goes on while the window is closed for a moment; the page is told when it is shown.
(() => {
    const root = document.querySelector("[data-client-games]");

    if (!root || root.dataset.ready) {
        return;
    }

    root.dataset.ready = "1";

    const button = root.querySelector("[data-games-open]");
    const windowEl = root.querySelector("[data-games-window]");
    const card = root.querySelector("[data-games-card]");
    const frame = root.querySelector("[data-games-frame]");
    let loaded = false;

    const isOpen = () => !windowEl.hidden;
    const tell = (open) => frame.contentWindow?.postMessage({ type: "octane:games-window", open }, window.location.origin);

    const open = () => {
        window.atomClientOverlay?.closeAll?.();

        if (!loaded) {
            frame.src = root.dataset.src;
            loaded = true;
        } else {
            tell(true);
        }

        windowEl.hidden = false;
        button.setAttribute("aria-expanded", "true");
        card.querySelector("[data-games-close]")?.focus();
    };

    const close = () => {
        windowEl.hidden = true;
        button.setAttribute("aria-expanded", "false");
        tell(false);
        // Back to the hotel: the client gets the keyboard again.
        document.getElementById("nitro")?.focus();
    };

    button.addEventListener("click", () => (isOpen() ? close() : open()));
    root.querySelectorAll("[data-games-close]").forEach((element) => element.addEventListener("click", close));

    windowEl.addEventListener("pointerdown", (event) => {
        if (!card.contains(event.target)) {
            close();
        }
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && isOpen()) {
            close();
            button.focus();
        }
    });

    // Escape pressed inside the games page itself (the keyboard is in the frame while a game is played).
    window.addEventListener("message", (event) => {
        if (event.origin === window.location.origin && event.source === frame.contentWindow && event.data?.type === "octane:games-close" && isOpen()) {
            close();
            button.focus();
        }
    });

    // The client (the #nitro frame) opens this window from its own game center button. It says hello when it starts
    // and is told the window is here; after that it asks to open, close or toggle it and is told when it opens or
    // closes. Only the client's own frame, from the origin it was loaded from, is listened to and answered.
    const client = document.getElementById("nitro");
    const clientOrigin = (() => {
        try {
            return client?.src ? new URL(client.src, window.location.href).origin : null;
        } catch {
            return null;
        }
    })();
    const tellClient = (message) => {
        if (client?.contentWindow && clientOrigin) {
            client.contentWindow.postMessage(message, clientOrigin);
        }
    };
    const announce = () => tellClient({ type: "octane:games-available" });
    const tellClientState = () => tellClient({ type: "octane:games-state", open: isOpen() });

    if (client && clientOrigin) {
        client.addEventListener("load", announce);
        // The client may have said hello before this script ran.
        announce();

        new MutationObserver(tellClientState).observe(windowEl, { attributes: true, attributeFilter: ["hidden"] });

        window.addEventListener("message", (event) => {
            if (event.origin !== clientOrigin || event.source !== client.contentWindow) {
                return;
            }

            switch (event.data?.type) {
                case "octane:games-hello":
                    announce();
                    tellClientState();
                    break;
                case "octane:games-open":
                    if (!isOpen()) open();
                    break;
                case "octane:games-close":
                    if (isOpen()) close();
                    break;
                case "octane:games-toggle":
                    isOpen() ? close() : open();
                    break;
            }
        });
    }
})();

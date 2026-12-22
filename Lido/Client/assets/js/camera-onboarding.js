(() => {
    const params = new URLSearchParams(window.location.search);
    const enabled = params.get('cameraOnboarding') === '1';
    const userId = params.get('uid');
    const storageKey = userId ? `hitty-camera-onboarding:${userId}` : null;
    const requiredSteps = 20;

    if (!enabled || !storageKey || window.localStorage.getItem(storageKey)) return;

    let movementCount = 0;
    let choosing = false;

    const waitFor = (selector, timeout = 2500) => new Promise(resolve => {
        const existing = document.querySelector(selector);
        if (existing) {
            resolve(existing);
            return;
        }

        const observer = new MutationObserver(() => {
            const element = document.querySelector(selector);
            if (!element) return;
            observer.disconnect();
            resolve(element);
        });

        observer.observe(document.documentElement, {childList: true, subtree: true});
        window.setTimeout(() => {
            observer.disconnect();
            resolve(null);
        }, timeout);
    });

    const setNativeCameraMode = async mode => {
        const settingsButton = document.querySelector('.nitro-purse-minibtn:last-child');
        settingsButton?.click();

        const settings = await waitFor('.user-settings-window');
        if (!settings) return false;

        const checkbox = settings.querySelectorAll('input[type="checkbox"]')[1];
        const freeCamera = mode === 'free';
        if (checkbox && checkbox.checked !== freeCamera) checkbox.click();

        const close = settings.querySelector('.nitro-card-header-close, .card-header-close, [class*="header-close"]');
        close?.click();
        return Boolean(checkbox);
    };

    const choose = async mode => {
        if (choosing) return;
        choosing = true;

        await setNativeCameraMode(mode);
        window.localStorage.setItem(storageKey, mode);
        window.parent.postMessage({type: 'hitty:camera-mode', mode}, '*');
        document.querySelector('.hitty-camera-onboarding')?.remove();
    };

    const showChoice = () => {
        if (choosing || document.querySelector('.hitty-camera-onboarding')) return;

        const overlay = document.createElement('div');
        overlay.className = 'hitty-camera-onboarding';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'hitty-camera-title');
        overlay.innerHTML = `
            <section class="hitty-camera-onboarding-card">
                <div class="hitty-camera-onboarding-icon" aria-hidden="true">🎥</div>
                <h1 class="hitty-camera-onboarding-title" id="hitty-camera-title">Elige cómo se moverá la cámara</h1>
                <p class="hitty-camera-onboarding-copy">Ya diste tus primeros 20 pasos. Elige un modo para seguir jugando; podrás cambiarlo más adelante desde Ajustes.</p>
                <div class="hitty-camera-onboarding-actions">
                    <button class="hitty-camera-choice hitty-camera-choice-primary" data-camera-mode="follow" type="button">
                        <span class="hitty-camera-choice-symbol" aria-hidden="true">◎</span>
                        <span>Seguir usuario</span>
                        <span class="hitty-camera-choice-description">La cámara te enfoca y se ajusta cuando caminas hacia el borde.</span>
                    </button>
                    <button class="hitty-camera-choice" data-camera-mode="free" type="button">
                        <span class="hitty-camera-choice-symbol" aria-hidden="true">✥</span>
                        <span>Cámara libre</span>
                        <span class="hitty-camera-choice-description">La cámara permanece libre y no vuelve a enfocarte automáticamente.</span>
                    </button>
                </div>
            </section>`;

        overlay.addEventListener('click', event => {
            const button = event.target.closest('[data-camera-mode]');
            if (button) choose(button.dataset.cameraMode);
        });
        document.body.append(overlay);
        overlay.querySelector('button')?.focus();
    };

    const blockKeysWhileChoosing = event => {
        if (!document.querySelector('.hitty-camera-onboarding')) return;
        if (event.key === 'Tab') return;
        event.preventDefault();
        event.stopImmediatePropagation();
    };

    document.addEventListener('keydown', blockKeysWhileChoosing, true);
    document.addEventListener('pointerup', event => {
        if (choosing || document.querySelector('.hitty-camera-onboarding')) return;
        if (!(event.target instanceof HTMLCanvasElement)) return;

        movementCount += 1;
        if (movementCount >= requiredSteps) showChoice();
    }, true);

    window.HittyCameraOnboarding = {
        get movementCount() { return movementCount; },
        show: showChoice,
    };
})();
